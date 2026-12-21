import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { asUser } from "@/db";
import { orders } from "@/db/schema";

const MAX_ORDERS = 50;

/** Statuses that still represent money in flight / a live purchase. */
const ACTIVE_STATUSES = new Set([
  "pending_payment",
  "paid",
  "cod_confirmed",
  "processing",
  "shipped",
]);

/** Statuses excluded from "total spent" — the buyer got (or will get) money back. */
const VOID_STATUSES = new Set(["cancelled", "refunded"]);

interface StatementItem {
  sku: string;
  productTitleEn: string;
  productTitleBn: string;
  variantLabelEn: string;
  variantLabelBn: string;
  quantity: number;
  unitPricePaisa: number;
}

interface RawSnapshotItem {
  sku?: unknown;
  productSlug?: unknown;
  productTitleEn?: unknown;
  productTitleBn?: unknown;
  titleEn?: unknown;
  titleBn?: unknown;
  variantLabelEn?: unknown;
  variantLabelBn?: unknown;
  quantity?: unknown;
  unitPricePaisa?: unknown;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asCount(value: unknown, fallback = 0): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : fallback;
}

/**
 * Safely reads `addressSnapshot.itemsJson` (a JSON string written at checkout)
 * and maps it to a minimal, PII-free typed item list. Any malformed or legacy
 * snapshot degrades to an empty array instead of throwing.
 */
function parseStatementItems(
  snapshot: Record<string, string> | null | undefined
): StatementItem[] {
  const raw = snapshot?.itemsJson;
  if (typeof raw !== "string" || raw.length === 0) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const items: StatementItem[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as RawSnapshotItem;

    const sku = asString(item.sku);
    const titleEn = asString(item.productTitleEn) || asString(item.titleEn);
    const titleBn = asString(item.productTitleBn) || asString(item.titleBn);
    const titleFallback = titleEn || titleBn || sku;
    if (!sku && !titleEn && !titleBn) continue;

    items.push({
      sku,
      productTitleEn: titleEn || titleFallback,
      productTitleBn: titleBn || titleFallback,
      variantLabelEn: asString(item.variantLabelEn),
      variantLabelBn: asString(item.variantLabelBn),
      quantity: asCount(item.quantity, 1),
      unitPricePaisa: asCount(item.unitPricePaisa, 0),
    });
  }
  return items;
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ title: "Unauthorized", status: 401 }, { status: 401 });
  }

  const rows = await asUser(
    { userId: session.user.id, role: session.user.role },
    async (tx) =>
      tx
        .select({
          id: orders.id,
          number: orders.number,
          status: orders.status,
          subtotalPaisa: orders.subtotalPaisa,
          shippingPaisa: orders.shippingPaisa,
          discountPaisa: orders.discountPaisa,
          taxPaisa: orders.taxPaisa,
          totalPaisa: orders.totalPaisa,
          currency: orders.currency,
          createdAt: orders.createdAt,
          addressSnapshot: orders.addressSnapshot,
        })
        .from(orders)
        .where(eq(orders.userId, session.user.id))
        .orderBy(desc(orders.createdAt))
        .limit(MAX_ORDERS)
  );

  let deliveredCount = 0;
  let activeCount = 0;
  let cancelledOrRefundedCount = 0;
  let totalSpentPaisa = 0;
  let deliveredSpentPaisa = 0;
  let totalShippingPaisa = 0;
  let totalDiscountPaisa = 0;

  const statement = rows.map((row) => {
    if (row.status === "delivered") {
      deliveredCount += 1;
      deliveredSpentPaisa += row.totalPaisa;
    } else if (ACTIVE_STATUSES.has(row.status)) {
      activeCount += 1;
    }
    if (VOID_STATUSES.has(row.status)) {
      cancelledOrRefundedCount += 1;
    } else {
      // Only live + delivered orders count as money actually spent.
      totalSpentPaisa += row.totalPaisa;
    }

    totalShippingPaisa += row.shippingPaisa;
    totalDiscountPaisa += row.discountPaisa;

    return {
      id: row.id,
      number: row.number,
      status: row.status,
      subtotalPaisa: row.subtotalPaisa,
      shippingPaisa: row.shippingPaisa,
      discountPaisa: row.discountPaisa,
      taxPaisa: row.taxPaisa,
      totalPaisa: row.totalPaisa,
      currency: row.currency,
      createdAt: row.createdAt,
      // Never leak the raw snapshot (recipient phone, street address, postcode).
      items: parseStatementItems(row.addressSnapshot),
    };
  });

  return NextResponse.json({
    orders: statement,
    summary: {
      totalOrders: statement.length,
      deliveredCount,
      activeCount,
      cancelledOrRefundedCount,
      totalSpentPaisa,
      deliveredSpentPaisa,
      totalShippingPaisa,
      totalDiscountPaisa,
    },
  });
}
