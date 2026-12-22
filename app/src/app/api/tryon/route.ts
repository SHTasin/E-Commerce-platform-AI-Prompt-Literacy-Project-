import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeRateLimit, extractClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE = "no-store";
const RATE_LIMIT_MAX = 15;
const RATE_LIMIT_WINDOW_SECONDS = 60;
const PRIVACY_TTL_SECONDS = 3600;

const TRYON_PRESET_IDS = [
  "dhaka-studio",
  "eid-courtyard",
  "minimal-linen",
  "festive-night",
] as const;

/**
 * Accepts only same-origin relative paths or absolute HTTPS URLs. Rejects
 * protocol-relative paths, credentials, non-HTTPS schemes, control characters,
 * whitespace, backslashes and parent-directory traversal.
 */
function isSafeGarmentImageUrl(value: string): boolean {
  if (!value || value.length > 2048) return false;
  if (/[\u0000-\u001f\u007f\s\\]/.test(value)) return false;

  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return false;
  }
  if (/[\u0000-\u001f\u007f\s\\]/.test(decoded)) return false;
  if (decoded.startsWith("//")) return false;

  if (value.startsWith("/")) {
    const segments = decoded.split("/");
    return !segments.some((segment) => segment === "..");
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:") return false;
    if (!parsed.hostname) return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "443") return false;
    return true;
  } catch {
    return false;
  }
}

const tryOnRequestSchema = z
  .object({
    productId: z.string().uuid(),
    garmentImageUrl: z
      .string()
      .trim()
      .min(1)
      .max(2048)
      .refine(isSafeGarmentImageUrl, {
        message:
          "garmentImageUrl must be a safe relative path or an absolute HTTPS URL.",
      }),
    presetId: z.enum(TRYON_PRESET_IDS),
  })
  .strict();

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

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const ip = extractClientIp(request);
    const rateLimit = await consumeRateLimit(
      `tryon:ip:${ip}`,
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
        { error: "Too many try-on requests. Please try again shortly." },
        429,
        {
          ...rateLimitHeaders,
          "RateLimit-Remaining": "0",
          "Retry-After": String(retryAfterSeconds),
        }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonResponse(
        { error: "Request body must be valid JSON." },
        400,
        rateLimitHeaders
      );
    }

    const parsed = tryOnRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse(
        {
          error: "Invalid try-on request.",
          issues: parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
        400,
        rateLimitHeaders
      );
    }

    const { presetId, garmentImageUrl } = parsed.data;

    // Zero-GPU, zero-network fallback: no external try-on API is called and no
    // user photo or derived image is stored anywhere. The client renders the
    // 2D drape preview locally.
    return jsonResponse(
      {
        status: "ready",
        mode: "offline-drape-fallback",
        presetId,
        garmentImageUrl,
        privacyTtlSeconds: PRIVACY_TTL_SECONDS,
        message:
          "Offline 2D drape preview is ready. No photo is uploaded, stored, or sent to third-party services.",
      },
      200,
      rateLimitHeaders
    );
  } catch (err) {
    console.error("[tryon] Unexpected try-on failure:", err);
    return jsonResponse(
      { error: "The virtual try-on preview is temporarily unavailable." },
      500
    );
  }
}
