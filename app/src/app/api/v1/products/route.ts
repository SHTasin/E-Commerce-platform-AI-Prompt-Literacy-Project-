import { NextResponse } from "next/server";
import { z } from "zod";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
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
 * Commercial API Gateway — public catalog endpoint (P4-13 / XF-22).
 *
 * Read-only catalog listing served through the `haat_anon` RLS pool (ADR-008).
 * The public projection never returns seller/user contact columns, billing
 * data, or any other PII.
 */

const PRODUCTS_CACHE_CONTROL = "public, s-maxage=60";
const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const API_VERSION = "2026-12-01";
const PRODUCTS_RATE_LIMIT = 60;
const PRODUCTS_RATE_WINDOW_SECONDS = 60;
const DEFAULT_IMAGE_URL = "/assets/products/jamdani-saree-hero.webp";

const CATEGORY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const productsQuerySchema = z.object({
  category: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(80)
    .regex(CATEGORY_SLUG_PATTERN)
    .optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(1000).default(0),
});

/** Public item shape — deliberately excludes every private/PII column. */
interface PublicProductItem {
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

interface CatalogRow {
  id: string;
  slug: string;
  titleEn: string;
  titleBn: string;
  basePricePaisa: number;
  categorySlug: string;
  sellerName: string;
}

const CATALOG_COLUMNS = {
  id: products.id,
  slug: products.slug,
  titleEn: products.titleEn,
  titleBn: products.titleBn,
  basePricePaisa: products.basePricePaisa,
  categorySlug: categories.slug,
  sellerName: sellers.name,
};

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

function toPublicItem(
  row: CatalogRow,
  imageUrl: string,
  inStock: boolean
): PublicProductItem {
  return {
    id: row.id,
    slug: row.slug,
    titleEn: row.titleEn,
    titleBn: row.titleBn,
    pricePaisa: row.basePricePaisa,
    priceBdt: paisaToBdt(row.basePricePaisa),
    categorySlug: row.categorySlug,
    sellerName: row.sellerName,
    imageUrl,
    inStock,
  };
}

async function loadProductsPage(options: {
  categorySlug?: string;
  limit: number;
  offset: number;
}): Promise<{ items: PublicProductItem[]; total: number }> {
  return asAnon(async (tx) => {
    const baseWhere = and(
      eq(products.status, "active"),
      eq(sellers.status, "approved"),
      options.categorySlug
        ? eq(categories.slug, options.categorySlug)
        : undefined
    );

    const [countRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(products)
      .innerJoin(sellers, eq(sellers.id, products.sellerId))
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(baseWhere);

    const total = Number(countRow?.count ?? 0);

    const rows = await tx
      .select(CATALOG_COLUMNS)
      .from(products)
      .innerJoin(sellers, eq(sellers.id, products.sellerId))
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(baseWhere)
      .orderBy(desc(products.isFeatured), desc(products.createdAt))
      .limit(options.limit)
      .offset(options.offset);

    if (rows.length === 0) return { items: [], total };

    const productIds = rows.map((row) => row.id);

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
      .orderBy(productImages.position);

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

    return {
      items: rows.map((row) =>
        toPublicItem(
          row,
          imageByProductId.get(row.id) ?? DEFAULT_IMAGE_URL,
          (availableByProductId.get(row.id) ?? 0) > 0
        )
      ),
      total,
    };
  });
}

/**
 * GET /api/v1/products?category=&limit=20&offset=0
 * Public headless catalog endpoint (rate limited 60 req/min per IP).
 */
export async function GET(request: Request) {
  const ip = extractClientIp(request);
  const rateLimit = await consumeRateLimit(
    `commercial:products:ip:${ip}`,
    PRODUCTS_RATE_LIMIT,
    PRODUCTS_RATE_WINDOW_SECONDS
  );

  const rateLimitHeaders: Record<string, string> = {
    "RateLimit-Limit": String(PRODUCTS_RATE_LIMIT),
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
      `The public products endpoint allows ${PRODUCTS_RATE_LIMIT} requests per minute per IP.`,
      {
        ...rateLimitHeaders,
        "RateLimit-Remaining": "0",
        "Retry-After": String(retryAfterSeconds),
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawCategory = searchParams.get("category");
  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");

  const parsed = productsQuerySchema.safeParse({
    ...(rawCategory !== null && rawCategory.trim() !== ""
      ? { category: rawCategory }
      : {}),
    ...(rawLimit !== null && rawLimit.trim() !== "" ? { limit: rawLimit } : {}),
    ...(rawOffset !== null && rawOffset.trim() !== ""
      ? { offset: rawOffset }
      : {}),
  });

  if (!parsed.success) {
    return problemResponse(
      400,
      "Invalid query parameters",
      "category must be a lowercase slug, limit must be 1-50, and offset must be 0-1000.",
      rateLimitHeaders
    );
  }

  const { category, limit, offset } = parsed.data;

  try {
    const { items, total } = await loadProductsPage({
      ...(category ? { categorySlug: category } : {}),
      limit,
      offset,
    });

    return NextResponse.json(
      { items, total, limit, offset },
      {
        headers: {
          ...rateLimitHeaders,
          "Cache-Control": PRODUCTS_CACHE_CONTROL,
        },
      }
    );
  } catch (err: unknown) {
    console.error("[api/v1/products] GET error:", err);
    return problemResponse(
      500,
      "Catalog unavailable",
      "The public products endpoint is temporarily unavailable.",
      rateLimitHeaders
    );
  }
}
