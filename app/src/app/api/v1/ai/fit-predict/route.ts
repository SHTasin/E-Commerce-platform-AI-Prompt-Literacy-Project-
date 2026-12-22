import { NextResponse } from "next/server";
import { rfc9457Error } from "@/lib/api-key-auth";
import { consumeRateLimit, extractClientIp } from "@/lib/rate-limit";
import { predictSmartFit, smartFitInputSchema } from "@/lib/smart-fit";

export const dynamic = "force-dynamic";

const NO_STORE = "no-store";
const API_VERSION = "2026-12-01";
const FIT_RATE_LIMIT = 60;
const FIT_RATE_WINDOW_SECONDS = 60;

function problemResponse(
  status: number,
  title: string,
  detail: string,
  headers: Record<string, string>
): NextResponse {
  return new NextResponse(JSON.stringify(rfc9457Error(status, title, detail)), {
    status,
    headers: {
      "Content-Type": "application/problem+json",
      ...headers,
    },
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const ip = extractClientIp(request);
    const rateLimit = await consumeRateLimit(
      `commercial:ai:fit-predict:ip:${ip}`,
      FIT_RATE_LIMIT,
      FIT_RATE_WINDOW_SECONDS
    );

    const rateLimitHeaders: Record<string, string> = {
      "RateLimit-Limit": String(FIT_RATE_LIMIT),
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
        "Too Many Requests",
        "Rate limit exceeded. Please retry after the reset window.",
        {
          ...rateLimitHeaders,
          "RateLimit-Remaining": "0",
          "Retry-After": String(retryAfterSeconds),
          "Cache-Control": NO_STORE,
        }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return problemResponse(
        400,
        "Bad Request",
        "Request body must be valid JSON.",
        { ...rateLimitHeaders, "Cache-Control": NO_STORE }
      );
    }

    const parsed = smartFitInputSchema.safeParse(rawBody);
    if (!parsed.success) {
      const detail = parsed.error.issues
        .map((issue) => {
          const path = issue.path.join(".");
          return path ? `${path}: ${issue.message}` : issue.message;
        })
        .join("; ");

      return problemResponse(
        400,
        "Bad Request",
        `Invalid fit prediction request: ${detail}`,
        { ...rateLimitHeaders, "Cache-Control": NO_STORE }
      );
    }

    const result = predictSmartFit(parsed.data);

    return NextResponse.json(
      {
        input: parsed.data,
        result,
      },
      {
        headers: {
          ...rateLimitHeaders,
          "Cache-Control": NO_STORE,
        },
      }
    );
  } catch (err) {
    console.error("[api/v1/ai/fit-predict] Unexpected failure:", err);
    return problemResponse(
      500,
      "Internal Server Error",
      "Fit prediction is temporarily unavailable.",
      { "Cache-Control": NO_STORE, "X-API-Version": API_VERSION }
    );
  }
}
