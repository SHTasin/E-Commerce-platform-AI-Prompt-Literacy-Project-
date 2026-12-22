import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { and, eq, inArray, or, type SQL } from "drizzle-orm";
import { asAnon } from "@/db";
import { products, sellers } from "@/db/schema";
import { rfc9457Error } from "@/lib/api-key-auth";
import { consumeRateLimit, extractClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Agent-Ready Storefront — checkout session proposal (P4-06 / XF-03).
 *
 * Creates a read-only checkout proposal priced from authoritative database
 * prices through the `haat_anon` RLS pool (ADR-008). It NEVER trusts client
 * prices, NEVER charges a payment method, and NEVER creates an order: the
 * session always stops at `awaiting_buyer` so a human must approve payment on
 * the storefront checkout page (ADR-006 / G-AI-01).
 */

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const API_VERSION = "2026-12-01";
const CHECKOUT_RATE_LIMIT = 30;
const CHECKOUT_RATE_WINDOW_SECONDS = 60;
/** Short-lived approval window for the human buyer. */
const SESSION_TTL_MS = 30 * 60 * 1000;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const checkoutItemSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(1)
      .max(140)
      .regex(SLUG_PATTERN)
      .optional(),
    productId: z.string().trim().uuid().optional(),
    quantity: z.number().int().min(1).max(20),
  })
  .strict()
  .refine((item) => (item.slug !== undefined) !== (item.productId !== undefined), {
    message: "Each item must include exactly one of slug or productId.",
  });

const checkoutBodySchema = z
  .object({
    items: z.array(checkoutItemSchema).min(1).max(25),
    locale: z.enum(["en", "bn"]).optional(),
  })
  .strict();

interface AuthoritativeProductRow {
  id: string;
  slug: string;
  titleEn: string;
  titleBn: string;
  basePricePaisa: number;
}

interface CheckoutSessionItem {
  productId: string;
  slug: string;
  titleEn: string;
  titleBn: string;
  quantity: number;
  unitPricePaisa: number;
  unitPriceBdt: number;
  lineTotalPaisa: number;
  lineTotalBdt: number;
}

function paisaToBdt(paisa: number): number {
  return Math.round(paisa) / 100;
}

function problemResponse(
  status: number,
  title: string,
  detail: string,
  headers: Record<string, string> = {}
): NextResponse {
  return new NextResponse(JSON.stringify(rfc9457Error(status, title, detail)), {
    status,
    headers: {
      "Content-Type": "application/problem+json",
      ...NO_STORE_HEADERS,
      ...headers,
    },
  });
}

/**
 * POST /api/agent/v1/checkout-sessions
 * Body: { items: [{ slug | productId, quantity 1..20 }], locale?: "en" | "bn" }
 * Returns 201 with an `awaiting_buyer` proposal and storefront approval URL.
 */
export async function POST(request: Request) {
  const ip = extractClientIp(request);
  const rateLimit = await consumeRateLimit(
    `agent:checkout-sessions:ip:${ip}`,
    CHECKOUT_RATE_LIMIT,
    CHECKOUT_RATE_WINDOW_SECONDS
  );

  const rateLimitHeaders: Record<string, string> = {
    "RateLimit-Limit": String(CHECKOUT_RATE_LIMIT),
    "RateLimit-Remaining": String(rateLimit.remaining),
    "RateLimit-Reset": String(Math.ceil(rateLimit.resetAt.getTime() / 1000)),
    "X-API-Version": API_VERSION,
  };

  if (!rateLimit.allowed) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return problemResponse(
      429,
      "Too many requests",
      `Checkout session creation allows ${CHECKOUT_RATE_LIMIT} requests per minute per IP.`,
      {
        ...rateLimitHeaders,
        "RateLimit-Remaining": "0",
        "Retry-After": String(retryAfterSeconds),
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problemResponse(
      400,
      "Invalid JSON body",
      "Request body must be valid JSON.",
      rateLimitHeaders
    );
  }

  const parsed = checkoutBodySchema.safeParse(body);
  if (!parsed.success) {
    return problemResponse(
      400,
      "Invalid checkout session request",
      "Body must contain items (1-25), each with exactly one of slug or productId and quantity 1-20, plus an optional locale of en or bn.",
      rateLimitHeaders
    );
  }

  const { items, locale } = parsed.data;
  const safeLocale = locale ?? "en";

  const slugs = Array.from(
    new Set(
      items
        .map((item) => item.slug)
        .filter((value): value is string => value !== undefined)
    )
  );
  const productIds = Array.from(
    new Set(
      items
        .map((item) => item.productId)
        .filter((value): value is string => value !== undefined)
    )
  );

  const identityConditions: SQL[] = [];
  if (slugs.length > 0) identityConditions.push(inArray(products.slug, slugs));
  if (productIds.length > 0) {
    identityConditions.push(inArray(products.id, productIds));
  }

  try {
    const rows: AuthoritativeProductRow[] = await asAnon(async (tx) => {
      return tx
        .select({
          id: products.id,
          slug: products.slug,
          titleEn: products.titleEn,
          titleBn: products.titleBn,
          basePricePaisa: products.basePricePaisa,
        })
        .from(products)
        .innerJoin(sellers, eq(sellers.id, products.sellerId))
        .where(
          and(
            eq(products.status, "active"),
            eq(sellers.status, "approved"),
            identityConditions.length === 1
              ? identityConditions[0]
              : or(...identityConditions)
          )
        );
    });

    const byId = new Map(rows.map((row) => [row.id, row]));
    const bySlug = new Map(rows.map((row) => [row.slug, row]));

    const resolved: CheckoutSessionItem[] = [];
    let subtotalPaisa = 0;

    for (const item of items) {
      const product =
        item.productId !== undefined
          ? byId.get(item.productId)
          : item.slug !== undefined
            ? bySlug.get(item.slug)
            : undefined;

      if (!product) {
        return problemResponse(
          404,
          "Product not found",
          "One or more requested products were not found or are unavailable.",
          rateLimitHeaders
        );
      }

      // Authoritative price comes only from the database row; any client
      // supplied price field is rejected by the strict Zod schema above.
      const unitPricePaisa = product.basePricePaisa;
      const lineTotalPaisa = unitPricePaisa * item.quantity;
      subtotalPaisa += lineTotalPaisa;

      resolved.push({
        productId: product.id,
        slug: product.slug,
        titleEn: product.titleEn,
        titleBn: product.titleBn,
        quantity: item.quantity,
        unitPricePaisa,
        unitPriceBdt: paisaToBdt(unitPricePaisa),
        lineTotalPaisa,
        lineTotalBdt: paisaToBdt(lineTotalPaisa),
      });
    }

    const sessionId = randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    return NextResponse.json(
      {
        sessionId,
        status: "awaiting_buyer" as const,
        currency: "BDT" as const,
        items: resolved,
        subtotalPaisa,
        subtotalBdt: paisaToBdt(subtotalPaisa),
        approvalUrl: `/${safeLocale}/checkout`,
        expiresAt,
      },
      {
        status: 201,
        headers: {
          ...rateLimitHeaders,
          "Cache-Control": NO_STORE_HEADERS["Cache-Control"],
        },
      }
    );
  } catch (err: unknown) {
    console.error("[api/agent/v1/checkout-sessions] POST error:", err);
    return problemResponse(
      500,
      "Checkout session unavailable",
      "Checkout session creation is temporarily unavailable.",
      rateLimitHeaders
    );
  }
}
