import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { asUser } from "@/db";
import {
  listMessagesQuerySchema,
  sendMessageSchema,
} from "@/lib/messaging-schema";
import { assertSameOriginJson, consumeRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Messaging payloads are per-user and mutable: never cache them (SEC-06). */
const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

const READ_RATE_LIMIT = 60;
const WRITE_RATE_LIMIT = 30;
const RATE_WINDOW_SECONDS = 60;

interface MessageRow extends Record<string, unknown> {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  attachments: unknown;
  createdAt: Date | string;
}

interface ConversationRow extends Record<string, unknown> {
  id: string;
  type: string;
  productId: string | null;
  orderId: string | null;
  lastMessageAt: Date | string | null;
}

interface TableReadinessRow extends Record<string, unknown> {
  conversations: string | null;
  participants: string | null;
  messages: string | null;
}

function messagesJson<T>(body: T, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function parseAttachments(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapMessage(row: MessageRow) {
  const attachments = parseAttachments(row.attachments);
  const first = attachments[0] as { url?: unknown } | undefined;
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    body: row.body,
    attachmentUrl: typeof first?.url === "string" ? first.url : null,
    attachments,
    createdAt: row.createdAt,
  };
}

/**
 * Messaging tables (`conversations`, `conversation_participants`, `messages`)
 * are not currently declared in `app/src/db/schema.ts` or migrations. Detect
 * them at runtime so the API fails with an explicit 503 instead of guessing or
 * creating database objects from an HTTP request. Queries below still run under
 * the caller's `asUser()` RLS session once the schema is provisioned.
 */
async function messagingTablesReady(
  tx: Parameters<Parameters<typeof asUser>[1]>[0]
): Promise<boolean> {
  const rows = await tx.execute<TableReadinessRow>(sql`
    SELECT
      to_regclass('public.conversations')::text AS conversations,
      to_regclass('public.conversation_participants')::text AS participants,
      to_regclass('public.messages')::text AS messages
  `);
  const row = rows[0];
  return Boolean(row?.conversations && row?.participants && row?.messages);
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return messagesJson({ title: "Unauthorized", status: 401 }, 401);
  }

  const rl = await consumeRateLimit(
    `messages:read:${session.user.id}`,
    READ_RATE_LIMIT,
    RATE_WINDOW_SECONDS
  );
  if (!rl.allowed) {
    return messagesJson(
      { title: "Too many message requests. Please wait a moment.", status: 429 },
      429
    );
  }

  const { searchParams } = new URL(request.url);
  const rawQuery: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    if (!(key in rawQuery)) rawQuery[key] = value;
  });

  const parsed = listMessagesQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return messagesJson(
      {
        title: "Invalid message query",
        status: 400,
        errors: parsed.error.flatten().fieldErrors,
      },
      400
    );
  }

  const { conversationId, limit } = parsed.data;

  try {
    const result = await asUser(
      { userId: session.user.id, role: session.user.role },
      async (tx) => {
        if (!(await messagingTablesReady(tx))) {
          return { kind: "not_ready" as const };
        }

        if (conversationId) {
          const visible = await tx.execute<{ id: string }>(sql`
            SELECT c.id
            FROM public.conversations c
            INNER JOIN public.conversation_participants p
              ON p.conversation_id = c.id
            WHERE c.id = ${conversationId}::uuid
              AND p.user_id = ${session.user.id}::uuid
            LIMIT 1
          `);

          if (!visible[0]) {
            return { kind: "conversation_not_found" as const };
          }

          const messageRows = await tx.execute<MessageRow>(sql`
            SELECT
              m.id,
              m.conversation_id AS "conversationId",
              m.sender_id AS "senderId",
              m.body,
              m.attachments,
              m.created_at AS "createdAt"
            FROM public.messages m
            INNER JOIN public.conversation_participants p
              ON p.conversation_id = m.conversation_id
            WHERE m.conversation_id = ${conversationId}::uuid
              AND p.user_id = ${session.user.id}::uuid
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT ${limit}::int
          `);

          return {
            kind: "messages" as const,
            conversationId,
            messages: messageRows.map(mapMessage).reverse(),
          };
        }

        const conversationRows = await tx.execute<ConversationRow>(sql`
          SELECT
            c.id,
            c.type,
            c.product_id AS "productId",
            c.order_id AS "orderId",
            c.last_message_at AS "lastMessageAt"
          FROM public.conversations c
          INNER JOIN public.conversation_participants p
            ON p.conversation_id = c.id
          WHERE p.user_id = ${session.user.id}::uuid
          ORDER BY c.last_message_at DESC NULLS LAST
          LIMIT ${limit}::int
        `);

        return {
          kind: "conversations" as const,
          conversations: conversationRows,
        };
      }
    );

    if (result.kind === "not_ready") {
      return messagesJson(
        {
          title: "Messaging is not available until the messaging tables are migrated",
          status: 503,
        },
        503
      );
    }
    if (result.kind === "conversation_not_found") {
      return messagesJson(
        { title: "Conversation not found", status: 404 },
        404
      );
    }
    if (result.kind === "messages") {
      return messagesJson(
        { conversationId: result.conversationId, messages: result.messages },
        200
      );
    }

    return messagesJson({ conversations: result.conversations }, 200);
  } catch (err: unknown) {
    console.error("[api/messages] GET error:", err);
    return messagesJson({ title: "Could not load messages", status: 500 }, 500);
  }
}

export async function POST(request: Request) {
  const originErr = assertSameOriginJson(request);
  if (originErr) {
    return messagesJson({ title: originErr, status: 400 }, 400);
  }

  const session = await auth();
  if (!session?.user?.id) {
    return messagesJson({ title: "Unauthorized", status: 401 }, 401);
  }

  const rl = await consumeRateLimit(
    `messages:write:${session.user.id}`,
    WRITE_RATE_LIMIT,
    RATE_WINDOW_SECONDS
  );
  if (!rl.allowed) {
    return messagesJson(
      { title: "Too many messages sent. Please wait a moment.", status: 429 },
      429
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return messagesJson({ title: "Malformed JSON body", status: 400 }, 400);
  }

  const parsed = sendMessageSchema.safeParse(body);
  if (!parsed.success) {
    return messagesJson(
      {
        title: "Invalid message payload",
        status: 400,
        errors: parsed.error.flatten().fieldErrors,
      },
      400
    );
  }

  const data = parsed.data;
  if (!data.conversationId && !data.sellerId) {
    return messagesJson(
      { title: "conversationId or sellerId is required", status: 400 },
      400
    );
  }

  try {
    const result = await asUser(
      { userId: session.user.id, role: session.user.role },
      async (tx) => {
        if (!(await messagingTablesReady(tx))) {
          return { kind: "not_ready" as const };
        }

        let conversationId = data.conversationId;

        if (conversationId) {
          const visible = await tx.execute<{ id: string }>(sql`
            SELECT c.id
            FROM public.conversations c
            INNER JOIN public.conversation_participants p
              ON p.conversation_id = c.id
            WHERE c.id = ${conversationId}::uuid
              AND p.user_id = ${session.user.id}::uuid
            LIMIT 1
          `);
          if (!visible[0]) {
            return { kind: "conversation_not_found" as const };
          }
        } else {
          const sellerId = data.sellerId;
          if (!sellerId) {
            return { kind: "invalid_request" as const };
          }

          const sellerRows = await tx.execute<{ id: string; ownerId: string }>(sql`
            SELECT id, owner_id AS "ownerId"
            FROM public.sellers
            WHERE id = ${sellerId}::uuid
              AND status = 'approved'
            LIMIT 1
          `);
          const seller = sellerRows[0];
          if (!seller) {
            return { kind: "seller_not_found" as const };
          }
          if (seller.ownerId === session.user.id) {
            return { kind: "cannot_message_self" as const };
          }

          if (data.productId) {
            const productRows = await tx.execute<{ id: string }>(sql`
              SELECT p.id
              FROM public.products p
              INNER JOIN public.sellers s ON s.id = p.seller_id
              WHERE p.id = ${data.productId}::uuid
                AND p.seller_id = ${sellerId}::uuid
                AND p.status = 'active'
                AND s.status = 'approved'
              LIMIT 1
            `);
            if (!productRows[0]) {
              return { kind: "product_not_found" as const };
            }
          }

          const existingRows = await tx.execute<{ id: string }>(sql`
            SELECT c.id
            FROM public.conversations c
            INNER JOIN public.conversation_participants me
              ON me.conversation_id = c.id
              AND me.user_id = ${session.user.id}::uuid
            INNER JOIN public.conversation_participants them
              ON them.conversation_id = c.id
              AND them.user_id = ${seller.ownerId}::uuid
            WHERE c.type = 'buyer_seller'
              AND c.product_id IS NOT DISTINCT FROM ${data.productId ?? null}::uuid
            ORDER BY c.last_message_at DESC NULLS LAST
            LIMIT 1
          `);

          if (existingRows[0]) {
            conversationId = existingRows[0].id;
          } else {
            const newConversationId = randomUUID();
            await tx.execute(sql`
              INSERT INTO public.conversations (id, type, product_id, last_message_at)
              VALUES (
                ${newConversationId}::uuid,
                'buyer_seller',
                ${data.productId ?? null}::uuid,
                now()
              )
            `);
            await tx.execute(sql`
              INSERT INTO public.conversation_participants
                (conversation_id, user_id, last_read_at)
              VALUES
                (${newConversationId}::uuid, ${session.user.id}::uuid, now()),
                (${newConversationId}::uuid, ${seller.ownerId}::uuid, NULL)
              ON CONFLICT DO NOTHING
            `);
            conversationId = newConversationId;
          }
        }

        if (!conversationId) {
          return { kind: "invalid_request" as const };
        }

        const messageId = randomUUID();
        const attachmentsJson = data.attachmentUrl
          ? JSON.stringify([{ type: "image", url: data.attachmentUrl }])
          : "[]";

        const insertedRows = await tx.execute<MessageRow>(sql`
          INSERT INTO public.messages
            (id, conversation_id, sender_id, body, attachments)
          VALUES (
            ${messageId}::uuid,
            ${conversationId}::uuid,
            ${session.user.id}::uuid,
            ${data.body},
            ${attachmentsJson}::jsonb
          )
          RETURNING
            id,
            conversation_id AS "conversationId",
            sender_id AS "senderId",
            body,
            attachments,
            created_at AS "createdAt"
        `);

        await tx.execute(sql`
          UPDATE public.conversations
          SET last_message_at = now()
          WHERE id = ${conversationId}::uuid
        `);
        await tx.execute(sql`
          UPDATE public.conversation_participants
          SET last_read_at = now()
          WHERE conversation_id = ${conversationId}::uuid
            AND user_id = ${session.user.id}::uuid
        `);

        const inserted = insertedRows[0];
        if (!inserted) {
          throw new Error("Message insert returned no row");
        }

        return {
          kind: "created" as const,
          conversationId,
          message: mapMessage(inserted),
        };
      }
    );

    if (result.kind === "not_ready") {
      return messagesJson(
        {
          title: "Messaging is not available until the messaging tables are migrated",
          status: 503,
        },
        503
      );
    }
    if (result.kind === "invalid_request") {
      return messagesJson({ title: "Invalid message request", status: 400 }, 400);
    }
    if (result.kind === "conversation_not_found") {
      return messagesJson({ title: "Conversation not found", status: 404 }, 404);
    }
    if (result.kind === "seller_not_found") {
      return messagesJson({ title: "Seller not available", status: 404 }, 404);
    }
    if (result.kind === "product_not_found") {
      return messagesJson({ title: "Product not available", status: 404 }, 404);
    }
    if (result.kind === "cannot_message_self") {
      return messagesJson(
        { title: "You cannot start a conversation with your own shop", status: 400 },
        400
      );
    }

    return messagesJson(
      {
        conversationId: result.conversationId,
        message: result.message,
      },
      201
    );
  } catch (err: unknown) {
    const errCode = err as
      | { code?: string; cause?: { code?: string } }
      | null;
    const pgCode = errCode?.code ?? errCode?.cause?.code;

    if (pgCode === "42501") {
      return messagesJson(
        { title: "Forbidden: messaging access denied", status: 403 },
        403
      );
    }
    if (pgCode === "23505") {
      return messagesJson(
        { title: "Message was updated concurrently; please retry", status: 409 },
        409
      );
    }
    if (pgCode === "42P01" || pgCode === "42703") {
      return messagesJson(
        {
          title: "Messaging is not available until the messaging tables are migrated",
          status: 503,
        },
        503
      );
    }

    console.error("[api/messages] POST error:", err);
    return messagesJson({ title: "Could not send message", status: 500 }, 500);
  }
}
