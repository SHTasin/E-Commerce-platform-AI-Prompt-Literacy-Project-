import { NextResponse } from "next/server";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
// eslint-disable-next-line no-restricted-imports -- Public ad event recording must atomically increment campaign counters, which haat_anon cannot update and haat_app update policies restrict to owning sellers/admins.
import { rawDb } from "@/db/raw";
import { adCampaigns, products, sellers } from "@/db/schema";
import { AD_PLACEMENTS } from "@/lib/ad-market-schema";
import {
  assertSameOriginJson,
  consumeRateLimit,
  extractClientIp,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

const IP_RATE_LIMIT = 120;
const IP_RATE_WINDOW_SECONDS = 60;
const CLICK_DEDUPE_WINDOW_SECONDS = 60;

const AdEventSchema = z
  .object({
    campaignId: z.string().uuid(),
    eventType: z.enum(["impression", "click"]),
    placement: z.enum(AD_PLACEMENTS),
  })
  .strict();

function jsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * POST /api/ads/events
 * Records a single public ad impression or click against an active campaign.
 * No ad_events table exists in the current schema, so counters are incremented
 * atomically on ad_campaigns (impressions or clicks). Clicks are deduplicated
 * per campaign + IP for a short window via the Postgres rate-limit bucket.
 */
export async function POST(request: Request) {
  const originErr = assertSameOriginJson(request);
  if (originErr) {
    return jsonResponse({ title: originErr, status: 400 }, 400);
  }

  const ip = extractClientIp(request);
  const rateLimit = await consumeRateLimit(
    `ads:events:ip:${ip}`,
    IP_RATE_LIMIT,
    IP_RATE_WINDOW_SECONDS
  );
  if (!rateLimit.allowed) {
    return jsonResponse({ title: "Too many requests", status: 429 }, 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ title: "Invalid JSON", status: 400 }, 400);
  }

  const parsed = AdEventSchema.safeParse(body);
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

  const { campaignId, eventType, placement } = parsed.data;

  // Deduplicate repeated clicks for the same campaign + IP within a short window
  // before touching campaign counters so clicks cannot be spammed.
  if (eventType === "click") {
    const dedupe = await consumeRateLimit(
      `ads:click:${campaignId}:${ip}`,
      1,
      CLICK_DEDUPE_WINDOW_SECONDS
    );
    if (!dedupe.allowed) {
      return jsonResponse(
        { recorded: true, eventType, deduplicated: true },
        200
      );
    }
  }

  try {
    const eligible = await rawDb.transaction(async (tx) => {
      const [campaign] = await tx
        .select({
          id: adCampaigns.id,
          placement: adCampaigns.placement,
          status: adCampaigns.status,
          sellerStatus: sellers.status,
          productStatus: products.status,
        })
        .from(adCampaigns)
        .innerJoin(sellers, eq(sellers.id, adCampaigns.sellerId))
        .innerJoin(products, eq(products.id, adCampaigns.productId))
        .where(eq(adCampaigns.id, campaignId))
        .limit(1);

      if (!campaign) {
        return { kind: "not_found" as const };
      }

      if (campaign.placement !== placement) {
        return { kind: "placement_mismatch" as const };
      }

      if (
        campaign.status !== "active" ||
        campaign.sellerStatus !== "approved" ||
        campaign.productStatus !== "active"
      ) {
        return { kind: "inactive" as const };
      }

      const now = new Date();
      const eligibleRows = await tx
        .update(adCampaigns)
        .set(
          eventType === "impression"
            ? { impressions: sql`${adCampaigns.impressions} + 1` }
            : { clicks: sql`${adCampaigns.clicks} + 1` }
        )
        .where(
          and(
            eq(adCampaigns.id, campaignId),
            eq(adCampaigns.placement, placement),
            eq(adCampaigns.status, "active"),
            sql`(${adCampaigns.startsAt} IS NULL OR ${adCampaigns.startsAt} <= ${now})`,
            sql`(${adCampaigns.endsAt} IS NULL OR ${adCampaigns.endsAt} >= ${now})`,
            sql`${adCampaigns.spentPaisa} < ${adCampaigns.totalBudgetPaisa}`
          )
        )
        .returning({ id: adCampaigns.id });

      if (eligibleRows.length === 0) {
        return { kind: "inactive" as const };
      }

      return { kind: "recorded" as const };
    });

    if (eligible.kind === "not_found") {
      return jsonResponse({ title: "Campaign not found", status: 404 }, 404);
    }
    if (eligible.kind === "placement_mismatch") {
      return jsonResponse({ title: "Placement mismatch", status: 400 }, 400);
    }
    if (eligible.kind === "inactive") {
      return jsonResponse(
        { title: "Campaign is not currently serving", status: 409 },
        409
      );
    }

    return jsonResponse({ recorded: true, eventType }, 202);
  } catch (err) {
    console.error("[api/ads/events] POST error:", err);
    return jsonResponse({ title: "Internal server error", status: 500 }, 500);
  }
}
