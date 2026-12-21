"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { signIn, signOut } from "next-auth/react";
import { MapPin, Package, PackagePlus, RotateCcw, Trash2 } from "lucide-react";
import { Link } from "@/i18n/routing";
import { PortalOptionsNav } from "@/components/panels/PortalOptionsNav";
import {
  getDivisions,
  getDistrictsByDivision,
  getUpazilasByDistrict,
} from "@/lib/bd-geo";
import { formatPaisaToBdt } from "@/lib/format";
import { getPanelRouteForRole, isHaatRole } from "@/lib/rbac";
import { SiteHeader } from "./SiteHeader";

interface AddressRecord {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  division: string;
  district: string;
  upazila: string;
  postcode: string;
  country: string;
  isDefault: boolean;
}

interface OrderRecord {
  id: string;
  number: string;
  status: string;
  totalPaisa: number;
  currency: string;
  createdAt: string;
}

const ORDER_STATUS_META: Record<
  string,
  { en: string; bn: string; badge: string }
> = {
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

function orderStatusMeta(status: string, locale: "en" | "bn") {
  const meta = ORDER_STATUS_META[status];
  if (!meta) {
    return {
      label: status,
      badge: "border-border bg-surface text-ink-muted",
    };
  }
  return { label: locale === "bn" ? meta.bn : meta.en, badge: meta.badge };
}

export function AccountPortal({
  locale,
  user,
}: {
  locale: "en" | "bn";
  user: { id: string; email?: string | null; name?: string | null; role: string } | null;
}) {
  const t = useTranslations("account");
  const tRoles = useTranslations("roles");
  const divisions = getDivisions();
  const roleLabel = isHaatRole(user?.role) ? tRoles(user.role) : user?.role ?? "";
  const panelRoute = getPanelRouteForRole(user?.role);

  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Address Book state
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [ordersList, setOrdersList] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [label, setLabel] = useState("Home");
  const [recipientName, setRecipientName] = useState(user?.name ?? "");
  const [addrPhone, setAddrPhone] = useState("+8801711000000");
  const [line1, setLine1] = useState("");
  const [division, setDivision] = useState("Dhaka");
  const [district, setDistrict] = useState("Dhaka");
  const [upazila, setUpazila] = useState("Dhanmondi");
  const [postcode, setPostcode] = useState("1209");

  const districts = getDistrictsByDivision(division);
  const upazilas = getUpazilasByDistrict(division, district);

  const loadAddresses = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/account/addresses");
      if (res.ok) {
        const data = (await res.json()) as { addresses: AddressRecord[] };
        setAddresses(data.addresses);
      }
    } catch {
      setErrorMsg(
        locale === "bn"
          ? "সংরক্ষিত ঠিকানা লোড করা যায়নি।"
          : "Could not load saved addresses."
      );
    }
  }, [user, locale]);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    setOrdersLoading(true);
    try {
      const res = await fetch("/api/account/orders", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { orders: OrderRecord[] };
        if (Array.isArray(data.orders)) setOrdersList(data.orders);
      }
    } catch {
      // Non-blocking: the My Orders card falls back to its empty state.
    } finally {
      setOrdersLoading(false);
      setOrdersLoaded(true);
    }
  }, [user]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (mode === "register") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fullName, email, password, phone, locale }),
        });
        const data = (await res.json()) as { title?: string; emailVerified?: boolean };
        if (!res.ok) {
          setErrorMsg(data.title ?? "Registration failed");
          return;
        }
        // In non-isolated mode, enforce email verification before sign-in (P1-4)
        if (!data.emailVerified) {
          setStatusMsg(
            locale === "bn"
              ? "অ্যাকাউন্ট তৈরি হয়েছে। সাইন ইন করার আগে আপনার ইমেইল যাচাই করুন।"
              : "Account created. Please verify your email address before signing in."
          );
          setMode("signin");
          return;
        }
      }

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setErrorMsg(
          locale === "bn"
            ? "ভুল ইমেইল অথবা পাসওয়ার্ড (অথবা ইমেইল যাচাই বাকি)।"
            : "Invalid email or password (or email verification pending)."
        );
      } else {
        window.location.reload();
      }
    } catch {
      setErrorMsg(
        locale === "bn" ? "সাইন ইন করতে নেটওয়ার্ক ত্রুটি হয়েছে।" : "Network error while signing in."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/account/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          recipientName,
          phone: addrPhone,
          line1,
          country: "BD",
          division,
          district,
          upazila,
          postcode,
          isDefault: addresses.length === 0,
        }),
      });
      const data = (await res.json()) as { title?: string };
      if (!res.ok) {
        setErrorMsg(data.title ?? "Failed to save address");
        return;
      }
      setLine1("");
      setStatusMsg(
        locale === "bn"
          ? "PostgreSQL RLS-এ ঠিকানা নিরাপদে সংরক্ষিত হয়েছে।"
          : "Address saved safely under PostgreSQL RLS."
      );
      await loadAddresses();
    } catch {
      setErrorMsg("Network error while saving address.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAddress(id: string) {
    if (busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/account/addresses?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setErrorMsg(
          locale === "bn" ? "ঠিকানা মুছে ফেলা যায়নি।" : "Could not delete address."
        );
        return;
      }
      await loadAddresses();
    } catch {
      setErrorMsg("Network error while deleting address.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <SiteHeader locale={locale} userRole={isHaatRole(user?.role) ? user.role : null} active="account" />

      <main className="haat-stagger mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <PortalOptionsNav role="customer" locale={locale} activeKey="account" />
        <h1 className="font-display text-3xl font-medium text-ink">{t("title")}</h1>
        <p className="mt-1.5 text-sm text-ink-muted">{t("subtitle")}</p>

        {errorMsg && (
          <div
            role="alert"
            className="haat-toast mt-6 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div
            role="status"
            className="haat-toast mt-6 rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm text-success"
          >
            {statusMsg}
          </div>
        )}

        {!user ? (
          <section className="haat-card-elevated mt-8 max-w-md rounded-2xl p-6">
            <div className="flex gap-2 border-b border-border pb-4">
              <button
                type="button"
                onClick={() => setMode("signin")}
                className={`haat-press min-h-[44px] flex-1 rounded-md text-xs font-medium ${
                  mode === "signin"
                    ? "bg-primary text-primary-fg"
                    : "bg-surface-warm text-ink-muted"
                }`}
              >
                {t("signInTitle")}
              </button>
              <button
                type="button"
                onClick={() => setMode("register")}
                className={`haat-press min-h-[44px] flex-1 rounded-md text-xs font-medium ${
                  mode === "register"
                    ? "bg-primary text-primary-fg"
                    : "bg-surface-warm text-ink-muted"
                }`}
              >
                {t("registerTitle")}
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              {mode === "register" && (
                <>
                  <div>
                    <label htmlFor="auth-fullname" className="block text-xs font-medium text-ink">
                      {t("fullName")}
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-phone" className="block text-xs font-medium text-ink">
                      {t("phone")}
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      placeholder="+8801711223344"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-ink">
                  {t("email")}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-ink">
                  {t("password")}
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="haat-press min-h-[44px] w-full rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-50"
              >
                {mode === "signin" ? t("signInBtn") : t("registerBtn")}
              </button>
            </form>

            <p className="mt-5 border-t border-border pt-4 text-center text-xs text-ink-muted">
              {locale === "bn"
                ? "বিক্রেতা, বিজ্ঞাপনদাতা বা স্টাফ হিসেবে সাইন ইন করতে চান? "
                : "Signing in as a seller, advertiser, or staff member? "}
              <Link
                href="/portals"
                className="font-semibold text-primary hover:underline"
              >
                {locale === "bn"
                  ? "পার্টনার ও স্টাফ পোর্টালে যান"
                  : "Open Partner & Staff Portals"}
              </Link>
            </p>
          </section>
        ) : (
          <div className="mt-8 grid gap-8 lg:grid-cols-12">
            <section className="haat-card-elevated rounded-2xl p-6 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs uppercase tracking-wider text-success font-semibold">
                    {locale === "bn" ? "ভূমিকা" : "Role"}: {roleLabel}
                  </p>
                  <h2 className="mt-1 font-display text-2xl font-medium text-ink">
                    {user.name ?? user.email}
                  </h2>
                  <p className="text-xs text-ink-muted">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut({ callbackUrl: `/${locale}/account` })}
                  className="haat-press min-h-[44px] rounded-md border border-border px-3.5 text-xs font-medium text-ink hover:bg-surface-warm"
                >
                  {t("signOutBtn")}
                </button>
              </div>

              <Link
                href={panelRoute}
                className="haat-press mt-6 flex items-start gap-3 rounded-xl border border-primary/30 bg-bg p-4 text-xs hover:border-primary"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <PackagePlus className="h-4 w-4" />
                </span>
                <span>
                  <span className="block font-semibold text-ink">
                    {t("rolePanelLink")} · {roleLabel}
                  </span>
                  <span className="mt-1 block text-ink-muted">
                    {t("rolePanelBody")}
                  </span>
                </span>
              </Link>

              <h3 className="mt-8 font-display text-lg font-medium text-ink">
                {t("addressesTitle")}
              </h3>
              <ul className="haat-stagger mt-3 space-y-3">
                {addresses.map((addr) => (
                  <li
                    key={addr.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border bg-bg p-3.5 text-xs transition-colors hover:border-primary/30"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        <MapPin className="mr-1 inline h-3.5 w-3.5 text-accent" />
                        {addr.label} · {addr.recipientName}
                      </p>
                      <p className="mt-1 text-ink-muted">{addr.line1}</p>
                      <p className="text-ink-muted">
                        {addr.upazila}, {addr.district}, {addr.division} — {addr.postcode}
                      </p>
                      <p className="mt-0.5 text-ink-muted">{addr.phone}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDeleteAddress(addr.id)}
                      aria-label={locale === "bn" ? "ঠিকানা মুছুন" : "Delete address"}
                      className="haat-icon-btn inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-danger/10 hover:text-danger disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
                {addresses.length === 0 && (
                  <li className="flex flex-col items-center rounded-xl border border-border bg-bg p-6 text-center text-xs text-ink-muted">
                    <Image
                      src="/assets/empty-states/empty-orders.svg"
                      alt=""
                      width={64}
                      height={64}
                      loading="lazy"
                      unoptimized
                      className="mb-3"
                    />
                    {locale === "bn"
                      ? "এখনো কোনো ডেলিভারি ঠিকানা সংরক্ষিত নেই।"
                      : "No saved Bangladesh delivery addresses yet."}
                  </li>
                )}
              </ul>
            </section>

            <section className="haat-card-elevated rounded-2xl p-6 lg:col-span-7">
              <h2 className="font-display text-xl font-medium text-ink">
                {t("addAddress")}
              </h2>
              <form onSubmit={handleAddAddress} className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="addr-label" className="block text-xs font-medium text-ink">
                    {t("label")}
                  </label>
                  <input
                    id="addr-label"
                    type="text"
                    required
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-recipient" className="block text-xs font-medium text-ink">
                    {t("fullName")}
                  </label>
                  <input
                    id="addr-recipient"
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-phone" className="block text-xs font-medium text-ink">
                    {t("phone")}
                  </label>
                  <input
                    id="addr-phone"
                    type="tel"
                    required
                    value={addrPhone}
                    onChange={(e) => setAddrPhone(e.target.value)}
                    className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-postcode" className="block text-xs font-medium text-ink">
                    {t("postcode")}
                  </label>
                  <input
                    id="addr-postcode"
                    type="text"
                    required
                    pattern="\d{4}"
                    value={postcode}
                    onChange={(e) => setPostcode(e.target.value)}
                    className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="addr-division" className="block text-xs font-medium text-ink">
                    {locale === "bn" ? "বিভাগ" : "Division"}
                  </label>
                  <select
                    id="addr-division"
                    value={division}
                    onChange={(e) => {
                      const nextDiv = e.target.value;
                      setDivision(nextDiv);
                      const nextDist = getDistrictsByDivision(nextDiv)[0]?.name_en ?? "";
                      setDistrict(nextDist);
                      const nextUpa = getUpazilasByDistrict(nextDiv, nextDist)[0] ?? "";
                      setUpazila(nextUpa);
                    }}
                    className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm"
                  >
                    {divisions.map((div) => (
                      <option key={div.name_en} value={div.name_en}>
                        {locale === "bn" ? div.name_bn : div.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="addr-district" className="block text-xs font-medium text-ink">
                    {locale === "bn" ? "জেলা" : "District"}
                  </label>
                  <select
                    id="addr-district"
                    value={district}
                    onChange={(e) => {
                      const nextDist = e.target.value;
                      setDistrict(nextDist);
                      const nextUpa = getUpazilasByDistrict(division, nextDist)[0] ?? "";
                      setUpazila(nextUpa);
                    }}
                    className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm"
                  >
                    {districts.map((dist) => (
                      <option key={dist.name_en} value={dist.name_en}>
                        {locale === "bn" ? dist.name_bn : dist.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="addr-upazila" className="block text-xs font-medium text-ink">
                    {locale === "bn" ? "উপজেলা / থানা" : "Upazila / Thana"}
                  </label>
                  <select
                    id="addr-upazila"
                    value={upazila}
                    onChange={(e) => setUpazila(e.target.value)}
                    className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm"
                  >
                    {upazilas.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="addr-line1" className="block text-xs font-medium text-ink">
                    {t("line1")}
                  </label>
                  <input
                    id="addr-line1"
                    type="text"
                    required
                    placeholder="House 18, Road 9/A, Dhanmondi"
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="haat-press min-h-[44px] rounded-md bg-primary px-6 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-50"
                  >
                    {t("addAddress")}
                  </button>
                </div>
              </form>
            </section>

            <section className="haat-card-elevated rounded-2xl p-6 lg:col-span-12">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 font-display text-xl font-medium text-ink">
                  <Package className="h-5 w-5 text-primary" aria-hidden="true" />
                  {locale === "bn" ? "আমার অর্ডার" : "My Orders"}
                </h2>
                <span className="text-xs text-ink-muted">
                  {locale === "bn" ? "সর্বশেষ ২০টি অর্ডার" : "Latest 20 orders"}
                </span>
              </div>

              {(ordersLoading || !ordersLoaded) && (
                <p className="mt-4 text-xs text-ink-muted" role="status">
                  {locale === "bn" ? "অর্ডার লোড হচ্ছে…" : "Loading your orders…"}
                </p>
              )}

              {ordersLoaded && ordersList.length === 0 && (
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
                    {locale === "bn" ? "এখনো কোনো অর্ডার নেই" : "No orders yet"}
                  </p>
                  <p className="mt-1">
                    {locale === "bn"
                      ? "আপনার প্রথম অর্ডার দিলে সেটি এখানে দেখা যাবে।"
                      : "Once you place your first order, it will appear here."}
                  </p>
                  <Link
                    href="/shop"
                    className="haat-press mt-4 inline-flex min-h-[44px] items-center justify-center rounded-md bg-primary px-5 text-xs font-medium text-primary-fg hover:bg-primary-hover"
                  >
                    {locale === "bn" ? "দোকানে যান" : "Browse the shop"}
                  </Link>
                </div>
              )}

              {ordersList.length > 0 && (
                <ul className="haat-stagger mt-4 space-y-3">
                  {ordersList.map((order) => {
                    const statusMeta = orderStatusMeta(order.status, locale);
                    return (
                      <li
                        key={order.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg p-4 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-sm font-medium text-ink">
                            #{order.number}
                          </p>
                          <p className="mt-1 text-ink-muted">
                            {new Date(order.createdAt).toLocaleDateString(
                              locale === "bn" ? "bn-BD" : "en-GB"
                            )}
                            {" · "}
                            {formatPaisaToBdt(order.totalPaisa, locale)}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusMeta.badge}`}
                          >
                            {statusMeta.label}
                          </span>
                          <Link
                            href={`/track?order=${encodeURIComponent(order.number)}`}
                            className="haat-press inline-flex min-h-[44px] items-center rounded-md border border-border px-3.5 text-xs font-medium text-ink hover:border-primary hover:bg-surface-warm"
                          >
                            {locale === "bn" ? "ট্র্যাক করুন" : "Track order"}
                          </Link>
                          {order.status === "delivered" && (
                            <Link
                              href={`/contact?topic=return&order=${encodeURIComponent(order.number)}`}
                              className="haat-press inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-success/40 bg-success/10 px-3.5 text-xs font-medium text-success hover:border-success"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              {locale === "bn" ? "রিটার্নের অনুরোধ" : "Request Return"}
                            </Link>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
