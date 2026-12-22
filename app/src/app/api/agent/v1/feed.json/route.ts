import { NextResponse } from "next/server";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { asAnon } from "@/db";
import {
  categories,
  inventory,
  productImages,
  products,
  productVariants,
  sellers,
} from "@/db/schema";
import { rfc9457Error } from "@/lib/api-key-auth";
import { consumeRateLimit, extractClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Agent-Ready Storefront feed (P4-06 / XF-03).
 *
 * Read-only public catalog projection served from the `haat_anon` RLS pool
 * (ADR-008): only active products from approved sellers, with no seller/user
 * contact columns, no billing data, and no secrets.
 */

/** Successful payloads may be cached by shared CDNs for 60s (P4-06). */
const FEED_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=120";
const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const FEED_RATE_LIMIT = 120;
const FEED_RATE_WINDOW_SECONDS = 60;
const MAX_FEED_ITEMS = 250;
const DEFAULT_IMAGE_URL = "/assets/products/jamdani-saree-hero.webp";

/** Public item shape — deliberately excludes every private/PII column. */
interface PublicFeedItem {
  id: string;
  slug: string;
  titleEn: string;
  titleBn: string;
  pricePaisa: number;
  priceBdt: number;
  categorySlug: string;
  sellerName: string;
  imageUrl: string;
  inStock: boolean;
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
  return NextResponse.json(rfc9457Error(status, title, detail), {
    status,
    headers: { ...NO_STORE_HEADERS, ...headers },
  });
}

async function loadFeedItems(): Promise<PublicFeedItem[]> {
  return asAnon(async (tx) => {
    const productRows = await tx
      .select({
        id: products.id,
        slug: products.slug,
        titleEn: products.titleEn,
        titleBn: products.titleBn,
        basePricePaisa: products.basePricePaisa,
        categorySlug: categories.slug,
        sellerName: sellers.name,
      })
      .from(products)
      .innerJoin(sellers, eq(sellers.id, products.sellerId))
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(and(eq(products.status, "active"), eq(sellers.status, "approved")))
      .orderBy(desc(products.isFeatured), desc(products.createdAt))
      .limit(MAX_FEED_ITEMS);

    if (productRows.length === 0) return [];

    const productIds = productRows.map((row) => row.id);

    // Only the single `hero` image row per product (lowest position wins).
    const imageRows = await tx
      .select({
        productId: productImages.productId,
        url: productImages.url,
      })
      .from(productImages)
      .where(
        and(
          inArray(productImages.productId, productIds),
          eq(productImages.kind, "hero")
        )
      )
      .orderBy(asc(productImages.position));

    const stockRows = await tx
      .select({
        productId: productVariants.productId,
        onHand: inventory.onHand,
        reserved: inventory.reserved,
      })
      .from(productVariants)
      .leftJoin(inventory, eq(inventory.variantId, productVariants.id))
      .where(inArray(productVariants.productId, productIds));

    const imageByProductId = new Map<string, string>();
    for (const image of imageRows) {
      // Rows are ordered by ascending `position`, so the first one wins.
      if (!imageByProductId.has(image.productId)) {
        imageByProductId.set(image.productId, image.url);
      }
    }

    const availableByProductId = new Map<string, number>();
    for (const stock of stockRows) {
      const available = Math.max(0, (stock.onHand ?? 0) - (stock.reserved ?? 0));
      availableByProductId.set(
        stock.productId,
        (availableByProductId.get(stock.productId) ?? 0) + available
      );
    }

    return productRows.map(
      (row): PublicFeedItem => ({
        id: row.id,
        slug: row.slug,
        titleEn: row.titleEn,
        titleBn: row.titleBn,
        pricePaisa: row.basePricePaisa,
        priceBdt: paisaToBdt(row.basePricePaisa),
        categorySlug: row.categorySlug,
        sellerName: row.sellerName,
        imageUrl: imageByProductId.get(row.id) ?? DEFAULT_IMAGE_URL,
        inStock: (availableByProductId.get(row.id) ?? 0) > 0,
      })
    );
  });
}

/**
 * GET /api/agent/v1/feed.json
 * Returns the public catalog feed (integer paisa prices + BDT major units)
 * for agent/LLM consumption with a 60s CDN cache policy.
 */
export async function GET(request: Request) {
  const ip = extractClientIp(request);
  const rateLimit = await consumeRateLimit(
    `agent:feed:ip:${ip}`,
    FEED_RATE_LIMIT,
    FEED_RATE_WINDOW_SECONDS
  );
  if (!rateLimit.allowed) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return problemResponse(
      429,
      "Too many requests",
      `The agent feed allows ${FEED_RATE_LIMIT} requests per minute per IP.`,
      { "Retry-After": String(retryAfterSeconds) }
    );
  }

  try {
    const items = await loadFeedItems();

    return NextResponse.json(
      {
        version: "1.0",
        currency: "BDT",
        generatedAt: new Date().toISOString(),
        count: items.length,
        items,
      },
      { headers: { "Cache-Control": FEED_CACHE_CONTROL } }
    );
  } catch (err: unknown) {
    console.error("[api/agent/v1/feed.json] GET error:", err);
    return problemResponse(
      500,
      "Agent feed unavailable",
      "The agent product feed is temporarily unavailable."
    );
  }
}
