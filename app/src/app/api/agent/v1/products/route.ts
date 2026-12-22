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
import {
  createSearchQueryMatcher,
  type SearchQueryMatcher,
} from "@/lib/search-normalize";

export const dynamic = "force-dynamic";

/**
 * Agent-Ready Storefront product search (P4-06 / XF-03).
 *
 * Paginated, read-only catalog search over the `haat_anon` RLS pool (ADR-008).
 * The public projection never returns seller/user contact columns, billing
 * data, or any other PII.
 */

const PRODUCTS_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=60";
const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const PRODUCTS_RATE_LIMIT = 60;
const PRODUCTS_RATE_WINDOW_SECONDS = 60;
/** Bounded candidate window for in-memory relevance ranking (P1-2). */
const MAX_SEARCH_CANDIDATES = 500;
const DEFAULT_IMAGE_URL = "/assets/products/jamdani-saree-hero.webp";

const CATEGORY_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const productsQuerySchema = z.object({
  q: z.string().trim().min(1).max(80).optional(),
  category: z
    .string()
    .trim()
    .toLowerCase()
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
  categoryNameEn: string;
  categoryNameBn: string;
  craftOriginEn: string;
  craftOriginBn: string;
  sellerName: string;
}

const CATALOG_COLUMNS = {
  id: products.id,
  slug: products.slug,
  titleEn: products.titleEn,
  titleBn: products.titleBn,
  basePricePaisa: products.basePricePaisa,
  categorySlug: categories.slug,
  categoryNameEn: categories.nameEn,
  categoryNameBn: categories.nameBn,
  craftOriginEn: products.craftOriginEn,
  craftOriginBn: products.craftOriginBn,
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
  return NextResponse.json(rfc9457Error(status, title, detail), {
    status,
    headers: { ...NO_STORE_HEADERS, ...headers },
  });
}

function toPublicItem(row: CatalogRow, imageUrl: string, inStock: boolean): PublicProductItem {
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

async function loadCatalogPage(options: {
  categorySlug?: string;
  limit: number;
  offset: number;
  matcher: SearchQueryMatcher | null;
}): Promise<{ items: PublicProductItem[]; total: number }> {
  return asAnon(async (tx) => {
    const baseWhere = and(
      eq(products.status, "active"),
      eq(sellers.status, "approved"),
      options.categorySlug ? eq(categories.slug, options.categorySlug) : undefined
    );

    let rows: CatalogRow[];
    let total: number;

    if (options.matcher) {
      const matcher = options.matcher;

      // Rank the bounded candidate window, then page the ranked result so the
      // reported `total` matches the filtered, query-relevant catalog size.
      const candidates = await tx
        .select(CATALOG_COLUMNS)
        .from(products)
        .innerJoin(sellers, eq(sellers.id, products.sellerId))
        .innerJoin(categories, eq(categories.id, products.categoryId))
        .where(baseWhere)
        .orderBy(desc(products.isFeatured), desc(products.createdAt))
        .limit(MAX_SEARCH_CANDIDATES);

      const ranked = candidates
        .map((candidate) => ({
          candidate,
          score: matcher({
            titleEn: candidate.titleEn,
            titleBn: candidate.titleBn,
            categoryNameEn: candidate.categoryNameEn,
            categoryNameBn: candidate.categoryNameBn,
            district: `${candidate.craftOriginEn} ${candidate.craftOriginBn}`,
            slug: candidate.slug,
          }),
        }))
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score);

      total = ranked.length;
      rows = ranked
        .slice(options.offset, options.offset + options.limit)
        .map((entry) => entry.candidate);
    } else {
      const [countRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(products)
        .innerJoin(sellers, eq(sellers.id, products.sellerId))
        .innerJoin(categories, eq(categories.id, products.categoryId))
        .where(baseWhere);

      total = Number(countRow?.count ?? 0);
      rows = await tx
        .select(CATALOG_COLUMNS)
        .from(products)
        .innerJoin(sellers, eq(sellers.id, products.sellerId))
        .innerJoin(categories, eq(categories.id, products.categoryId))
        .where(baseWhere)
        .orderBy(desc(products.isFeatured), desc(products.createdAt))
        .limit(options.limit)
        .offset(options.offset);
    }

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
 * GET /api/agent/v1/products?q=&category=&limit=20&offset=0
 * Public agent search: English, Bangla and Banglish queries share the same
 * normalization/ranking helpers as the storefront typeahead (P2-03).
 */
export async function GET(request: Request) {
  const ip = extractClientIp(request);
  const rateLimit = await consumeRateLimit(
    `agent:products:ip:${ip}`,
    PRODUCTS_RATE_LIMIT,
    PRODUCTS_RATE_WINDOW_SECONDS
  );
  if (!rateLimit.allowed) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return problemResponse(
      429,
      "Too many requests",
      `Agent product search allows ${PRODUCTS_RATE_LIMIT} requests per minute per IP.`,
      { "Retry-After": String(retryAfterSeconds) }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawQ = searchParams.get("q");
  const rawCategory = searchParams.get("category");
  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");

  const parsed = productsQuerySchema.safeParse({
    ...(rawQ !== null && rawQ.trim() !== "" ? { q: rawQ } : {}),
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
      "q must be 1-80 characters, category must be a lowercase slug, limit must be 1-50, and offset must be 0-1000."
    );
  }

  const { q, category, limit, offset } = parsed.data;
  const matcher = q ? createSearchQueryMatcher(q) : null;

  try {
    // A query made only of stop words normalizes to "" — answer with an empty
    // page instead of silently returning the whole catalog.
    if (matcher && !matcher.normalized) {
      return NextResponse.json(
        { items: [], total: 0, limit, offset },
        { headers: { "Cache-Control": PRODUCTS_CACHE_CONTROL } }
      );
    }

    const { items, total } = await loadCatalogPage({
      ...(category ? { categorySlug: category } : {}),
      limit,
      offset,
      matcher,
    });

    return NextResponse.json(
      { items, total, limit, offset },
      { headers: { "Cache-Control": PRODUCTS_CACHE_CONTROL } }
    );
  } catch (err: unknown) {
    console.error("[api/agent/v1/products] GET error:", err);
    return problemResponse(
      500,
      "Agent product search unavailable",
      "Agent product search is temporarily unavailable."
    );
  }
}
