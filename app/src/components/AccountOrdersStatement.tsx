"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  ChevronDown,
  Download,
  Package,
  Printer,
  RotateCcw,
  Truck,
} from "lucide-react";
import { Link } from "@/i18n/routing";
import { formatPaisaToBdt } from "@/lib/format";

interface OrderItemRecord {
  sku: string;
  productTitleEn: string;
  productTitleBn: string;
  variantLabelEn: string;
  variantLabelBn: string;
  quantity: number;
  unitPricePaisa: number;
}

interface OrderRecord {
  id: string;
  number: string;
  status: string;
  subtotalPaisa: number;
  shippingPaisa: number;
  discountPaisa: number;
  taxPaisa: number;
  totalPaisa: number;
  currency: string;
  createdAt: string;
  items: OrderItemRecord[];
}

interface OrderSummary {
  totalOrders: number;
  deliveredCount: number;
  activeCount: number;
  cancelledOrRefundedCount: number;
  totalSpentPaisa: number;
  deliveredSpentPaisa: number;
  totalShippingPaisa: number;
  totalDiscountPaisa: number;
}

const EMPTY_SUMMARY: OrderSummary = {
  totalOrders: 0,
  deliveredCount: 0,
  activeCount: 0,
  cancelledOrRefundedCount: 0,
  totalSpentPaisa: 0,
  deliveredSpentPaisa: 0,
  totalShippingPaisa: 0,
  totalDiscountPaisa: 0,
};

const ACTIVE_STATUSES = new Set([
  "pending_payment",
  "paid",
  "cod_confirmed",
  "processing",
  "shipped",
]);

const VOID_STATUSES = new Set(["cancelled", "refunded"]);

const ORDER_STATUS_META: Record<string, { en: string; bn: string; badge: string }> = {
  pending_payment: {
    en: "Pending Payment",
    bn: "পেমেন্ট অপেক্ষমাণ",
    badge: "border-warning/40 bg-warning/10 text-warning",
  },
  paid: {
    en: "Paid",
    bn: "পেমেন্ট সম্পন্ন",
    badge: "border-primary/30 bg-primary/5 text-primary",
  },
  cod_confirmed: {
    en: "COD Confirmed",
    bn: "COD নিশ্চিত",
    badge: "border-primary/30 bg-primary/5 text-primary",
  },
  processing: {
    en: "Processing",
    bn: "প্রক্রিয়াজাত হচ্ছে",
    badge: "border-primary/30 bg-primary/5 text-primary",
  },
  shipped: {
    en: "Shipped",
    bn: "পরিবহনে",
    badge: "border-primary/30 bg-primary/5 text-primary",
  },
  delivered: {
    en: "Delivered",
    bn: "পৌঁছে গেছে",
    badge: "border-success/40 bg-success/10 text-success",
  },
  cancelled: {
    en: "Cancelled",
    bn: "বাতিল হয়েছে",
    badge: "border-danger/40 bg-danger/10 text-danger",
  },
  refunded: {
    en: "Refunded",
    bn: "রিফান্ড হয়েছে",
    badge: "border-danger/40 bg-danger/10 text-danger",
  },
};

type FilterKey = "all" | "active" | "delivered" | "void";

function orderStatusMeta(status: string, locale: "en" | "bn") {
  const meta = ORDER_STATUS_META[status];
  if (!meta) {
    return { label: status, badge: "border-border bg-surface text-ink-muted" };
  }
  return { label: locale === "bn" ? meta.bn : meta.en, badge: meta.badge };
}

function formatStatementDate(value: string, locale: "en" | "bn"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Taka amount as a bare decimal string (for CSV, not display). */
function paisaToCsvAmount(paisa: number): string {
  return (paisa / 100).toFixed(2);
}

/**
 * CSV formula-injection guard: any value starting with =, +, -, @, tab or CR
 * is prefixed with a single quote so spreadsheets treat it as text.
 */
function csvCell(value: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function buildStatementCsv(
  orders: OrderRecord[],
  locale: "en" | "bn"
): string {
  const header = [
    "Date",
    "Order #",
    "Status",
    "Items",
    "Subtotal (BDT)",
    "Shipping (BDT)",
    "Discount (BDT)",
    "Total (BDT)",
    "Items Detail",
  ];

  const rows = orders.map((order) => {
    const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const detail = order.items
      .map((item) => {
        const title = locale === "bn" ? item.productTitleBn : item.productTitleEn;
        const variant = locale === "bn" ? item.variantLabelBn : item.variantLabelEn;
        const parts = [title];
        if (variant) parts.push(variant);
        if (item.sku) parts.push(`SKU ${item.sku}`);
        parts.push(`x${item.quantity}`);
        parts.push(paisaToCsvAmount(item.unitPricePaisa));
        return parts.join(" / ");
      })
      .join(" | ");

    return [
      formatStatementDate(order.createdAt, "en"),
      order.number,
      orderStatusMeta(order.status, "en").label,
      String(itemCount),
      paisaToCsvAmount(order.subtotalPaisa),
      paisaToCsvAmount(order.shippingPaisa),
      paisaToCsvAmount(order.discountPaisa),
      paisaToCsvAmount(order.totalPaisa),
      detail,
    ];
  });

  return [header, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}

export function AccountOrdersStatement({
  locale,
  userName,
  userEmail,
}: {
  locale: "en" | "bn";
  userName: string;
  userEmail: string;
}) {
  const tr = useCallback(
    (en: string, bn: string) => (locale === "bn" ? bn : en),
    [locale]
  );

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [summary, setSummary] = useState<OrderSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const loadOrders = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/account/orders", {
        cache: "no-store",
        signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        orders?: OrderRecord[];
        summary?: OrderSummary;
      };
      if (signal?.aborted) return;
      setOrders(Array.isArray(data.orders) ? data.orders : []);
      setSummary(data.summary ?? EMPTY_SUMMARY);
    } catch (err) {
      if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) {
        return;
      }
      setOrders([]);
      setSummary(EMPTY_SUMMARY);
      setError(
        tr(
          "Could not load your purchase statement. Please try again.",
          "আপনার ক্রয়ের বিবরণী লোড করা যায়নি। আবার চেষ্টা করুন।"
        )
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [tr]);

  useEffect(() => {
    const controller = new AbortController();
    void loadOrders(controller.signal);
    return () => controller.abort();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    if (filter === "all") return orders;
    if (filter === "active") return orders.filter((o) => ACTIVE_STATUSES.has(o.status));
    if (filter === "delivered") return orders.filter((o) => o.status === "delivered");
    return orders.filter((o) => VOID_STATUSES.has(o.status));
  }, [orders, filter]);

  function toggleOrder(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleDownloadCsv() {
    if (filteredOrders.length === 0) return;
    const csv = buildStatementCsv(filteredOrders, locale);
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `haat-purchase-statement-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const filters: Array<{ key: FilterKey; en: string; bn: string; count: number }> = [
    { key: "all", en: "All", bn: "সব", count: orders.length },
    {
      key: "active",
      en: "Active",
      bn: "চলমান",
      count: orders.filter((o) => ACTIVE_STATUSES.has(o.status)).length,
    },
    {
      key: "delivered",
      en: "Delivered",
      bn: "পৌঁছে দেওয়া",
      count: orders.filter((o) => o.status === "delivered").length,
    },
    {
      key: "void",
      en: "Cancelled / Refunded",
      bn: "বাতিল / রিফান্ড",
      count: orders.filter((o) => VOID_STATUSES.has(o.status)).length,
    },
  ];

  const kpis: Array<{ en: string; bn: string; value: string; hint?: string }> = [
    {
      en: "Total Orders",
      bn: "মোট অর্ডার",
      value: String(summary.totalOrders),
      hint: tr("Latest 50 orders", "সর্বশেষ ৫০টি অর্ডার"),
    },
    {
      en: "Total Spent",
      bn: "মোট ব্যয়",
      value: formatPaisaToBdt(summary.totalSpentPaisa, locale),
      hint: tr("Excl. cancelled / refunded", "বাতিল / রিফান্ড বাদে"),
    },
    {
      en: "Delivered",
      bn: "পৌঁছে দেওয়া",
      value: String(summary.deliveredCount),
      hint: formatPaisaToBdt(summary.deliveredSpentPaisa, locale),
    },
    {
      en: "Cancelled / Refunded",
      bn: "বাতিল / রিফান্ড",
      value: String(summary.cancelledOrRefundedCount),
      hint: tr(
        `${summary.activeCount} active`,
        `${summary.activeCount}টি চলমান`
      ),
    },
  ];

  return (
    <section
      id="orders"
      className="haat-stagger scroll-mt-24 space-y-6"
      aria-labelledby="orders-statement-title"
    >
      {/* ---------------- Section A — Statement of Previous Purchases ---------------- */}
      <div className="haat-glass rounded-2xl border p-5 sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="orders-statement-title"
              className="inline-flex items-center gap-2 font-display text-xl font-medium text-ink sm:text-2xl"
            >
              <Package className="h-5 w-5 text-primary" aria-hidden="true" />
              {tr("Statement of Previous Purchases", "পূর্ববর্তী ক্রয়ের বিবরণী")}
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              {userName || userEmail
                ? tr("Prepared for ", "প্রস্তুত করা হয়েছে — ") + (userName || userEmail)
                : tr(
                    "Every order you have placed with Haat.",
                    "হাটে আপনার প্রতিটি অর্ডারের বিবরণ।"
                  )}
            </p>
          </div>

          <div className="haat-print-hide flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="haat-press inline-flex min-h-[44px] items-center gap-2 rounded-md border border-border bg-surface px-3.5 text-xs font-medium text-ink hover:border-primary hover:bg-surface-warm"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              {tr("Print / Save PDF", "প্রিন্ট / পিডিএফ সংরক্ষণ")}
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={filteredOrders.length === 0}
              className="haat-press inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-3.5 text-xs font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-50"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {tr("Download CSV", "CSV ডাউনলোড")}
            </button>
          </div>
        </header>

        {/* KPI cards */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {kpis.map((kpi) => (
            <div
              key={kpi.en}
              className="rounded-xl border border-border bg-surface-warm p-3.5 sm:p-4"
            >
              <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                {locale === "bn" ? kpi.bn : kpi.en}
              </p>
              <p className="tabular-price mt-1.5 text-lg font-semibold text-ink sm:text-xl">
                {kpi.value}
              </p>
              {kpi.hint && (
                <p className="mt-0.5 text-[11px] text-ink-muted">{kpi.hint}</p>
              )}
            </div>
          ))}
        </div>

        {/* Filter pills */}
        <div
          className="haat-print-hide mt-5 flex flex-wrap gap-2"
          role="group"
          aria-label={tr("Filter orders", "অর্ডার ফিল্টার")}
        >
          {filters.map((pill) => {
            const active = filter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(pill.key)}
                className={`haat-press inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-surface text-ink-muted hover:border-primary/40 hover:text-ink"
                }`}
              >
                {locale === "bn" ? pill.bn : pill.en}
                <span className="tabular-price text-[11px] opacity-70">
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        {loading && (
          <div className="mt-5 space-y-2" role="status" aria-live="polite">
            <p className="text-xs text-ink-muted">
              {tr("Loading your orders…", "আপনার অর্ডার লোড হচ্ছে…")}
            </p>
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="h-9 animate-pulse rounded-md bg-surface-warm"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="mt-5 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-xs text-danger"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void loadOrders()}
              className="haat-press mt-2 inline-flex min-h-[36px] items-center rounded-md border border-danger/40 px-3 text-xs font-medium text-danger hover:bg-danger/10"
            >
              {tr("Try again", "আবার চেষ্টা করুন")}
            </button>
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div className="mt-5 flex flex-col items-center rounded-xl border border-border bg-bg p-6 text-center text-xs text-ink-muted">
            <Image
              src="/assets/empty-states/empty-orders.svg"
              alt=""
              width={72}
              height={72}
              loading="lazy"
              unoptimized
              className="mb-3"
            />
            <p className="font-medium text-ink">
              {tr("No orders yet", "এখনো কোনো অর্ডার নেই")}
            </p>
            <p className="mt-1">
              {tr(
                "Once you place your first order, your statement will appear here.",
                "আপনার প্রথম অর্ডার দিলে বিবরণী এখানে দেখা যাবে।"
              )}
            </p>
            <Link
              href="/shop"
              className="haat-press mt-4 inline-flex min-h-[44px] items-center justify-center rounded-md bg-primary px-5 text-xs font-medium text-primary-fg hover:bg-primary-hover"
            >
              {tr("Browse the shop", "দোকানে যান")}
            </Link>
          </div>
        )}

        {!loading && !error && orders.length > 0 && (
          <>
            <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-surface">
              <table className="w-full min-w-[760px] text-left text-sm">
                <caption className="sr-only">
                  {tr(
                    "Statement of previous purchases",
                    "পূর্ববর্তী ক্রয়ের বিবরণী"
                  )}
                </caption>
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-ink-muted">
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {tr("Date", "তারিখ")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {tr("Order #", "অর্ডার নং")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      {tr("Items", "আইটেম")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      {tr("Subtotal", "সাবটোটাল")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      {tr("Shipping", "শিপিং")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      {tr("Discount", "ডিসকাউন্ট")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      {tr("Total", "মোট")}
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      {tr("Status", "স্ট্যাটাস")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => {
                    const statusMeta = orderStatusMeta(order.status, locale);
                    const itemCount = order.items.reduce(
                      (sum, item) => sum + item.quantity,
                      0
                    );
                    return (
                      <tr
                        key={order.id}
                        className="border-b border-border/60 last:border-b-0"
                      >
                        <td className="px-3 py-2.5 text-xs text-ink-muted">
                          {formatStatementDate(order.createdAt, locale)}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs font-medium text-ink">
                          #{order.number}
                        </td>
                        <td className="tabular-price px-3 py-2.5 text-right text-xs text-ink-muted">
                          {itemCount}
                        </td>
                        <td className="tabular-price px-3 py-2.5 text-right text-xs text-ink">
                          {formatPaisaToBdt(order.subtotalPaisa, locale)}
                        </td>
                        <td className="tabular-price px-3 py-2.5 text-right text-xs text-ink-muted">
                          {formatPaisaToBdt(order.shippingPaisa, locale)}
                        </td>
                        <td className="tabular-price px-3 py-2.5 text-right text-xs text-ink-muted">
                          {order.discountPaisa > 0
                            ? `−${formatPaisaToBdt(order.discountPaisa, locale)}`
                            : formatPaisaToBdt(0, locale)}
                        </td>
                        <td className="tabular-price px-3 py-2.5 text-right text-xs font-semibold text-ink">
                          {formatPaisaToBdt(order.totalPaisa, locale)}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusMeta.badge}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredOrders.length === 0 && (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-3 py-6 text-center text-xs text-ink-muted"
                      >
                        {tr(
                          "No orders in this filter.",
                          "এই ফিল্টারে কোনো অর্ডার নেই।"
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border bg-surface-warm">
                    <td
                      colSpan={3}
                      className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted"
                    >
                      {tr(
                        `Showing ${filteredOrders.length} of ${orders.length}`,
                        `${orders.length}টির মধ্যে ${filteredOrders.length}টি`
                      )}
                    </td>
                    <td className="tabular-price px-3 py-2.5 text-right text-xs font-medium text-ink">
                      {formatPaisaToBdt(
                        filteredOrders.reduce((s, o) => s + o.subtotalPaisa, 0),
                        locale
                      )}
                    </td>
                    <td className="tabular-price px-3 py-2.5 text-right text-xs text-ink-muted">
                      {formatPaisaToBdt(
                        filteredOrders.reduce((s, o) => s + o.shippingPaisa, 0),
                        locale
                      )}
                    </td>
                    <td className="tabular-price px-3 py-2.5 text-right text-xs text-ink-muted">
                      {formatPaisaToBdt(
                        filteredOrders.reduce((s, o) => s + o.discountPaisa, 0),
                        locale
                      )}
                    </td>
                    <td className="tabular-price px-3 py-2.5 text-right text-xs font-semibold text-ink">
                      {formatPaisaToBdt(
                        filteredOrders
                          .filter((o) => !VOID_STATUSES.has(o.status))
                          .reduce((s, o) => s + o.totalPaisa, 0),
                        locale
                      )}
                    </td>
                    <td className="px-3 py-2.5" />
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="mt-2 text-[11px] text-ink-muted">
              {tr(
                `Shipping total ${formatPaisaToBdt(summary.totalShippingPaisa, locale)} · Discounts ${formatPaisaToBdt(summary.totalDiscountPaisa, locale)} · Total spent excludes cancelled and refunded orders.`,
                `মোট শিপিং ${formatPaisaToBdt(summary.totalShippingPaisa, locale)} · ডিসকাউন্ট ${formatPaisaToBdt(summary.totalDiscountPaisa, locale)} · মোট ব্যয়ে বাতিল ও রিফান্ড অর্ডার অন্তর্ভুক্ত নয়।`
              )}
            </p>
          </>
        )}
      </div>

      {/* ---------------- Section B — My Orders List ---------------- */}
      <div className="haat-glass rounded-2xl border p-5 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="inline-flex items-center gap-2 font-display text-xl font-medium text-ink">
            <Truck className="h-5 w-5 text-primary" aria-hidden="true" />
            {tr("My Orders", "আমার অর্ডার")}
          </h2>
          <span className="text-xs text-ink-muted">
            {tr(
              `${filteredOrders.length} shown`,
              `${filteredOrders.length}টি দেখানো হচ্ছে`
            )}
          </span>
        </header>

        {!loading && !error && orders.length > 0 && (
          <ul className="mt-4 space-y-3">
            {filteredOrders.map((order) => {
              const statusMeta = orderStatusMeta(order.status, locale);
              const isOpen = Boolean(expanded[order.id]);
              const itemCount = order.items.reduce(
                (sum, item) => sum + item.quantity,
                0
              );
              return (
                <li
                  key={order.id}
                  className="rounded-xl border border-border bg-bg p-4 text-xs transition-colors hover:border-primary/30"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-medium text-ink">
                        #{order.number}
                      </p>
                      <p className="mt-1 text-ink-muted">
                        {formatStatementDate(order.createdAt, locale)}
                        {" · "}
                        <span className="tabular-price font-semibold text-ink">
                          {formatPaisaToBdt(order.totalPaisa, locale)}
                        </span>
                        {" · "}
                        {tr(
                          `${itemCount} item${itemCount === 1 ? "" : "s"}`,
                          `${itemCount}টি আইটেম`
                        )}
                      </p>
                    </div>
                    <span
                      className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusMeta.badge}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleOrder(order.id)}
                      aria-expanded={isOpen}
                      aria-controls={`order-items-${order.id}`}
                      className="haat-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium text-ink hover:border-primary hover:bg-surface-warm"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                      {isOpen
                        ? tr("Hide items", "আইটেম লুকান")
                        : tr("View items", "আইটেম দেখুন")}
                    </button>
                    <Link
                      href={`/track?order=${encodeURIComponent(order.number)}`}
                      className="haat-press inline-flex min-h-[40px] items-center rounded-md border border-border px-3 text-xs font-medium text-ink hover:border-primary hover:bg-surface-warm"
                    >
                      {tr("Track Order", "ট্র্যাক করুন")}
                    </Link>
                    {order.status === "delivered" && (
                      <Link
                        href={`/contact?topic=return&order=${encodeURIComponent(order.number)}`}
                        className="haat-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-success/40 bg-success/10 px-3 text-xs font-medium text-success hover:border-success"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {tr("Request Return", "রিটার্নের অনুরোধ")}
                      </Link>
                    )}
                  </div>

                  {isOpen && (
                    <div
                      id={`order-items-${order.id}`}
                      className="mt-3 rounded-lg border border-border bg-surface-warm p-3"
                    >
                      {order.items.length === 0 ? (
                        <p className="text-[11px] text-ink-muted">
                          {tr(
                            "Item details are unavailable for this order.",
                            "এই অর্ডারের আইটেমের বিবরণ পাওয়া যায়নি।"
                          )}
                        </p>
                      ) : (
                        <ul className="space-y-2.5">
                          {order.items.map((item, index) => {
                            const title =
                              locale === "bn" ? item.productTitleBn : item.productTitleEn;
                            const variant =
                              locale === "bn" ? item.variantLabelBn : item.variantLabelEn;
                            return (
                              <li
                                key={`${order.id}-${item.sku}-${index}`}
                                className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 pb-2.5 last:border-b-0 last:pb-0"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium text-ink">{title}</p>
                                  {variant && (
                                    <p className="mt-0.5 text-ink-muted">{variant}</p>
                                  )}
                                  {item.sku && (
                                    <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wide text-ink-muted">
                                      {tr("SKU", "SKU")} {item.sku}
                                    </p>
                                  )}
                                </div>
                                <p className="tabular-price shrink-0 text-ink">
                                  {item.quantity} × {formatPaisaToBdt(item.unitPricePaisa, locale)}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      <div className="mt-3 grid gap-1 border-t border-border pt-2.5 text-[11px] text-ink-muted">
                        <p className="flex justify-between">
                          <span>{tr("Subtotal", "সাবটোটাল")}</span>
                          <span className="tabular-price text-ink">
                            {formatPaisaToBdt(order.subtotalPaisa, locale)}
                          </span>
                        </p>
                        <p className="flex justify-between">
                          <span>{tr("Shipping", "শিপিং")}</span>
                          <span className="tabular-price text-ink">
                            {formatPaisaToBdt(order.shippingPaisa, locale)}
                          </span>
                        </p>
                        {order.discountPaisa > 0 && (
                          <p className="flex justify-between">
                            <span>{tr("Discount", "ডিসকাউন্ট")}</span>
                            <span className="tabular-price text-success">
                              −{formatPaisaToBdt(order.discountPaisa, locale)}
                            </span>
                          </p>
                        )}
                        {order.taxPaisa > 0 && (
                          <p className="flex justify-between">
                            <span>{tr("Tax", "কর")}</span>
                            <span className="tabular-price text-ink">
                              {formatPaisaToBdt(order.taxPaisa, locale)}
                            </span>
                          </p>
                        )}
                        <p className="flex justify-between text-xs font-semibold text-ink">
                          <span>{tr("Total", "মোট")}</span>
                          <span className="tabular-price">
                            {formatPaisaToBdt(order.totalPaisa, locale)}
                          </span>
                        </p>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
            {filteredOrders.length === 0 && (
              <li className="rounded-xl border border-border bg-bg p-5 text-center text-xs text-ink-muted">
                {tr(
                  "No orders in this filter.",
                  "এই ফিল্টারে কোনো অর্ডার নেই।"
                )}
              </li>
            )}
          </ul>
        )}

        {!loading && !error && orders.length === 0 && (
          <div className="mt-4 flex flex-col items-center rounded-xl border border-border bg-bg p-6 text-center text-xs text-ink-muted">
            <Image
              src="/assets/empty-states/empty-orders.svg"
              alt=""
              width={72}
              height={72}
              loading="lazy"
              unoptimized
              className="mb-3"
            />
            <p className="font-medium text-ink">
              {tr("No orders yet", "এখনো কোনো অর্ডার নেই")}
            </p>
            <p className="mt-1">
              {tr(
                "Your orders will show up here after checkout.",
                "চেকআউটের পর আপনার অর্ডারগুলো এখানে দেখা যাবে।"
              )}
            </p>
            <Link
              href="/shop"
              className="haat-press mt-4 inline-flex min-h-[44px] items-center justify-center rounded-md bg-primary px-5 text-xs font-medium text-primary-fg hover:bg-primary-hover"
            >
              {tr("Browse the shop", "দোকানে যান")}
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
