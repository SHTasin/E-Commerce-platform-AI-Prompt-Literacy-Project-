import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
// eslint-disable-next-line no-restricted-imports -- Guest + buyer return requests require an atomic rawDb transaction for order lookup, audit log, and demo inbox recording
import { rawDb } from "@/db/raw";
import { adminAuditLogs, devEmailInbox, orders } from "@/db/schema";
import {
  assertSameOriginJson,
  consumeRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const RETURN_RATE_LIMIT = 15;
const RETURN_RATE_WINDOW_SECONDS = 60;

const ReturnOrderSchema = z
  .object({
    orderNumber: z.string().trim().min(3).max(64),
    token: z.string().trim().min(1).max(128).optional(),
    reason: z.string().trim().min(10).max(500),
    refundMethod: z
      .enum(["bkash", "nagad", "rocket", "original"])
      .optional(),
    refundWallet: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

function jsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * POST /api/orders/return
 * Post-delivery return request for a delivered order. Ownership is verified by
 * session userId or timing-safe guest_token_hash match. No return_requests
 * table or return_requested enum value exists yet, so the request is recorded
 * in the demo email inbox (and admin audit log for authenticated buyers)
 * without mutating the order/shipment status.
 */
export async function POST(request: Request) {
  const originErr = assertSameOriginJson(request);
  if (originErr) {
    return jsonResponse({ title: originErr, status: 400 }, 400);
  }

  const ip = extractClientIp(request);
  const rl = await consumeRateLimit(
    `orders:return:${ip}`,
    RETURN_RATE_LIMIT,
    RETURN_RATE_WINDOW_SECONDS
  );
  if (!rl.allowed) {
    return jsonResponse({ title: "Too many requests", status: 429 }, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ title: "Invalid JSON", status: 400 }, 400);
  }

  const parsed = ReturnOrderSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse(
      {
        title: "Invalid request",
        status: 400,
        errors: parsed.error.flatten().fieldErrors,
      },
      400
    );
  }

  const session = await auth();
  const sessionUserId = session?.user?.id ?? null;
  const sessionRole = session?.user?.role ?? null;
  const { orderNumber, token, reason, refundMethod, refundWallet } = parsed.data;

  try {
    const result = await rawDb.transaction(async (tx) => {
      const [order] = await tx
        .select({
          id: orders.id,
          number: orders.number,
          status: orders.status,
          userId: orders.userId,
          guestEmail: orders.guestEmail,
          guestTokenHash: orders.guestTokenHash,
        })
        .from(orders)
        .where(eq(orders.number, orderNumber))
        .limit(1);

      if (!order) {
        return { ok: false as const, status: 404, title: "Order not found" };
      }

      const isAdmin = sessionRole === "admin";
      const isOwner = Boolean(sessionUserId && order.userId === sessionUserId);
      const hasValidToken = Boolean(
        token &&
          order.guestTokenHash &&
          timingSafeEqualHex(sha256Hex(token), order.guestTokenHash)
      );

      if (!isAdmin && !isOwner && !hasValidToken) {
        return { ok: false as const, status: 403, title: "Forbidden" };
      }

      if (order.status !== "delivered") {
        return {
          ok: false as const,
          status: 409,
          title: `Order cannot be returned in "${order.status}" status`,
        };
      }

      const refundSummary =
        refundMethod || refundWallet
          ? `Refund method: ${refundMethod ?? "original"}${
              refundWallet ? ` (${refundWallet})` : ""
            }`
          : "Refund method: original payment method";

      await tx.insert(devEmailInbox).values({
        toEmail: order.guestEmail ?? "support@haat.local",
        subject: `Return request for order ${order.number}`,
        htmlBody: [
          `<p>Return request received for order <strong>${escapeHtml(order.number)}</strong>.</p>`,
          `<p>Reason: ${escapeHtml(reason)}</p>`,
          `<p>${escapeHtml(refundSummary)}</p>`,
          `<p>Order status remains delivered; manual review is required.</p>`,
        ].join(""),
      });

      if (sessionUserId) {
        await tx.insert(adminAuditLogs).values({
          actorId: sessionUserId,
          action: "order.return_requested",
          targetType: "order",
          targetId: order.id,
          diff: {
            orderNumber: order.number,
            reason,
            refundMethod: refundMethod ?? null,
            refundWallet: refundWallet ?? null,
            via: isAdmin && !isOwner ? "admin" : "customer",
          },
        });
      }

      return { ok: true as const };
    });

    if (!result.ok) {
      return jsonResponse({ title: result.title, status: result.status }, result.status);
    }

    return jsonResponse(
      {
        ok: true,
        status: "return_requested",
        recorded: true,
        message:
          "Your return request has been received and recorded for support review. The order status is unchanged pending approval.",
      },
      202
    );
  } catch (err) {
    console.error("[api/orders/return] POST error:", err);
    return jsonResponse({ title: "Internal server error", status: 500 }, 500);
  }
}
