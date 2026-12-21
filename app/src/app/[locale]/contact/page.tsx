import { setRequestLocale } from "next-intl/server";
import { Clock, Mail, PackageSearch, ShieldCheck } from "lucide-react";
import { Link } from "@/i18n/routing";
import { PolicyShell, PolicySection } from "@/components/PolicyShell";
import {
  ContactInquiryForm,
  type InquiryTopic,
} from "@/components/ContactInquiryForm";

type Locale = "en" | "bn";

const TOPIC_PARAMS: Record<string, InquiryTopic> = {
  order_support: "order_support",
  return: "return_request",
  return_request: "return_request",
  maker_question: "maker_question",
  general: "general",
};

function resolveInitialTopic(
  topicParam: string | undefined,
  makerParam: string | undefined,
  orderParam: string | undefined
): InquiryTopic {
  const explicit = topicParam ? TOPIC_PARAMS[topicParam] : undefined;
  if (explicit) return explicit;
  if (makerParam) return "maker_question";
  if (orderParam) return "order_support";
  return "general";
}

const COPY: Record<
  Locale,
  {
    eyebrow: string;
    title: string;
    intro: string;
    hoursTitle: string;
    hoursBody: string;
    emailTitle: string;
    emailDemoNote: string;
    quickLinksTitle: string;
    quickLinks: Array<{ href: string; label: string; hint: string }>;
    sections: Array<{ title: string; body: string[] }>;
  }
> = {
  en: {
    eyebrow: "We're Here to Help",
    title: "Support & Contact",
    intro:
      "Questions about an order, delivery, or a return? Our Dhaka support team is here every day from 9am to 9pm (Asia/Dhaka).",
    hoursTitle: "Support hours",
    hoursBody: "Every day · 9:00am – 9:00pm (Asia/Dhaka, +06:00)",
    emailTitle: "Email",
    emailDemoNote:
      "Demo placeholder address — not a monitored inbox. This project is a demonstration marketplace.",
    quickLinksTitle: "Quick links",
    quickLinks: [
      {
        href: "/track",
        label: "Track your order",
        hint: "Order status, shipments, and cancellation",
      },
      {
        href: "/returns",
        label: "Returns & refunds",
        hint: "7-day policy and Open-Box COD inspection",
      },
      {
        href: "/shipping",
        label: "Shipping & delivery",
        hint: "64 districts, BDT charges, free delivery threshold",
      },
      {
        href: "/privacy",
        label: "Privacy policy",
        hint: "How your account and order data are handled",
      },
      {
        href: "/terms",
        label: "Terms & conditions",
        hint: "Orders, cancellations, and seller responsibilities",
      },
    ],
    sections: [
      {
        title: "Before you write",
        body: [
          "Have your order number and tracking token ready — both are shown on your order confirmation and account page.",
          "For damaged or wrong items, include a photo and your order number so we can resolve it faster.",
        ],
      },
      {
        title: "Where to find quick answers",
        body: [
          "Order status, shipment tracking, and cancellation: Track Your Order.",
          "Delivery times and charges for your district: Shipping & Delivery Policy.",
          "Damaged or wrong items: 7-Day Return & Refund Policy.",
          "How we handle your data: Privacy Policy.",
        ],
      },
    ],
  },
  bn: {
    eyebrow: "আমরা পাশে আছি",
    title: "সহায়তা ও যোগাযোগ",
    intro:
      "অর্ডার, ডেলিভারি বা রিটার্ন নিয়ে প্রশ্ন আছে? আমাদের ঢাকা সাপোর্ট টিম প্রতিদিন সকাল ৯টা থেকে রাত ৯টা পর্যন্ত (এশিয়া/ঢাকা) পাশে আছে।",
    hoursTitle: "সাপোর্ট সময়",
    hoursBody: "প্রতিদিন · সকাল ৯:০০ – রাত ৯:০০ (এশিয়া/ঢাকা, +০৬:০০)",
    emailTitle: "ইমেইল",
    emailDemoNote:
      "ডেমো প্লেসহোল্ডার ঠিকানা — এটি নিয়মিত দেখা হয় না। এই প্রকল্পটি একটি ডেমো মার্কেটপ্লেস।",
    quickLinksTitle: "দ্রুত লিংক",
    quickLinks: [
      {
        href: "/track",
        label: "অর্ডার ট্র্যাক করুন",
        hint: "অর্ডারের অবস্থা, শিপমেন্ট ও বাতিল",
      },
      {
        href: "/returns",
        label: "রিটার্ন ও রিফান্ড",
        hint: "৭ দিনের নীতি ও ওপেন-বক্স COD যাচাই",
      },
      {
        href: "/shipping",
        label: "শিপিং ও ডেলিভারি",
        hint: "৬৪ জেলা, টাকায় চার্জ, ফ্রি ডেলিভারির সীমা",
      },
      {
        href: "/privacy",
        label: "প্রাইভেসি পলিসি",
        hint: "আপনার অ্যাকাউন্ট ও অর্ডারের তথ্য কীভাবে রাখা হয়",
      },
      {
        href: "/terms",
        label: "শর্তাবলি ও নিয়মাবলি",
        hint: "অর্ডার, বাতিল ও বিক্রেতার দায়িত্ব",
      },
    ],
    sections: [
      {
        title: "যোগাযোগের আগে",
        body: [
          "আপনার অর্ডার নম্বর ও ট্র্যাকিং টোকেন হাতে রাখুন — দুটোই অর্ডার নিশ্চিতকরণ ও অ্যাকাউন্ট পেজে দেখা যায়।",
          "পণ্য নষ্ট বা ভুল হলে ছবি ও অর্ডার নম্বর সঙ্গে দিন, যাতে দ্রুত সমাধান করা যায়।",
        ],
      },
      {
        title: "দ্রুত উত্তর কোথায় পাবেন",
        body: [
          "অর্ডারের অবস্থা, শিপমেন্ট ট্র্যাকিং ও বাতিল: অর্ডার ট্র্যাক করুন।",
          "আপনার জেলার ডেলিভারির সময় ও চার্জ: শিপিং ও ডেলিভারি নীতি।",
          "নষ্ট বা ভুল পণ্য: ৭ দিনের রিটার্ন ও রিফান্ড নীতি।",
          "আপনার তথ্য কীভাবে রাখা হয়: প্রাইভেসি পলিসি।",
        ],
      },
    ],
  },
};

export default async function ContactPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ maker?: string; product?: string; topic?: string; order?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const safeLocale: Locale = locale === "bn" ? "bn" : "en";
  const copy = COPY[safeLocale];
  const initialTopic = resolveInitialTopic(query.topic, query.maker, query.order);

  return (
    <PolicyShell
      locale={safeLocale}
      eyebrow={copy.eyebrow}
      title={copy.title}
      intro={copy.intro}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <section className="haat-glass rounded-2xl border p-6">
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Clock className="h-4 w-4" aria-hidden="true" />
            {copy.hoursTitle}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-ink">{copy.hoursBody}</p>
        </section>

        <section className="haat-glass rounded-2xl border p-6">
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Mail className="h-4 w-4" aria-hidden="true" />
            {copy.emailTitle}
          </p>
          <p className="mt-3 font-mono text-sm text-ink">support@haat.demo</p>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            {copy.emailDemoNote}
          </p>
        </section>
      </div>

      <section className="haat-glass rounded-2xl border p-6 sm:p-7">
        <h2 className="inline-flex items-center gap-2 font-display text-xl font-medium text-ink">
          <PackageSearch className="h-5 w-5 text-primary" aria-hidden="true" />
          {copy.quickLinksTitle}
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {copy.quickLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="haat-press rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary"
            >
              <span className="block text-sm font-medium text-ink">
                {link.label}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-ink-muted">
                {link.hint}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <ContactInquiryForm
        key={`${initialTopic}:${query.maker ?? ""}:${query.product ?? ""}:${query.order ?? ""}`}
        locale={safeLocale}
        initialTopic={initialTopic}
        maker={query.maker?.slice(0, 120)}
        product={query.product?.slice(0, 160)}
        order={query.order?.slice(0, 64)}
      />

      {copy.sections.map((section) => (
        <PolicySection key={section.title} title={section.title}>
          {section.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </PolicySection>
      ))}

      <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-ink-muted">
        <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
        {safeLocale === "bn"
          ? "হাট ডেমো মার্কেটপ্লেস · ঢাকা, বাংলাদেশ"
          : "Haat demonstration marketplace · Dhaka, Bangladesh"}
      </p>
    </PolicyShell>
  );
}
