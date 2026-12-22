"use client";

import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  KeyRound,
  Plus,
  Receipt,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
  Webhook,
} from "lucide-react";
import { Link } from "@/i18n/routing";

type Locale = "en" | "bn";
type TabId = "keys" | "usage" | "webhooks" | "billing";
type KeyStatus = "active" | "grace" | "revoked";
type PlanId = "sandbox" | "starter" | "growth";

interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  status: KeyStatus;
  created: string;
}

interface WebhookLog {
  id: string;
  event: string;
  status: number;
  attempts: number;
  time: string;
}

interface PlanCopy {
  id: PlanId;
  name: string;
  price: string;
  period: string;
  tagline: string;
  quota: string;
  rate: string;
  features: string[];
  cta: string;
  current: string;
  popular?: string;
}

interface DashboardCopy {
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    docsCta: string;
    badges: string[];
  };
  tabsLabel: string;
  tabs: Record<TabId, string>;
  keys: {
    title: string;
    subtitle: string;
    planHint: string;
    create: string;
    rawNotice: string;
    hide: string;
    copy: string;
    copied: string;
    name: string;
    prefix: string;
    scopes: string;
    status: string;
    created: string;
    actions: string;
    statusLabels: Record<KeyStatus, string>;
    rotate: string;
    revoke: string;
    newKeyName: string;
    samples: Array<{
      name: string;
      prefix: string;
      scopes: string[];
      status: KeyStatus;
      created: string;
    }>;
  };
  usage: {
    title: string;
    subtitle: string;
    planBadge: string;
    quotaLabel: string;
    quotaValue: string;
    quotaHint: string;
    latency: string;
    latencyValue: string;
    success: string;
    successValue: string;
    clientErrors: string;
    clientErrorsValue: string;
    rateLimited: string;
    rateLimitedValue: string;
    dailyTitle: string;
    days: string[];
    endpointsTitle: string;
    endpoint: string;
    requests: string;
    share: string;
  };
  webhooks: {
    title: string;
    subtitle: string;
    endpointLabel: string;
    endpointUrl: string;
    endpointStatus: string;
    eventsLabel: string;
    eventsValue: string;
    secretLabel: string;
    reveal: string;
    hide: string;
    secretValue: string;
    sendTest: string;
    securityTitle: string;
    guards: string[];
    logsTitle: string;
    event: string;
    status: string;
    attempts: string;
    time: string;
    replay: string;
    delivered: string;
    failed: string;
    justNow: string;
    sampleLogs: WebhookLog[];
  };
  billing: {
    title: string;
    subtitle: string;
    currentPlanLabel: string;
    note: string;
    popular: string;
    invoicesTitle: string;
    invoice: string;
    date: string;
    amount: string;
    status: string;
    paid: string;
    plans: PlanCopy[];
    invoices: Array<{
      id: string;
      date: string;
      amount: string;
    }>;
  };
}

const COPY: Record<Locale, DashboardCopy> = {
  en: {
    hero: {
      eyebrow: "Developer Console",
      title: "Developer Dashboard",
      subtitle:
        "Manage API keys, track metering and quotas, configure signed webhooks, and review your BDT billing plan from one workspace.",
      docsCta: "API reference",
      badges: [
        "Integer-paisa pricing",
        "RFC 9457 errors",
        "Postgres metering",
      ],
    },
    tabsLabel: "Developer dashboard sections",
    tabs: {
      keys: "API Keys",
      usage: "Usage & Metering",
      webhooks: "Webhooks",
      billing: "Billing Plans",
    },
    keys: {
      title: "API Keys",
      subtitle:
        "Create scoped keys for catalog, checkout, logistics, AI, and webhook access. Raw keys are revealed once and stored only as SHA-256 hashes.",
      planHint: "Sandbox plan includes 2 test keys (hk_test_*).",
      create: "Create test key",
      rawNotice:
        "Copy this key now. It is shown once and cannot be retrieved again.",
      hide: "Hide",
      copy: "Copy key",
      copied: "Copied",
      name: "Name",
      prefix: "Key prefix",
      scopes: "Scopes",
      status: "Status",
      created: "Created",
      actions: "Actions",
      statusLabels: {
        active: "Active",
        grace: "Rotation grace · 24h",
        revoked: "Revoked",
      },
      rotate: "Rotate",
      revoke: "Revoke",
      newKeyName: "New sandbox key",
      samples: [
        {
          name: "Storefront catalog",
          prefix: "hk_test_8a2f",
          scopes: ["catalog:read", "bd:geo"],
          status: "active",
          created: "2026-12-01",
        },
        {
          name: "Agent checkout bot",
          prefix: "hk_test_3c9d",
          scopes: ["catalog:read", "checkout:write"],
          status: "active",
          created: "2026-12-10",
        },
        {
          name: "Legacy prototype",
          prefix: "hk_test_71be",
          scopes: ["catalog:read"],
          status: "revoked",
          created: "2026-11-18",
        },
      ],
    },
    usage: {
      title: "Usage & Metering",
      subtitle:
        "Every request is counted against your monthly quota with standard RateLimit-* headers and X-API-Version.",
      planBadge: "Starter plan",
      quotaLabel: "Monthly request quota",
      quotaValue: "14,320 / 50,000 requests",
      quotaHint: "28.6% used · resets on 1 Jan 2027",
      latency: "p95 latency",
      latencyValue: "142 ms",
      success: "2xx success",
      successValue: "98.4%",
      clientErrors: "4xx client errors",
      clientErrorsValue: "1.3%",
      rateLimited: "429 rate limited",
      rateLimitedValue: "0.3%",
      dailyTitle: "Daily requests · last 7 days",
      days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      endpointsTitle: "Consumption by endpoint",
      endpoint: "Endpoint",
      requests: "Requests",
      share: "Share",
    },
    webhooks: {
      title: "Webhooks",
      subtitle:
        "Receive HMAC-SHA256 signed events on HTTPS endpoints with automatic retries and replayable delivery logs.",
      endpointLabel: "Endpoint URL",
      endpointUrl: "https://shop.example.com/hooks/haat",
      endpointStatus: "Active",
      eventsLabel: "Subscribed events",
      eventsValue: "order.paid · checkout.session.created",
      secretLabel: "Signing secret",
      reveal: "Reveal secret",
      hide: "Hide secret",
      secretValue: "whsec_haat_7f2c9d41e8b6",
      sendTest: "Send test event",
      securityTitle: "Delivery guardrails",
      guards: [
        "HTTPS only — private IPs and localhost blocked",
        "X-Haat-Signature: t=<unix>,v1=<hmac_sha256>",
        "3 retries with exponential backoff",
      ],
      logsTitle: "Recent deliveries",
      event: "Event",
      status: "Status",
      attempts: "Attempts",
      time: "Time",
      replay: "Replay",
      delivered: "200 OK",
      failed: "500 Error",
      justNow: "just now",
      sampleLogs: [
        {
          id: "evt_9f2a",
          event: "order.paid",
          status: 200,
          attempts: 1,
          time: "2 min ago",
        },
        {
          id: "evt_8c1d",
          event: "checkout.session.created",
          status: 200,
          attempts: 1,
          time: "14 min ago",
        },
        {
          id: "evt_7b0e",
          event: "order.paid",
          status: 500,
          attempts: 2,
          time: "1 hr ago",
        },
      ],
    },
    billing: {
      title: "Billing Plans",
      subtitle:
        "Switch between BDT plans as your traffic grows. All quotas and rate limits are enforced inside Postgres.",
      currentPlanLabel: "Current plan",
      note: "Sandbox billing only in this academic demo. No real payment is processed.",
      popular: "Most popular",
      invoicesTitle: "Invoices",
      invoice: "Invoice",
      date: "Date",
      amount: "Amount",
      status: "Status",
      paid: "Paid",
      plans: [
        {
          id: "sandbox",
          name: "Sandbox",
          price: "৳0",
          period: "/mo",
          tagline: "For prototypes and AI agents",
          quota: "1,000 requests / month",
          rate: "10 requests / min",
          features: [
            "2 test keys (hk_test_*)",
            "Catalog read + llms.txt + UCP manifest",
            "BD geo and shipping quote",
            "Coupon and Dor-Dam sandbox",
          ],
          cta: "Choose Sandbox",
          current: "Current plan",
        },
        {
          id: "starter",
          name: "Starter",
          price: "৳1,499",
          period: "/mo",
          tagline: "For BD agencies and storefronts",
          quota: "50,000 requests / month",
          rate: "60 requests / min",
          features: [
            "3 keys (live + test)",
            "Everything in Sandbox",
            "Agent checkout sessions",
            "Webhooks and email support",
          ],
          cta: "Choose Starter",
          current: "Current plan",
        },
        {
          id: "growth",
          name: "Growth",
          price: "৳4,999",
          period: "/mo",
          tagline: "For commerce and AI products",
          quota: "250,000 requests / month",
          rate: "180 requests / min",
          features: [
            "10 keys + 10 webhook endpoints",
            "Everything in Starter",
            "Agentic Checkout API at scale",
            "Overage at ৳15 per 1,000 requests",
          ],
          cta: "Choose Growth",
          current: "Current plan",
          popular: "Most popular",
        },
      ],
      invoices: [
        { id: "INV-2026-012", date: "2026-12-01", amount: "৳1,499" },
        { id: "INV-2026-011", date: "2026-11-01", amount: "৳1,499" },
        { id: "INV-2026-010", date: "2026-10-01", amount: "৳0" },
      ],
    },
  },
  bn: {
    hero: {
      eyebrow: "ডেভেলপার কনসোল",
      title: "ডেভেলপার ড্যাশবোর্ড",
      subtitle:
        "একই ওয়ার্কস্পেস থেকে এপিআই কী ব্যবস্থাপনা, মিটারিং ও কোটা পর্যবেক্ষণ, সাইনড ওয়েবহুক কনফিগার এবং বিডিটি বিলিং প্ল্যান দেখুন।",
      docsCta: "এপিআই রেফারেন্স",
      badges: [
        "ইন্টিজার পয়সার দাম",
        "RFC 9457 ত্রুটি",
        "পোস্টগ্রেস মিটারিং",
      ],
    },
    tabsLabel: "ডেভেলপার ড্যাশবোর্ডের বিভাগ",
    tabs: {
      keys: "এপিআই কী",
      usage: "ব্যবহার ও মিটারিং",
      webhooks: "ওয়েবহুক",
      billing: "বিলিং প্ল্যান",
    },
    keys: {
      title: "এপিআই কী",
      subtitle:
        "ক্যাটালগ, চেকআউট, লজিস্টিকস, এআই ও ওয়েবহুক অ্যাক্সেসের জন্য স্কোপযুক্ত কী তৈরি করুন। র-কী একবারই দেখানো হয় এবং শুধু SHA-256 হ্যাশ হিসেবে সংরক্ষিত হয়।",
      planHint: "স্যান্ডবক্স প্ল্যানে ২টি টেস্ট কী (hk_test_*) অন্তর্ভুক্ত।",
      create: "টেস্ট কী তৈরি করুন",
      rawNotice:
        "এখনই এই কী কপি করুন। এটি একবারই দেখানো হয় এবং পরে আর দেখা যাবে না।",
      hide: "লুকান",
      copy: "কী কপি করুন",
      copied: "কপি হয়েছে",
      name: "নাম",
      prefix: "কী প্রিফিক্স",
      scopes: "স্কোপ",
      status: "অবস্থা",
      created: "তৈরি",
      actions: "কার্যক্রম",
      statusLabels: {
        active: "সক্রিয়",
        grace: "রোটেশন গ্রেস · ২৪ ঘণ্টা",
        revoked: "বাতিল",
      },
      rotate: "রোটেট",
      revoke: "বাতিল করুন",
      newKeyName: "নতুন স্যান্ডবক্স কী",
      samples: [
        {
          name: "স্টোরফ্রন্ট ক্যাটালগ",
          prefix: "hk_test_8a2f",
          scopes: ["catalog:read", "bd:geo"],
          status: "active",
          created: "2026-12-01",
        },
        {
          name: "এজেন্ট চেকআউট বট",
          prefix: "hk_test_3c9d",
          scopes: ["catalog:read", "checkout:write"],
          status: "active",
          created: "2026-12-10",
        },
        {
          name: "পুরনো প্রোটোটাইপ",
          prefix: "hk_test_71be",
          scopes: ["catalog:read"],
          status: "revoked",
          created: "2026-11-18",
        },
      ],
    },
    usage: {
      title: "ব্যবহার ও মিটারিং",
      subtitle:
        "প্রতিটি রিকোয়েস্ট আপনার মাসিক কোটায় গণনা হয়, সাথে স্ট্যান্ডার্ড RateLimit-* হেডার ও X-API-Version।",
      planBadge: "স্টার্টার প্ল্যান",
      quotaLabel: "মাসিক রিকোয়েস্ট কোটা",
      quotaValue: "১৪,৩২০ / ৫০,০০০ রিকোয়েস্ট",
      quotaHint: "২৮.৬% ব্যবহৃত · ১ জানুয়ারি ২০২৭-এ রিসেট",
      latency: "p95 লেটেন্সি",
      latencyValue: "১৪২ মি.সে.",
      success: "2xx সফল",
      successValue: "৯৮.৪%",
      clientErrors: "4xx ক্লায়েন্ট ত্রুটি",
      clientErrorsValue: "১.৩%",
      rateLimited: "429 রেট-লিমিটেড",
      rateLimitedValue: "০.৩%",
      dailyTitle: "দৈনিক রিকোয়েস্ট · শেষ ৭ দিন",
      days: ["সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি", "রবি"],
      endpointsTitle: "এন্ডপয়েন্ট অনুযায়ী ব্যবহার",
      endpoint: "এন্ডপয়েন্ট",
      requests: "রিকোয়েস্ট",
      share: "অংশ",
    },
    webhooks: {
      title: "ওয়েবহুক",
      subtitle:
        "HTTPS এন্ডপয়েন্টে HMAC-SHA256 সাইনড ইভেন্ট গ্রহণ করুন, স্বয়ংক্রিয় রিট্রাই ও রিপ্লে-যোগ্য ডেলিভারি লগসহ।",
      endpointLabel: "এন্ডপয়েন্ট URL",
      endpointUrl: "https://shop.example.com/hooks/haat",
      endpointStatus: "সক্রিয়",
      eventsLabel: "সাবস্ক্রাইবকৃত ইভেন্ট",
      eventsValue: "order.paid · checkout.session.created",
      secretLabel: "সাইনিং সিক্রেট",
      reveal: "সিক্রেট দেখুন",
      hide: "সিক্রেট লুকান",
      secretValue: "whsec_haat_7f2c9d41e8b6",
      sendTest: "টেস্ট ইভেন্ট পাঠান",
      securityTitle: "ডেলিভারি সুরক্ষা",
      guards: [
        "শুধু HTTPS — প্রাইভেট আইপি ও লোকালহোস্ট বন্ধ",
        "X-Haat-Signature: t=<unix>,v1=<hmac_sha256>",
        "এক্সপোনেনশিয়াল ব্যাকঅফসহ ৩ বার রিট্রাই",
      ],
      logsTitle: "সাম্প্রতিক ডেলিভারি",
      event: "ইভেন্ট",
      status: "অবস্থা",
      attempts: "প্রচেষ্টা",
      time: "সময়",
      replay: "রিপ্লে",
      delivered: "200 ঠিক আছে",
      failed: "500 ত্রুটি",
      justNow: "এখনই",
      sampleLogs: [
        {
          id: "evt_9f2a",
          event: "order.paid",
          status: 200,
          attempts: 1,
          time: "২ মিনিট আগে",
        },
        {
          id: "evt_8c1d",
          event: "checkout.session.created",
          status: 200,
          attempts: 1,
          time: "১৪ মিনিট আগে",
        },
        {
          id: "evt_7b0e",
          event: "order.paid",
          status: 500,
          attempts: 2,
          time: "১ ঘণ্টা আগে",
        },
      ],
    },
    billing: {
      title: "বিলিং প্ল্যান",
      subtitle:
        "ট্রাফিক বাড়লে বিডিটি প্ল্যানের মধ্যে পরিবর্তন করুন। সব কোটা ও রেট-লিমিট পোস্টগ্রেসেই প্রয়োগ হয়।",
      currentPlanLabel: "বর্তমান প্ল্যান",
      note: "এই একাডেমিক ডেমোতে শুধু স্যান্ডবক্স বিলিং। কোনো প্রকৃত পেমেন্ট প্রক্রিয়া হয় না।",
      popular: "সবচেয়ে জনপ্রিয়",
      invoicesTitle: "ইনভয়েস",
      invoice: "ইনভয়েস",
      date: "তারিখ",
      amount: "পরিমাণ",
      status: "অবস্থা",
      paid: "পরিশোধিত",
      plans: [
        {
          id: "sandbox",
          name: "Sandbox",
          price: "৳0",
          period: "/মাস",
          tagline: "প্রোটোটাইপ ও এআই এজেন্টের জন্য",
          quota: "১,০০০ রিকোয়েস্ট / মাস",
          rate: "১০ রিকোয়েস্ট / মিনিট",
          features: [
            "২টি টেস্ট কী (hk_test_*)",
            "ক্যাটালগ রিড + llms.txt + UCP ম্যানিফেস্ট",
            "বিডি জিও ও শিপিং কোট",
            "কুপন ও দর-দাম স্যান্ডবক্স",
          ],
          cta: "স্যান্ডবক্স বেছে নিন",
          current: "বর্তমান প্ল্যান",
        },
        {
          id: "starter",
          name: "Starter",
          price: "৳1,499",
          period: "/মাস",
          tagline: "বিডি এজেন্সি ও স্টোরফ্রন্টের জন্য",
          quota: "৫০,০০০ রিকোয়েস্ট / মাস",
          rate: "৬০ রিকোয়েস্ট / মিনিট",
          features: [
            "৩টি কী (লাইভ + টেস্ট)",
            "স্যান্ডবক্সের সবকিছু",
            "এজেন্ট চেকআউট সেশন",
            "ওয়েবহুক ও ইমেইল সাপোর্ট",
          ],
          cta: "স্টার্টার বেছে নিন",
          current: "বর্তমান প্ল্যান",
        },
        {
          id: "growth",
          name: "Growth",
          price: "৳4,999",
          period: "/মাস",
          tagline: "কমার্স ও এআই প্রোডাক্টের জন্য",
          quota: "২,৫০,০০০ রিকোয়েস্ট / মাস",
          rate: "১৮০ রিকোয়েস্ট / মিনিট",
          features: [
            "১০টি কী + ১০টি ওয়েবহুক এন্ডপয়েন্ট",
            "স্টার্টারের সবকিছু",
            "বড় স্কেলে এজেন্টিক চেকআউট এপিআই",
            "প্রতি ১,০০০ রিকোয়েস্টে ৳15 ওভারেজ",
          ],
          cta: "গ্রোথ বেছে নিন",
          current: "বর্তমান প্ল্যান",
          popular: "সবচেয়ে জনপ্রিয়",
        },
      ],
      invoices: [
        { id: "INV-2026-012", date: "2026-12-01", amount: "৳1,499" },
        { id: "INV-2026-011", date: "2026-11-01", amount: "৳1,499" },
        { id: "INV-2026-010", date: "2026-10-01", amount: "৳0" },
      ],
    },
  },
};

const TAB_ORDER: readonly TabId[] = ["keys", "usage", "webhooks", "billing"];

const TAB_ICONS: Record<TabId, typeof KeyRound> = {
  keys: KeyRound,
  usage: BarChart3,
  webhooks: Webhook,
  billing: CreditCard,
};

const DAILY_REQUESTS = [1820, 2140, 1960, 2480, 2090, 1760, 2070] as const;
const DAILY_MAX = 2480;

const ENDPOINT_USAGE = [
  { path: "GET /api/v1/products", requests: "6,420", share: 45 },
  { path: "GET /api/v1/search", requests: "4,180", share: 29 },
  { path: "GET /api/v1/bd/geo", requests: "1,540", share: 11 },
  { path: "POST /api/agent/v1/checkout-sessions", requests: "1,260", share: 9 },
  { path: "GET /api/v1/bd/shipping-quote", requests: "920", share: 6 },
] as const;

function generateSandboxKey(): { raw: string; prefix: string } {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  const body = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  const raw = `hk_test_${body}`;
  return { raw, prefix: raw.slice(0, 12) };
}

function statusBadgeClass(status: KeyStatus): string {
  if (status === "active") {
    return "border-success/30 bg-success/10 text-success";
  }
  if (status === "grace") {
    return "border-warning/30 bg-warning/10 text-warning";
  }
  return "border-border bg-surface-warm text-ink-muted";
}

export function DeveloperDashboardClient({ locale }: { locale: Locale }) {
  const t = COPY[locale];

  const [activeTab, setActiveTab] = useState<TabId>("keys");
  const [keys, setKeys] = useState<ApiKeyRow[]>(() =>
    t.keys.samples.map((sample, index) => ({
      id: `sample-key-${index + 1}`,
      ...sample,
    }))
  );
  const [revealedRawKey, setRevealedRawKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [secretVisible, setSecretVisible] = useState(false);
  const [webhookLogs, setWebhookLogs] = useState<WebhookLog[]>(() =>
    t.webhooks.sampleLogs.map((log) => ({ ...log }))
  );
  const [currentPlan, setCurrentPlan] = useState<PlanId>("starter");

  async function handleCopy(id: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
    } catch {
      setCopiedId(null);
    }
  }

  function handleCreateKey() {
    const { raw, prefix } = generateSandboxKey();
    const id = `key-${Date.now()}`;
    setKeys((previous) => [
      {
        id,
        name: t.keys.newKeyName,
        prefix,
        scopes: ["catalog:read"],
        status: "active",
        created: new Date().toISOString().slice(0, 10),
      },
      ...previous,
    ]);
    setRevealedRawKey(raw);
    setCopiedId(null);
  }

  function handleRotateKey(keyId: string) {
    const { raw, prefix } = generateSandboxKey();
    const newId = `key-${Date.now()}-rotated`;
    setKeys((previous) => {
      const target = previous.find((key) => key.id === keyId);
      return [
        {
          id: newId,
          name: target?.name ?? t.keys.newKeyName,
          prefix,
          scopes: target?.scopes ?? ["catalog:read"],
          status: "active",
          created: new Date().toISOString().slice(0, 10),
        },
        ...previous.map((key) =>
          key.id === keyId ? { ...key, status: "grace" as KeyStatus } : key
        ),
      ];
    });
    setRevealedRawKey(raw);
    setCopiedId(null);
  }

  function handleRevokeKey(keyId: string) {
    setKeys((previous) =>
      previous.map((key) =>
        key.id === keyId ? { ...key, status: "revoked" as KeyStatus } : key
      )
    );
  }

  function handleSendTestEvent() {
    const suffix = Math.random().toString(16).slice(2, 6).padEnd(4, "0");
    setWebhookLogs((previous) => [
      {
        id: `evt_${suffix}`,
        event: "order.paid",
        status: 200,
        attempts: 1,
        time: t.webhooks.justNow,
      },
      ...previous,
    ]);
  }

  function handleReplayLog(logId: string) {
    setWebhookLogs((previous) =>
      previous.map((log) =>
        log.id === logId
          ? {
              ...log,
              status: 200,
              attempts: log.attempts + 1,
              time: t.webhooks.justNow,
            }
          : log
      )
    );
  }

  const currentPlanName =
    t.billing.plans.find((plan) => plan.id === currentPlan)?.name ?? "";

  return (
    <main className="pb-16">
      <section className="border-b border-border bg-surface-warm">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
                <Terminal className="h-4 w-4" aria-hidden="true" />
                {t.hero.eyebrow}
              </p>
              <h1 className="mt-3 font-display text-3xl font-medium leading-tight text-ink sm:text-4xl">
                {t.hero.title}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
                {t.hero.subtitle}
              </p>
            </div>
            <Link
              href="/developers"
              className="haat-press inline-flex min-h-[44px] w-fit items-center justify-center gap-1.5 rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink hover:border-primary hover:bg-surface"
            >
              {t.hero.docsCta}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap gap-2 text-xs text-ink-muted">
            {t.hero.badges.map((badge) => (
              <span
                key={badge}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1"
              >
                <CheckCircle2
                  className="h-3.5 w-3.5 text-success"
                  aria-hidden="true"
                />
                {badge}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <div
          role="tablist"
          aria-label={t.tabsLabel}
          className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface-warm p-1"
        >
          {TAB_ORDER.map((tab) => {
            const Icon = TAB_ICONS[tab];
            const selected = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                id={`dashboard-tab-${tab}`}
                aria-selected={selected}
                aria-controls={`dashboard-panel-${tab}`}
                onClick={() => setActiveTab(tab)}
                className={`haat-press inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors ${
                  selected
                    ? "bg-surface text-ink haat-card-shadow"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t.tabs[tab]}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`dashboard-panel-${activeTab}`}
          aria-labelledby={`dashboard-tab-${activeTab}`}
          className="mt-6"
        >
          {activeTab === "keys" && (
            <section className="haat-card-shadow rounded-2xl border border-border bg-surface p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="max-w-2xl">
                  <h2 className="font-display text-2xl font-medium text-ink">
                    {t.keys.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    {t.keys.subtitle}
                  </p>
                  <p className="mt-2 text-xs text-ink-muted">
                    {t.keys.planHint}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCreateKey}
                  className="haat-press inline-flex min-h-[44px] w-fit shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t.keys.create}
                </button>
              </div>

              {revealedRawKey && (
                <div className="mt-5 flex flex-col gap-3 rounded-xl border border-success/30 bg-success/10 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-success">
                      {t.keys.rawNotice}
                    </p>
                    <code className="mt-2 block overflow-x-auto rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-ink">
                      {revealedRawKey}
                    </code>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy("revealed", revealedRawKey)}
                      className="haat-press inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-medium text-primary-fg hover:bg-primary-hover"
                    >
                      {copiedId === "revealed" ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copiedId === "revealed"
                        ? t.keys.copied
                        : t.keys.copy}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRevealedRawKey(null)}
                      className="haat-press inline-flex min-h-[40px] items-center rounded-md border border-border bg-surface px-3.5 text-xs font-medium text-ink hover:border-primary"
                    >
                      {t.keys.hide}
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-6 overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead className="bg-surface-warm text-xs uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-4 py-3 font-semibold">
                        {t.keys.name}
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        {t.keys.prefix}
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        {t.keys.scopes}
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        {t.keys.status}
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        {t.keys.created}
                      </th>
                      <th className="px-4 py-3 font-semibold">
                        {t.keys.actions}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {keys.map((key) => (
                      <tr key={key.id} className="bg-surface">
                        <td className="px-4 py-3 font-medium text-ink">
                          {key.name}
                        </td>
                        <td className="px-4 py-3">
                          <code className="rounded-md border border-border bg-surface-warm px-2 py-1 font-mono text-xs text-ink">
                            {key.prefix}…
                          </code>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {key.scopes.map((scope) => (
                              <span
                                key={scope}
                                className="rounded-full border border-border bg-bg px-2 py-0.5 font-mono text-[11px] text-ink-muted"
                              >
                                {scope}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusBadgeClass(
                              key.status
                            )}`}
                          >
                            {t.keys.statusLabels[key.status]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted">
                          {key.created}
                        </td>
                        <td className="px-4 py-3">
                          {key.status === "revoked" ? (
                            <span className="text-xs text-ink-muted">—</span>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {key.status === "active" && (
                                <button
                                  type="button"
                                  onClick={() => handleRotateKey(key.id)}
                                  className="haat-press inline-flex min-h-[36px] items-center gap-1 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:border-primary"
                                >
                                  <RefreshCw
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  {t.keys.rotate}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRevokeKey(key.id)}
                                className="haat-press inline-flex min-h-[36px] items-center gap-1 rounded-md border border-danger/30 bg-danger/10 px-2.5 text-xs font-medium text-danger"
                              >
                                {t.keys.revoke}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "usage" && (
            <div className="grid gap-6">
              <section className="haat-card-shadow rounded-2xl border border-border bg-surface p-5 sm:p-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="max-w-2xl">
                    <h2 className="font-display text-2xl font-medium text-ink">
                      {t.usage.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      {t.usage.subtitle}
                    </p>
                  </div>
                  <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.usage.planBadge}
                  </span>
                </div>

                <div className="mt-6 rounded-xl border border-border bg-bg p-4">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      {t.usage.quotaLabel}
                    </p>
                    <p className="tabular-price text-sm font-semibold text-ink">
                      {t.usage.quotaValue}
                    </p>
                  </div>
                  <div
                    className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-surface-warm"
                    role="progressbar"
                    aria-label={t.usage.quotaLabel}
                    aria-valuemin={0}
                    aria-valuemax={50000}
                    aria-valuenow={14320}
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: "28.6%" }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-ink-muted">
                    {t.usage.quotaHint}
                  </p>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: t.usage.latency, value: t.usage.latencyValue },
                    { label: t.usage.success, value: t.usage.successValue },
                    {
                      label: t.usage.clientErrors,
                      value: t.usage.clientErrorsValue,
                    },
                    {
                      label: t.usage.rateLimited,
                      value: t.usage.rateLimitedValue,
                    },
                  ].map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-xl border border-border bg-bg px-4 py-3"
                    >
                      <p className="text-xs text-ink-muted">{metric.label}</p>
                      <p className="tabular-price mt-1 font-display text-2xl font-semibold text-ink">
                        {metric.value}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <div className="grid gap-6 lg:grid-cols-5">
                <section className="haat-card-shadow rounded-2xl border border-border bg-surface p-5 sm:p-6 lg:col-span-2">
                  <h3 className="font-display text-lg font-medium text-ink">
                    {t.usage.dailyTitle}
                  </h3>
                  <div className="mt-5 flex h-44 items-end gap-2">
                    {DAILY_REQUESTS.map((value, index) => {
                      const heightPct = Math.round((value / DAILY_MAX) * 100);
                      const day = t.usage.days[index] ?? "";
                      return (
                        <div
                          key={day}
                          className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                        >
                          <div
                            className="flex h-32 w-full items-end"
                            title={`${day}: ${value}`}
                          >
                            <div
                              className={`w-full rounded-t-md ${
                                value === DAILY_MAX ? "bg-accent" : "bg-primary/80"
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span className="text-[11px] text-ink-muted">
                            {day}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="haat-card-shadow rounded-2xl border border-border bg-surface p-5 sm:p-6 lg:col-span-3">
                  <h3 className="font-display text-lg font-medium text-ink">
                    {t.usage.endpointsTitle}
                  </h3>
                  <div className="mt-4 overflow-x-auto rounded-xl border border-border">
                    <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                      <thead className="bg-surface-warm text-xs uppercase tracking-wider text-ink-muted">
                        <tr>
                          <th className="px-4 py-3 font-semibold">
                            {t.usage.endpoint}
                          </th>
                          <th className="px-4 py-3 font-semibold">
                            {t.usage.requests}
                          </th>
                          <th className="px-4 py-3 font-semibold">
                            {t.usage.share}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {ENDPOINT_USAGE.map((row) => (
                          <tr key={row.path}>
                            <td className="px-4 py-3">
                              <code className="font-mono text-xs text-ink">
                                {row.path}
                              </code>
                            </td>
                            <td className="tabular-price whitespace-nowrap px-4 py-3 text-sm text-ink">
                              {row.requests}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-warm">
                                  <div
                                    className="h-full rounded-full bg-primary"
                                    style={{ width: `${row.share}%` }}
                                  />
                                </div>
                                <span className="text-xs text-ink-muted">
                                  {row.share}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </div>
          )}

          {activeTab === "webhooks" && (
            <div className="grid gap-6">
              <section className="haat-card-shadow rounded-2xl border border-border bg-surface p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="max-w-2xl">
                    <h2 className="font-display text-2xl font-medium text-ink">
                      {t.webhooks.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      {t.webhooks.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendTestEvent}
                    className="haat-press inline-flex min-h-[44px] w-fit shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-fg hover:bg-primary-hover"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {t.webhooks.sendTest}
                  </button>
                </div>

                <div className="mt-6 grid gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-border bg-bg p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                        {t.webhooks.endpointLabel}
                      </p>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 text-[11px] font-medium text-success">
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-success"
                          aria-hidden="true"
                        />
                        {t.webhooks.endpointStatus}
                      </span>
                    </div>
                    <code className="mt-2 block overflow-x-auto rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-ink">
                      {t.webhooks.endpointUrl}
                    </code>
                    <div className="mt-3 space-y-1 text-xs text-ink-muted">
                      <p>
                        <span className="font-medium text-ink">
                          {t.webhooks.eventsLabel}:
                        </span>{" "}
                        <span className="font-mono">
                          {t.webhooks.eventsValue}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-bg p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      {t.webhooks.secretLabel}
                    </p>
                    <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                      <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-border bg-surface px-3 py-2 font-mono text-xs text-ink">
                        {secretVisible
                          ? t.webhooks.secretValue
                          : "whsec_haat_••••••••••••"}
                      </code>
                      <button
                        type="button"
                        onClick={() => setSecretVisible((visible) => !visible)}
                        className="haat-press inline-flex min-h-[40px] w-fit shrink-0 items-center rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink hover:border-primary"
                      >
                        {secretVisible
                          ? t.webhooks.hide
                          : t.webhooks.reveal}
                      </button>
                    </div>
                    <div className="mt-4">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                        <ShieldCheck
                          className="h-3.5 w-3.5 text-success"
                          aria-hidden="true"
                        />
                        {t.webhooks.securityTitle}
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs text-ink-muted">
                        {t.webhooks.guards.map((guard) => (
                          <li key={guard} className="flex items-start gap-1.5">
                            <CheckCircle2
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success"
                              aria-hidden="true"
                            />
                            <span>{guard}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </section>

              <section className="haat-card-shadow rounded-2xl border border-border bg-surface p-5 sm:p-6">
                <h3 className="font-display text-lg font-medium text-ink">
                  {t.webhooks.logsTitle}
                </h3>
                <div className="mt-4 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead className="bg-surface-warm text-xs uppercase tracking-wider text-ink-muted">
                      <tr>
                        <th className="px-4 py-3 font-semibold">
                          {t.webhooks.event}
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          {t.webhooks.status}
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          {t.webhooks.attempts}
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          {t.webhooks.time}
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          {t.keys.actions}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {webhookLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="px-4 py-3">
                            <p className="font-mono text-xs text-ink">
                              {log.event}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                              {log.id}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                                log.status === 200
                                  ? "border-success/30 bg-success/10 text-success"
                                  : "border-danger/30 bg-danger/10 text-danger"
                              }`}
                            >
                              {log.status === 200
                                ? t.webhooks.delivered
                                : t.webhooks.failed}
                            </span>
                          </td>
                          <td className="tabular-price px-4 py-3 text-xs text-ink-muted">
                            {log.attempts}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted">
                            <span className="inline-flex items-center gap-1">
                              <Clock
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              {log.time}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {log.status === 200 ? (
                              <span className="text-xs text-ink-muted">—</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleReplayLog(log.id)}
                                className="haat-press inline-flex min-h-[36px] items-center gap-1 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-ink hover:border-primary"
                              >
                                <RefreshCw
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                {t.webhooks.replay}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {activeTab === "billing" && (
            <div className="grid gap-6">
              <section className="haat-card-shadow rounded-2xl border border-border bg-surface p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="max-w-2xl">
                    <h2 className="font-display text-2xl font-medium text-ink">
                      {t.billing.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      {t.billing.subtitle}
                    </p>
                  </div>
                  <span className="inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
                    <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.billing.currentPlanLabel}: {currentPlanName}
                  </span>
                </div>

                <div className="mt-6 grid gap-5 lg:grid-cols-3">
                  {t.billing.plans.map((plan) => {
                    const isCurrent = plan.id === currentPlan;
                    return (
                      <article
                        key={plan.id}
                        className={`relative flex flex-col rounded-2xl border bg-surface p-5 ${
                          isCurrent
                            ? "border-primary ring-1 ring-primary/30"
                            : "border-border"
                        }`}
                      >
                        {plan.popular && (
                          <span className="absolute right-4 top-4 rounded-full bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-fg">
                            {plan.popular}
                          </span>
                        )}
                        <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                          {plan.name}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {plan.tagline}
                        </p>
                        <p className="tabular-price mt-5 font-display text-4xl font-semibold leading-none text-ink">
                          {plan.price}
                          <span className="ml-1 text-sm font-normal text-ink-muted">
                            {plan.period}
                          </span>
                        </p>
                        <div className="mt-4 grid gap-2 text-xs text-ink-muted">
                          <span className="rounded-lg border border-border bg-bg px-3 py-2 font-medium text-ink">
                            {plan.quota}
                          </span>
                          <span className="rounded-lg border border-border bg-bg px-3 py-2 font-medium text-ink">
                            {plan.rate}
                          </span>
                        </div>
                        <ul className="mt-5 flex-1 space-y-2 text-sm text-ink-muted">
                          {plan.features.map((feature) => (
                            <li
                              key={feature}
                              className="flex items-start gap-2"
                            >
                              <CheckCircle2
                                className="mt-0.5 h-4 w-4 shrink-0 text-success"
                                aria-hidden="true"
                              />
                              <span>{feature}</span>
                            </li>
                          ))}
                        </ul>
                        {isCurrent ? (
                          <span className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-md border border-primary/30 bg-primary/10 px-4 text-sm font-medium text-primary">
                            {plan.current}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCurrentPlan(plan.id)}
                            className={`haat-press mt-5 inline-flex min-h-[44px] items-center justify-center rounded-md px-4 text-sm font-medium ${
                              plan.popular
                                ? "bg-primary text-primary-fg hover:bg-primary-hover"
                                : "border border-border bg-surface text-ink hover:border-primary hover:bg-surface-warm"
                            }`}
                          >
                            {plan.cta}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>

                <p className="mt-5 text-xs leading-relaxed text-ink-muted">
                  {t.billing.note}
                </p>
              </section>

              <section className="haat-card-shadow rounded-2xl border border-border bg-surface p-5 sm:p-6">
                <h3 className="inline-flex items-center gap-1.5 font-display text-lg font-medium text-ink">
                  <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
                  {t.billing.invoicesTitle}
                </h3>
                <div className="mt-4 overflow-x-auto rounded-xl border border-border">
                  <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                    <thead className="bg-surface-warm text-xs uppercase tracking-wider text-ink-muted">
                      <tr>
                        <th className="px-4 py-3 font-semibold">
                          {t.billing.invoice}
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          {t.billing.date}
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          {t.billing.amount}
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          {t.billing.status}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {t.billing.invoices.map((invoice) => (
                        <tr key={invoice.id}>
                          <td className="px-4 py-3 font-mono text-xs text-ink">
                            {invoice.id}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted">
                            {invoice.date}
                          </td>
                          <td className="tabular-price px-4 py-3 text-sm font-medium text-ink">
                            {invoice.amount}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center rounded-full border border-success/30 bg-success/10 px-2.5 py-1 text-[11px] font-medium text-success">
                              {t.billing.paid}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
