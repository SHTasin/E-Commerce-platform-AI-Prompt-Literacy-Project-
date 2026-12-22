import { NextResponse } from "next/server";
import { z } from "zod";
import { and, desc, eq, inArray } from "drizzle-orm";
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
 * Commercial API Gateway — public bilingual search endpoint (P4-13 / XF-22).
 *
 * English, Bangla and Banglish queries share the storefront normalization and
 * ranking helpers. Read-only queries run through the `haat_anon` RLS pool
 * (ADR-008); the public projection never returns any PII.
 */

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const API_VERSION = "2026-12-01";
const SEARCH_RATE_LIMIT = 60;
const SEARCH_RATE_WINDOW_SECONDS = 60;
/** Bounded candidate window for in-memory relevance ranking (P1-2). */
const MAX_SEARCH_CANDIDATES = 500;
const DEFAULT_IMAGE_URL = "/assets/products/jamdani-saree-hero.webp";

const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(80),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** Public item shape — deliberately excludes every private/PII column. */
interface PublicSearchItem {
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

interface SearchCandidateRow {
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

const SEARCH_COLUMNS = {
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
  return new NextResponse(JSON.stringify(rfc9457Error(status, title, detail)), {
    status,
    headers: {
      "Content-Type": "application/problem+json",
      ...NO_STORE_HEADERS,
      ...headers,
    },
  });
}

async function searchCatalog(options: {
  matcher: SearchQueryMatcher;
  limit: number;
}): Promise<{ items: PublicSearchItem[]; total: number }> {
  return asAnon(async (tx) => {
    const candidates = await tx
      .select(SEARCH_COLUMNS)
      .from(products)
      .innerJoin(sellers, eq(sellers.id, products.sellerId))
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(and(eq(products.status, "active"), eq(sellers.status, "approved")))
      .orderBy(desc(products.isFeatured), desc(products.createdAt))
      .limit(MAX_SEARCH_CANDIDATES);

    const ranked = candidates
      .map((candidate) => ({
        candidate,
        score: options.matcher({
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

    const total = ranked.length;
    const rows: SearchCandidateRow[] = ranked
      .slice(0, options.limit)
      .map((entry) => entry.candidate);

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
      items: rows.map(
        (row): PublicSearchItem => ({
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
      ),
      total,
    };
  });
}

/**
 * GET /api/v1/search?q=jamdani&limit=20
 * Public bilingual product search (rate limited 60 req/min per IP, never cached).
 */
export async function GET(request: Request) {
  const ip = extractClientIp(request);
  const rateLimit = await consumeRateLimit(
    `commercial:search:ip:${ip}`,
    SEARCH_RATE_LIMIT,
    SEARCH_RATE_WINDOW_SECONDS
  );

  const rateLimitHeaders: Record<string, string> = {
    "RateLimit-Limit": String(SEARCH_RATE_LIMIT),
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
      `The public search endpoint allows ${SEARCH_RATE_LIMIT} requests per minute per IP.`,
      {
        ...rateLimitHeaders,
        "RateLimit-Remaining": "0",
        "Retry-After": String(retryAfterSeconds),
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawQ = searchParams.get("q");
  const rawLimit = searchParams.get("limit");

  const parsed = searchQuerySchema.safeParse({
    ...(rawQ !== null ? { q: rawQ } : {}),
    ...(rawLimit !== null && rawLimit.trim() !== "" ? { limit: rawLimit } : {}),
  });

  if (!parsed.success) {
    return problemResponse(
      400,
      "Invalid query parameters",
      "q is required and must be 1-80 characters, and limit must be 1-50.",
      rateLimitHeaders
    );
  }

  const { q, limit } = parsed.data;
  const matcher = createSearchQueryMatcher(q);

  try {
    // A query made only of stop words normalizes to "" — answer with an empty
    // page instead of silently returning the whole catalog.
    if (!matcher.normalized) {
      return NextResponse.json(
        { items: [], total: 0, limit, query: "" },
        {
          headers: {
            ...rateLimitHeaders,
            "Cache-Control": NO_STORE_HEADERS["Cache-Control"],
          },
        }
      );
    }

    const { items, total } = await searchCatalog({ matcher, limit });

    return NextResponse.json(
      { items, total, limit, query: matcher.normalized },
      {
        headers: {
          ...rateLimitHeaders,
          "Cache-Control": NO_STORE_HEADERS["Cache-Control"],
        },
      }
    );
  } catch (err: unknown) {
    console.error("[api/v1/search] GET error:", err);
    return problemResponse(
      500,
      "Search unavailable",
      "The public search endpoint is temporarily unavailable.",
      rateLimitHeaders
    );
  }
}
