import { NextResponse } from "next/server";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { asAnon } from "@/db";
import { categories, productImages, products, sellers } from "@/db/schema";
import { consumeRateLimit, extractClientIp } from "@/lib/rate-limit";
import { createSearchQueryMatcher } from "@/lib/search-normalize";

export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// Multipart boundaries and field headers add a small amount of overhead.
const MAX_REQUEST_BYTES = MAX_IMAGE_BYTES + 512 * 1024;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_SECONDS = 60;
const RESULT_LIMIT = 8;
const NO_STORE = "no-store";
const DEFAULT_HERO_URL = "/assets/products/jamdani-saree-hero.webp";

const GENERIC_FILENAME_TOKENS = new Set([
  "img",
  "image",
  "photo",
  "picture",
  "pic",
  "dsc",
  "dscf",
  "pxl",
  "mvimg",
  "vid",
  "screenshot",
  "screen",
  "shot",
  "copy",
  "final",
  "edited",
  "edit",
  "untitled",
  "file",
  "upload",
  "camera",
  "whatsapp",
  "telegram",
  "download",
  "export",
  "render",
]);

interface VisualMatch {
  id: string;
  slug: string;
  titleEn: string;
  titleBn: string;
  pricePaisa: number;
  heroUrl: string;
  categorySlug: string;
  categoryNameEn: string;
  categoryNameBn: string;
  makerEn: string;
  makerBn: string;
}

interface CatalogRow extends VisualMatch {
  craftOriginEn: string;
  craftOriginBn: string;
}

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": NO_STORE,
      ...extraHeaders,
    },
  });
}

/**
 * Magic-byte detection only — the upload is never written to disk.
 * JPEG: FF D8 FF · PNG: 89 50 4E 47 · WebP: RIFF....WEBP
 */
function detectImageMime(
  header: Uint8Array
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (
    header.length >= 3 &&
    header[0] === 0xff &&
    header[1] === 0xd8 &&
    header[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    header.length >= 4 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47
  ) {
    return "image/png";
  }

  if (header.length >= 12) {
    const riff =
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46;
    const webp =
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50;
    if (riff && webp) return "image/webp";
  }

  return null;
}

/**
 * The current visual search mode is a privacy-first heuristic: only the
 * filename is used to derive catalog keywords. Camera-style filenames such as
 * `IMG_4821.jpg` intentionally yield no keywords so the featured fallback runs.
 */
function deriveFilenameKeywords(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? "";
  const withoutExtension = base.replace(/\.[a-z0-9]{1,8}$/i, "");

  const words = withoutExtension
    .replace(/[_\-.+]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((word) => {
      if (!word) return false;
      const lower = word.toLowerCase();
      if (GENERIC_FILENAME_TOKENS.has(lower)) return false;
      if (/^\d+$/.test(word)) return false;
      if (/^(?:img|dsc|dscf|pxl|mvimg|vid|wa)\d+$/i.test(word)) return false;
      return true;
    })
    .slice(0, 6);

  return words.join(" ").slice(0, 80);
}

function toVisualMatch(row: CatalogRow): VisualMatch {
  return {
    id: row.id,
    slug: row.slug,
    titleEn: row.titleEn,
    titleBn: row.titleBn,
    pricePaisa: row.pricePaisa,
    heroUrl: row.heroUrl,
    categorySlug: row.categorySlug,
    categoryNameEn: row.categoryNameEn,
    categoryNameBn: row.categoryNameBn,
    makerEn: row.makerEn,
    makerBn: row.makerBn,
  };
}

/**
 * Reads active products from approved sellers through the read-only
 * `haat_anon` RLS pool. The query is already ordered featured-first so the
 * same rows can serve as the safe fallback when no filename keywords exist.
 */
async function loadVisualCatalog(): Promise<CatalogRow[]> {
  return asAnon(async (tx) => {
    const rows = await tx
      .select({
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
        makerEn: sellers.name,
        makerBn: sellers.nameBn,
      })
      .from(products)
      .innerJoin(sellers, eq(sellers.id, products.sellerId))
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(
        and(eq(products.status, "active"), eq(sellers.status, "approved"))
      )
      .orderBy(desc(products.isFeatured), desc(products.createdAt))
      .limit(250);

    if (rows.length === 0) return [];

    const heroRows = await tx
      .select({
        productId: productImages.productId,
        url: productImages.url,
      })
      .from(productImages)
      .where(
        and(
          inArray(
            productImages.productId,
            rows.map((row) => row.id)
          ),
          eq(productImages.kind, "hero")
        )
      )
      .orderBy(asc(productImages.position));

    const heroUrlByProductId = new Map<string, string>();
    for (const hero of heroRows) {
      // heroRows is ordered by ascending position, so the first row wins.
      if (!heroUrlByProductId.has(hero.productId)) {
        heroUrlByProductId.set(hero.productId, hero.url);
      }
    }

    return rows.map(
      (row): CatalogRow => ({
        id: row.id,
        slug: row.slug,
        titleEn: row.titleEn,
        titleBn: row.titleBn,
        pricePaisa: row.basePricePaisa,
        heroUrl: heroUrlByProductId.get(row.id) ?? DEFAULT_HERO_URL,
        categorySlug: row.categorySlug,
        categoryNameEn: row.categoryNameEn,
        categoryNameBn: row.categoryNameBn,
        makerEn: row.makerEn,
        makerBn: row.makerBn,
        craftOriginEn: row.craftOriginEn,
        craftOriginBn: row.craftOriginBn,
      })
    );
  });
}

function rankMatches(
  rows: CatalogRow[],
  keywords: string
): { matches: VisualMatch[]; usedFallback: boolean } {
  const featuredFallback = rows.slice(0, RESULT_LIMIT).map(toVisualMatch);
  const matcher = keywords ? createSearchQueryMatcher(keywords) : null;

  if (!matcher || !matcher.normalized) {
    return { matches: featuredFallback, usedFallback: true };
  }

  const ranked = rows
    .map((row) => ({
      row,
      score: matcher({
        titleEn: row.titleEn,
        titleBn: row.titleBn,
        categoryNameEn: row.categoryNameEn,
        categoryNameBn: row.categoryNameBn,
        district: `${row.craftOriginEn} ${row.craftOriginBn}`,
        slug: row.slug,
      }),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, RESULT_LIMIT)
    .map(({ row }) => toVisualMatch(row));

  if (ranked.length === 0) {
    return { matches: featuredFallback, usedFallback: true };
  }

  return { matches: ranked, usedFallback: false };
}

function buildNote(usedFallback: boolean): string {
  if (usedFallback) {
    return "No usable catalog keywords were found in the photo filename, so featured approved pieces are shown instead. The upload is read in memory only and never written to disk.";
  }
  return "Matches come from a privacy-first filename keyword heuristic over active, approved Haat catalog pieces. The upload is read in memory only and never written to disk.";
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const ip = extractClientIp(request);
    const rateLimit = await consumeRateLimit(
      `search:visual:ip:${ip}`,
      RATE_LIMIT_MAX,
      RATE_LIMIT_WINDOW_SECONDS
    );

    const rateLimitHeaders: Record<string, string> = {
      "RateLimit-Limit": String(RATE_LIMIT_MAX),
      "RateLimit-Remaining": String(rateLimit.remaining),
      "RateLimit-Reset": String(Math.ceil(rateLimit.resetAt.getTime() / 1000)),
    };

    if (!rateLimit.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
      );
      return jsonResponse(
        { error: "Too many visual search requests. Please try again shortly." },
        429,
        {
          ...rateLimitHeaders,
          "RateLimit-Remaining": "0",
          "Retry-After": String(retryAfterSeconds),
        }
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return jsonResponse(
        { error: "Content-Type must be multipart/form-data." },
        415,
        rateLimitHeaders
      );
    }

    const declaredLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
      return jsonResponse(
        { error: "Image must be 5 MB or smaller." },
        413,
        rateLimitHeaders
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return jsonResponse(
        { error: "Invalid multipart form data." },
        400,
        rateLimitHeaders
      );
    }

    const image = formData.get("image");
    if (!(image instanceof File)) {
      return jsonResponse(
        { error: "Missing image file in the 'image' field." },
        400,
        rateLimitHeaders
      );
    }

    if (image.size <= 0) {
      return jsonResponse(
        { error: "Image file is empty." },
        400,
        rateLimitHeaders
      );
    }

    if (image.size > MAX_IMAGE_BYTES) {
      return jsonResponse(
        { error: "Image must be 5 MB or smaller." },
        413,
        rateLimitHeaders
      );
    }

    // Only the 12-byte header is read for magic-byte validation; bytes are
    // never persisted to disk or object storage.
    const header = new Uint8Array(await image.slice(0, 12).arrayBuffer());
    if (!detectImageMime(header)) {
      return jsonResponse(
        { error: "Only valid JPEG, PNG, or WebP images are supported." },
        415,
        rateLimitHeaders
      );
    }

    const keywords = deriveFilenameKeywords(image.name);
    const catalogRows = await loadVisualCatalog();
    const { matches, usedFallback } = rankMatches(catalogRows, keywords);

    return jsonResponse(
      {
        matches,
        mode: "heuristic-fallback",
        note: buildNote(usedFallback),
      },
      200,
      rateLimitHeaders
    );
  } catch (err) {
    console.error("[search/visual] Unexpected visual search failure:", err);
    return jsonResponse(
      { error: "Visual search is temporarily unavailable." },
      500
    );
  }
}
