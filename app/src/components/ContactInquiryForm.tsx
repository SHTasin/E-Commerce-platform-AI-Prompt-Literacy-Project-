"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Info,
  Mail,
  MessageSquare,
  PackageSearch,
  RotateCcw,
  Send,
} from "lucide-react";
import { z } from "zod";
import { Link } from "@/i18n/routing";

export type InquiryTopic = "order_support" | "return_request" | "maker_question" | "general";

interface ContactInquiryFormProps {
  locale: "en" | "bn";
  initialTopic?: InquiryTopic;
  maker?: string;
  product?: string;
  order?: string;
}

type FieldErrors = Partial<Record<"name" | "email" | "topic" | "orderNumber" | "message", string>>;

const COPY = {
  en: {
    title: "Send us a message",
    intro:
      "Order support, returns, or a question for a maker — write to us here and we will follow up during support hours.",
    name: "Your name",
    email: "Email address",
    topic: "What is this about?",
    orderNumber: "Order number (optional)",
    orderNumberHint: "Format: HAAT-XXXXXX. Shown on your confirmation and My Orders page.",
    message: "Message",
    messageHint: "10–2000 characters. Include photos by replying to our follow-up email.",
    makerBadge: "Maker",
    productBadge: "Product",
    submit: "Prepare inquiry",
    requiredHint: "All fields except the order number are required.",
    topics: {
      order_support: "Order support",
      return_request: "Return request",
      maker_question: "Question for a maker",
      general: "General question",
    },
    errors: {
      name: "Please enter your name (2–120 characters).",
      email: "Please enter a valid email address.",
      topic: "Please choose a topic.",
      orderNumber: "Order number must be 64 characters or fewer.",
      message: "Please write a message between 10 and 2000 characters.",
    },
    demoTitle: "Inquiry prepared — not sent yet",
    demoBody:
      "This demo marketplace has no live email or ticket delivery. Sending to support@haat.demo requires SMTP or Resend API keys configured in production, so nothing has been emailed and no ticket was created.",
    demoNext: "What you can do right now:",
    summaryTitle: "Your inquiry summary",
    summaryHint: "Keep this summary — it contains exactly what you entered.",
    trackLink: "Track your order",
    returnsLink: "Read the return policy",
    edit: "Edit inquiry",
    badgeOrder: "Order",
  },
  bn: {
    title: "আমাদের বার্তা পাঠান",
    intro:
      "অর্ডার সহায়তা, রিটার্ন বা কারিগরের জন্য প্রশ্ন — এখানে লিখুন, সাপোর্ট সময়ে আমরা যোগাযোগ করব।",
    name: "আপনার নাম",
    email: "ইমেইল ঠিকানা",
    topic: "কী নিয়ে যোগাযোগ করছেন?",
    orderNumber: "অর্ডার নম্বর (ঐচ্ছিক)",
    orderNumberHint: "ফরম্যাট: HAAT-XXXXXX। নিশ্চিতকরণ ও আমার অর্ডার পেজে দেখা যায়।",
    message: "বার্তা",
    messageHint: "১০–২০০০ অক্ষর। ছবি থাকলে আমাদের ফলো-আপ ইমেইলে উত্তর দিন।",
    makerBadge: "কারিগর",
    productBadge: "পণ্য",
    submit: "জিজ্ঞাসা প্রস্তুত করুন",
    requiredHint: "অর্ডার নম্বর ছাড়া সব ঘর পূরণ করা আবশ্যক।",
    topics: {
      order_support: "অর্ডার সহায়তা",
      return_request: "রিটার্ন অনুরোধ",
      maker_question: "কারিগরকে প্রশ্ন",
      general: "সাধারণ প্রশ্ন",
    },
    errors: {
      name: "অনুগ্রহ করে আপনার নাম লিখুন (২–১২০ অক্ষর)।",
      email: "অনুগ্রহ করে সঠিক ইমেইল ঠিকানা লিখুন।",
      topic: "অনুগ্রহ করে একটি বিষয় বেছে নিন।",
      orderNumber: "অর্ডার নম্বর সর্বোচ্চ ৬৪ অক্ষরের হতে পারবে।",
      message: "অনুগ্রহ করে ১০ থেকে ২০০০ অক্ষরের বার্তা লিখুন।",
    },
    demoTitle: "জিজ্ঞাসা প্রস্তুত — এখনো পাঠানো হয়নি",
    demoBody:
      "এই ডেমো মার্কেটপ্লেসে সরাসরি ইমেইল বা টিকিট ডেলিভারি নেই। support@haat.demo-তে পাঠাতে প্রোডাকশনে SMTP বা Resend API কী সেট করতে হবে — তাই কোনো ইমেইল যায়নি এবং কোনো টিকিট তৈরি হয়নি।",
    demoNext: "এখন যা করতে পারেন:",
    summaryTitle: "আপনার জিজ্ঞাসার সারসংক্ষেপ",
    summaryHint: "এই সারসংক্ষেপটি রেখে দিন — আপনি যা লিখেছেন ঠিক তাই এতে আছে।",
    trackLink: "অর্ডার ট্র্যাক করুন",
    returnsLink: "রিটার্ন নীতি পড়ুন",
    edit: "জিজ্ঞাসা সম্পাদনা",
    badgeOrder: "অর্ডার",
  },
} as const;

const TOPIC_VALUES = ["order_support", "return_request", "maker_question", "general"] as const;

function needsOrderNumber(topic: InquiryTopic): boolean {
  return topic === "order_support" || topic === "return_request";
}

export function ContactInquiryForm({
  locale,
  initialTopic = "general",
  maker,
  product,
  order,
}: ContactInquiryFormProps) {
  const copy = COPY[locale];

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<InquiryTopic>(initialTopic);
  const [orderNumber, setOrderNumber] = useState(order ?? "");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitted, setSubmitted] = useState<{
    name: string;
    email: string;
    topic: InquiryTopic;
    orderNumber: string;
    message: string;
  } | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(2, copy.errors.name)
          .max(120, copy.errors.name),
        email: z.string().trim().email(copy.errors.email).max(254, copy.errors.email),
        topic: z.enum(TOPIC_VALUES, { message: copy.errors.topic }),
        orderNumber: z.string().trim().max(64, copy.errors.orderNumber),
        message: z
          .string()
          .trim()
          .min(10, copy.errors.message)
          .max(2000, copy.errors.message),
      }),
    [copy]
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = schema.safeParse({ name, email, topic, orderNumber, message });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        name: fieldErrors.name?.[0],
        email: fieldErrors.email?.[0],
        topic: fieldErrors.topic?.[0],
        orderNumber: fieldErrors.orderNumber?.[0],
        message: fieldErrors.message?.[0],
      });
      return;
    }

    setErrors({});
    // Demo mode: no network call — live email/ticket delivery needs SMTP/Resend keys.
    setSubmitted({
      name: parsed.data.name,
      email: parsed.data.email,
      topic: parsed.data.topic,
      orderNumber: parsed.data.orderNumber,
      message: parsed.data.message,
    });
  }

  if (submitted) {
    return (
      <section className="haat-glass rounded-2xl border p-6 sm:p-7">
        <div
          role="status"
          className="rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm text-ink"
        >
          <p className="inline-flex items-center gap-2 font-semibold text-warning">
            <Info className="h-4 w-4" aria-hidden="true" />
            {copy.demoTitle}
          </p>
          <p className="mt-2 leading-relaxed text-ink-muted">{copy.demoBody}</p>
          <p className="mt-3 text-xs font-semibold text-ink">{copy.demoNext}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link
              href={`/track?order=${encodeURIComponent(submitted.orderNumber || order || "")}`}
              className="haat-press inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-surface px-3.5 text-xs font-medium text-ink hover:border-primary"
            >
              <PackageSearch className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {copy.trackLink}
            </Link>
            <Link
              href="/returns"
              className="haat-press inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border bg-surface px-3.5 text-xs font-medium text-ink hover:border-primary"
            >
              <RotateCcw className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              {copy.returnsLink}
            </Link>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-border bg-surface p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            {copy.summaryTitle}
          </p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-medium text-ink">{copy.topic}:</dt>
              <dd className="text-ink-muted">{copy.topics[submitted.topic]}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-medium text-ink">{copy.name}:</dt>
              <dd className="text-ink-muted">{submitted.name}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-medium text-ink">{copy.email}:</dt>
              <dd className="break-all text-ink-muted">{submitted.email}</dd>
            </div>
            {submitted.orderNumber && (
              <div className="flex flex-wrap gap-x-2">
                <dt className="font-medium text-ink">{copy.badgeOrder}:</dt>
                <dd className="font-mono text-ink-muted">{submitted.orderNumber}</dd>
              </div>
            )}
            {maker && (
              <div className="flex flex-wrap gap-x-2">
                <dt className="font-medium text-ink">{copy.makerBadge}:</dt>
                <dd className="text-ink-muted">{maker}</dd>
              </div>
            )}
            {product && (
              <div className="flex flex-wrap gap-x-2">
                <dt className="font-medium text-ink">{copy.productBadge}:</dt>
                <dd className="break-all text-ink-muted">{product}</dd>
              </div>
            )}
          </dl>
          <p className="mt-3 whitespace-pre-wrap border-t border-border pt-3 text-sm leading-relaxed text-ink">
            {submitted.message}
          </p>
          <p className="mt-3 text-xs text-ink-muted">{copy.summaryHint}</p>
        </div>

        <button
          type="button"
          onClick={() => setSubmitted(null)}
          className="haat-press mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-border px-3.5 text-xs font-medium text-ink hover:bg-surface-warm"
        >
          <MessageSquare className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          {copy.edit}
        </button>
      </section>
    );
  }

  return (
    <section className="haat-glass rounded-2xl border p-6 sm:p-7">
      <h2 className="inline-flex items-center gap-2 font-display text-xl font-medium text-ink">
        <Mail className="h-5 w-5 text-primary" aria-hidden="true" />
        {copy.title}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{copy.intro}</p>

      {(maker || product) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {maker && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-3 py-1 text-xs font-medium text-ink">
              {copy.makerBadge}: <span className="text-primary">{maker}</span>
            </span>
          )}
          {product && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-ink-muted">
              {copy.productBadge}: <span className="break-all text-ink">{product}</span>
            </span>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="inquiry-name" className="block text-xs font-medium text-ink">
            {copy.name}
          </label>
          <input
            id="inquiry-name"
            type="text"
            required
            maxLength={120}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "inquiry-name-error" : undefined}
            className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
          />
          {errors.name && (
            <p id="inquiry-name-error" className="mt-1 text-xs text-danger">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="inquiry-email" className="block text-xs font-medium text-ink">
            {copy.email}
          </label>
          <input
            id="inquiry-email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "inquiry-email-error" : undefined}
            className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
          />
          {errors.email && (
            <p id="inquiry-email-error" className="mt-1 text-xs text-danger">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="inquiry-topic" className="block text-xs font-medium text-ink">
            {copy.topic}
          </label>
          <select
            id="inquiry-topic"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value as InquiryTopic)}
            className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 text-sm text-ink"
          >
            {TOPIC_VALUES.map((value) => (
              <option key={value} value={value}>
                {copy.topics[value]}
              </option>
            ))}
          </select>
          {errors.topic && <p className="mt-1 text-xs text-danger">{errors.topic}</p>}
        </div>

        {needsOrderNumber(topic) && (
          <div>
            <label htmlFor="inquiry-order" className="block text-xs font-medium text-ink">
              {copy.orderNumber}
            </label>
            <input
              id="inquiry-order"
              type="text"
              maxLength={64}
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              aria-invalid={Boolean(errors.orderNumber)}
              aria-describedby="inquiry-order-hint"
              className="haat-field mt-1 min-h-[44px] w-full rounded-md border border-border bg-bg px-3 font-mono text-sm text-ink"
            />
            <p id="inquiry-order-hint" className="mt-1 text-xs text-ink-muted">
              {copy.orderNumberHint}
            </p>
            {errors.orderNumber && (
              <p className="mt-1 text-xs text-danger">{errors.orderNumber}</p>
            )}
          </div>
        )}

        <div className="sm:col-span-2">
          <label htmlFor="inquiry-message" className="block text-xs font-medium text-ink">
            {copy.message}
          </label>
          <textarea
            id="inquiry-message"
            required
            rows={5}
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            aria-invalid={Boolean(errors.message)}
            aria-describedby="inquiry-message-hint"
            className="haat-field mt-1 w-full rounded-md border border-border bg-bg px-3 py-2 text-sm leading-relaxed text-ink"
          />
          <p id="inquiry-message-hint" className="mt-1 text-xs text-ink-muted">
            {copy.messageHint}
          </p>
          {errors.message && (
            <p className="mt-1 text-xs text-danger">{errors.message}</p>
          )}
        </div>

        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="haat-press inline-flex min-h-[44px] items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-fg hover:bg-primary-hover disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {copy.submit}
          </button>
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            {copy.requiredHint}
          </span>
        </div>
      </form>
    </section>
  );
}
