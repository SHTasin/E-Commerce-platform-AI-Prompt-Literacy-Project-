"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Package,
  RotateCcw,
  Search,
  Truck,
  XCircle,
} from "lucide-react";
import { formatPaisaToBdt } from "@/lib/format";
import type { OrderData } from "@/modules/orders/queries";

const STATUS_STEPS = [
  { key: "pending_payment", labelEn: "Pending Payment", labelBn: "পেমেন্ট অপেক্ষমাণ", icon: Clock },
  { key: "paid", labelEn: "Paid", labelBn: "পেমেন্ট সম্পন্ন", icon: CheckCircle2 },
  { key: "cod_confirmed", labelEn: "COD Confirmed", labelBn: "COD নিশ্চিত", icon: CheckCircle2 },
  { key: "processing", labelEn: "Processing", labelBn: "প্রক্রিয়াজাত হচ্ছে", icon: Package },
  { key: "shipped", labelEn: "Shipped", labelBn: "পরিবহনে", icon: Truck },
  { key: "delivered", labelEn: "Delivered", labelBn: "পৌঁছে গেছে", icon: CheckCircle2 },
  { key: "cancelled", labelEn: "Cancelled", labelBn: "বাতিল হয়েছে", icon: XCircle },
  { key: "refunded", labelEn: "Refunded", labelBn: "রিফান্ড হয়েছে", icon: RotateCcw },
] as const;

function formatShippingMethodLabel(method: string, locale: "en" | "bn"): string {
  if (method === "standard" || !method) {
    return locale === "bn" ? "স্ট্যান্ডার্ড ডেলিভারি" : "Standard Delivery";
  }
  return method;
}

function formatPaymentLabel(method: string, status: string, locale: "en" | "bn"): string {
  const methodLabel =
    method === "cod"
      ? locale === "bn"
        ? "ওপেন-বক্স ক্যাশ অন ডেলিভারি"
        : "Open-Box Cash on Delivery"
      : method === "sslcommerz"
        ? "SSLCommerz"
        : method || (locale === "bn" ? "অজানা" : "N/A");
  return status ? `${methodLabel} (${status})` : methodLabel;
}

const CANCELLABLE_ORDER_STATUSES = new Set([
  "pending_payment",
  "paid",
  "cod_confirmed",
  "processing",
]);

function CopyButton({ value, locale }: { value: string; locale: "en" | "bn" }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard is unavailable in some insecure contexts; fail quietly.
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={
        copied
          ? locale === "bn"
            ? "কপি হয়েছে"
            : "Copied!"
          : locale === "bn"
            ? "কপি করুন"
            : "Copy"
      }
      className="haat-press inline-flex min-h-[32px] items-center gap-1 rounded-full border border-border bg-surface px-2.5 text-[11px] font-medium text-ink-muted transition-colors hover:border-primary hover:text-ink"
    >
      {copied ? (
        <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      {copied
        ? locale === "bn"
          ? "কপি হয়েছে!"
          : "Copied!"
        : locale === "bn"
          ? "কপি"
          : "Copy"}
    </button>
  );
}

export function TrackView({
  locale,
  orderData,
  orderNumber = "",
  guestToken = "",
}: {
  locale: "en" | "bn";
  orderData: OrderData | null;
  orderNumber?: string;
  guestToken?: string;
}) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelledNow, setCancelledNow] = useState(false);
  const [lookupOrder, setLookupOrder] = useState(orderNumber);
  const [lookupToken, setLookupToken] = useState(guestToken);

  const canCancel = Boolean(
    orderData &&
      !cancelledNow &&
      CANCELLABLE_ORDER_STATUSES.has(orderData.status)
  );

  async function handleCancelOrder() {
    if (!orderData || cancelling) return;
    const confirmed = window.confirm(
      locale === "bn"
        ? "আপনি কি নিশ্চিত যে আপনি এই অর্ডারটি বাতিল করতে চান?"
        : "Are you sure you want to cancel this order?"
    );
    if (!confirmed) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await fetch("/api/orders/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: orderData.number,
          ...(guestToken ? { token: guestToken } : {}),
        }),
      });
      const data = (await res.json()) as { title?: string };
      if (!res.ok) {
        setCancelError(
          data.title ??
            (locale === "bn"
              ? "অর্ডার বাতিল করা যায়নি।"
              : "Could not cancel order.")
        );
        return;
      }
      setCancelledNow(true);
      router.refresh();
    } catch {
      setCancelError(
        locale === "bn"
          ? "অর্ডার বাতিল করতে নেটওয়ার্ক ত্রুটি হয়েছে।"
          : "Network error while cancelling order."
      );
    } finally {
      setCancelling(false);
    }
  }
  const tTrack = useTranslations("track");
  const tCatalog = useTranslations("catalog");

  function handleLookupSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const order = lookupOrder.trim();
    const token = lookupToken.trim();
    if (!order || !token) return;
    router.push(
      `/${locale}/track?order=${encodeURIComponent(order)}&token=${encodeURIComponent(token)}`
    );
  }

  const hasLookupParams = Boolean(orderNumber.trim() || guestToken.trim());

  const lookupForm = (
    <section className="haat-glass rounded-2xl border p-6 sm:p-8">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-warm text-primary">
          <Search className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-xl font-medium text-ink">
            {locale === "bn" ? "আপনার অর্ডার খুঁজুন" : "Find your order"}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            {locale === "bn"
              ? "অর্ডার নিশ্চিতকরণে থাকা অর্ডার নম্বর ও ব্যক্তিগত ট্র্যাকিং টোকেন লিখুন।"
              : "Enter the order number and private tracking token from your order confirmation."}
          </p>
        </div>
      </div>

      <form onSubmit={handleLookupSubmit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="track-order-number"
            className="block text-xs font-medium text-ink"
          >
            {locale === "bn" ? "অর্ডার নম্বর" : "Order number"}
          </label>
          <input
            id="track-order-number"
            type="text"
            required
            value={lookupOrder}
            onChange={(e) => setLookupOrder(e.target.value)}
            placeholder="HAAT-..."
            autoComplete="off"
            className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
          />
        </div>
        <div>
          <label
            htmlFor="track-token"
            className="block text-xs font-medium text-ink"
          >
            {locale === "bn" ? "ট্র্যাকিং টোকেন" : "Tracking token"}
          </label>
          <input
            id="track-token"
            type="text"
            required
            value={lookupToken}
            onChange={(e) => setLookupToken(e.target.value)}
            placeholder="••••••••"
            autoComplete="off"
            className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="haat-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-fg hover:bg-primary-hover sm:w-auto"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {locale === "bn" ? "অর্ডার খুঁজুন" : "Track Order"}
          </button>
        </div>
      </form>
    </section>
  );

  if (!orderData) {
    return (
      <div className="min-h-screen bg-bg text-ink pb-16">
        <header className="haat-glass sticky top-0 z-40 border-b">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <h1 className="font-display text-xl font-medium text-ink">
              {tTrack("title")}
            </h1>
          </div>
        </header>

        <main className="mx-auto max-w-3xl space-y-6 px-4 py-12">
          {hasLookupParams && (
            <div className="haat-glass rounded-2xl border p-8 text-center sm:p-12">
              <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-surface-warm text-ink-muted">
                <XCircle className="h-8 w-8" />
              </div>
              <h2 className="font-display text-2xl font-medium text-ink">
                {tTrack("orderNotFound")}
              </h2>
              <p className="mt-2 text-ink-muted">
                {tTrack("orderNotFoundBody")}
              </p>
            </div>
          )}
          {lookupForm}
        </main>
      </div>
    );
  }

  const isTerminal =
    orderData.status === "cancelled" || orderData.status === "refunded";
  const isCodOrder =
    orderData.status === "cod_confirmed" || orderData.paymentMethod === "cod";
  const timelineSteps = isTerminal
    ? STATUS_STEPS.filter((s) => s.key === orderData.status)
    : STATUS_STEPS.filter(
        (s) =>
          s.key !== "cancelled" &&
          s.key !== "refunded" &&
          (isCodOrder ? s.key !== "paid" : s.key !== "cod_confirmed")
      );
  const currentStepIndex = timelineSteps.findIndex(
    (s) => s.key === orderData.status
  );
  const activeStatusMeta = STATUS_STEPS.find((s) => s.key === orderData.status);

  return (
    <div className="min-h-screen bg-bg text-ink pb-16">
      <header className="haat-glass sticky top-0 z-40 border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <h1 className="font-display text-xl font-medium text-ink">
            {tTrack("title")}
          </h1>
          <div className="flex items-center gap-2">
            <p className="text-sm text-ink-muted">#{orderData.number}</p>
            <CopyButton value={orderData.number} locale={locale} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Order Status Timeline */}
        <section className="haat-glass mb-6 rounded-2xl border p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-medium text-ink">
                {tTrack("orderStatus")}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                {locale === "bn"
                  ? `আজ ${new Date(orderData.createdAt).toLocaleDateString("bn-BD")}`
                  : `Placed ${new Date(orderData.createdAt).toLocaleDateString("en-GB")}`}
              </p>
            </div>
            <div className="text-right">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                  orderData.status === "delivered"
                    ? "bg-success/10 text-success"
                    : orderData.status === "cancelled" || orderData.status === "refunded"
                      ? "bg-danger/10 text-danger"
                      : orderData.status === "shipped" ||
                          orderData.status === "processing" ||
                          orderData.status === "paid" ||
                          orderData.status === "cod_confirmed"
                        ? "bg-primary/10 text-primary"
                        : "bg-warning/10 text-warning"
                }`}
              >
                {activeStatusMeta
                  ? locale === "bn"
                    ? activeStatusMeta.labelBn
                    : activeStatusMeta.labelEn
                  : orderData.status}
              </span>
            </div>
          </div>

          {/* Timeline */}
          <div className="mt-8">
            <div className="flex items-center justify-between">
              {timelineSteps.map((step, idx) => {
                const isCompleted = !isTerminal && idx <= currentStepIndex;
                const Icon = step.icon;

                return (
                  <div
                    key={step.key}
                    className="flex flex-1 flex-col items-center gap-2"
                  >
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-full border-2 ${
                        isTerminal
                          ? "border-danger bg-danger text-primary-fg"
                          : isCompleted
                            ? "border-primary bg-primary text-primary-fg"
                            : "border-border bg-bg text-ink-muted"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="text-center">
                      <p
                        className={`text-xs font-medium ${
                          isTerminal || isCompleted ? "text-ink" : "text-ink-muted"
                        }`}
                      >
                        {locale === "bn" ? step.labelBn : step.labelEn}
                      </p>
                      {idx < timelineSteps.length - 1 && (
                        <div
                          className={`mt-1 h-0.5 w-full ${
                            isCompleted ? "bg-primary" : "bg-border"
                          }`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Order Details */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Items */}
          <section className="haat-glass rounded-2xl border p-6">
            <h3 className="font-display text-lg font-medium text-ink">
              {tTrack("orderItems")}
            </h3>
            <div className="mt-4 space-y-4">
              {orderData.items.map((item) => (
                <div key={item.sku} className="flex gap-4">
                  <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-border bg-surface-warm text-ink-muted">
                    <Package className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-ink line-clamp-1">
                      {locale === "bn" ? item.productTitleBn : item.productTitleEn}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {item.sku} · {item.quantity} ×{" "}
                      {formatPaisaToBdt(item.unitPricePaisa, locale)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 border-t border-border pt-4 space-y-2 text-xs">
              <div className="flex justify-between text-ink-muted">
                <span>{tCatalog("subtotal")}</span>
                <span className="tabular-price">
                  {formatPaisaToBdt(orderData.subtotalPaisa, locale)}
                </span>
              </div>
              <div className="flex justify-between text-ink-muted">
                <span>{tTrack("shipping")}</span>
                <span className="tabular-price">
                  {formatPaisaToBdt(orderData.shippingPaisa, locale)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-ink">
                <span>{tCatalog("total")}</span>
                <span className="tabular-price text-lg">
                  {formatPaisaToBdt(orderData.totalPaisa, locale)}
                </span>
              </div>
            </div>
          </section>

          {/* Shipping Info */}
          <section className="haat-glass rounded-2xl border p-6">
            <h3 className="font-display text-lg font-medium text-ink">
              {tTrack("shippingInfo")}
            </h3>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <p className="text-ink-muted">{tTrack("recipient")}</p>
                <p className="font-medium text-ink">{orderData.recipientName}</p>
              </div>
              <div>
                <p className="text-ink-muted">{tTrack("phone")}</p>
                <p className="font-medium text-ink">{orderData.phone}</p>
              </div>
              <div>
                <p className="text-ink-muted">{tTrack("address")}</p>
                <p className="font-medium text-ink">{orderData.address}</p>
                <p className="font-medium text-ink">
                  {orderData.upazila}, {orderData.district}, {orderData.division}{" "}
                  {orderData.postcode}
                </p>
              </div>
              <div className="border-t border-border pt-3">
                <p className="text-ink-muted">{tTrack("shippingMethod")}</p>
                <p className="font-medium text-ink">
                  {formatShippingMethodLabel(orderData.shippingMethod, locale)}
                </p>
              </div>
              <div className="border-t border-border pt-3">
                <p className="text-ink-muted">{tTrack("paymentMethod")}</p>
                <p className="font-medium text-ink">
                  {formatPaymentLabel(orderData.paymentMethod, orderData.paymentStatus, locale)}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Shipment Tracking (all per-seller shipments) */}
        {orderData.shipments.length > 0 && (
          <section className="haat-glass mt-6 rounded-2xl border p-6">
            <h3 className="font-display text-lg font-medium text-ink">
              {tTrack("shipmentTracking")}
            </h3>
            <div className="mt-4 space-y-4">
              {orderData.shipments.map((sh) => (
                <div
                  key={sh.id}
                  className="grid gap-4 rounded-xl border border-border/60 bg-surface/60 p-4 sm:grid-cols-2"
                >
                  <div>
                    <p className="text-ink-muted">{tTrack("carrier")}</p>
                    <p className="font-medium text-ink">{sh.carrier}</p>
                  </div>
                  <div>
                    <p className="text-ink-muted">{tTrack("trackingNumber")}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <p className="font-medium text-ink font-mono">
                        {sh.trackingNumber}
                      </p>
                      <CopyButton value={sh.trackingNumber} locale={locale} />
                    </div>
                  </div>
                  <div>
                    <p className="text-ink-muted">{tTrack("currentLocation")}</p>
                    <p className="font-medium text-ink">{sh.currentLocation}</p>
                  </div>
                  <div>
                    <p className="text-ink-muted">{tTrack("estimatedDelivery")}</p>
                    <p className="font-medium text-ink">
                      {sh.estimatedDelivery
                        ? new Date(sh.estimatedDelivery).toLocaleDateString(
                            locale === "bn" ? "bn-BD" : "en-GB"
                          )
                        : "TBD"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {orderData && (canCancel || cancelledNow || cancelError) && (
          <section className="haat-glass mt-6 rounded-2xl border p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-medium text-ink">
                  {locale === "bn" ? "অর্ডার নিয়ন্ত্রণ" : "Order Actions"}
                </h3>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {cancelledNow
                    ? locale === "bn"
                      ? "আপনার অর্ডারটি বাতিল করা হয়েছে এবং স্টক ফিরিয়ে দেওয়া হয়েছে।"
                      : "This order has been cancelled and reserved stock was released."
                    : locale === "bn"
                      ? "শিপমেন্ট শুরু হওয়ার আগে অর্ডার বাতিল করতে পারবেন।"
                      : "You can cancel this order before it ships."}
                </p>
              </div>
              {canCancel && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => void handleCancelOrder()}
                  className="haat-press inline-flex min-h-[42px] items-center rounded-full border border-danger/40 bg-danger/10 px-5 text-xs font-semibold text-danger hover:bg-danger/20 disabled:opacity-50"
                >
                  {cancelling
                    ? locale === "bn"
                      ? "বাতিল হচ্ছে…"
                      : "Cancelling…"
                    : locale === "bn"
                      ? "অর্ডার বাতিল করুন"
                      : "Cancel Order"}
                </button>
              )}
            </div>
            {cancelError && (
              <p className="mt-3 text-xs text-danger">{cancelError}</p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
