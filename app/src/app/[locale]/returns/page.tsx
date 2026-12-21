import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/routing";
import { PolicyShell, PolicySection } from "@/components/PolicyShell";

type Locale = "en" | "bn";

const COPY: Record<
  Locale,
  {
    eyebrow: string;
    title: string;
    intro: string;
    sections: Array<{ title: string; body: string[] }>;
    trackLink: string;
    contactLink: string;
  }
> = {
  en: {
    eyebrow: "Buyer Protection",
    title: "7-Day Return & Refund Policy",
    intro:
      "If something arrives damaged or not as described, you have 7 days from delivery to request a return or refund.",
    sections: [
      {
        title: "What is covered",
        body: [
          "Items damaged in transit or defective on arrival.",
          "Wrong item, variant, size, or colour compared with your order.",
          "Missing items from a multi-item parcel.",
          "Items that are materially different from the product description.",
        ],
      },
      {
        title: "What is not covered",
        body: [
          "Used, washed, altered, or worn items, or items missing original tags and packaging.",
          "Change-of-mind returns for hygiene-sensitive or custom-made items unless they arrived defective.",
          "Requests made more than 7 days after delivery.",
        ],
      },
      {
        title: "How to request a return",
        body: [
          "Open your order on the tracking page or contact support with your order number.",
          "Share clear photos of the item and packaging, and tell us what went wrong.",
          "Once approved, we will arrange pickup or drop-off with the seller and confirm the next step.",
        ],
      },
      {
        title: "Refunds",
        body: [
          "Approved refunds are sent through the original payment method, or via bKash/Nagad for Open-Box COD orders.",
          "Refunds are processed within 5–7 business days after the returned item is received and checked.",
          "Delivery charges are refunded when the fault is ours or the seller's.",
        ],
      },
      {
        title: "Open-Box COD inspection",
        body: [
          "For Cash on Delivery orders, inspect the item at your doorstep before paying.",
          "If it is damaged or wrong, refuse the parcel at no cost — no return request is needed.",
        ],
      },
    ],
    trackLink: "Track your order",
    contactLink: "Contact support",
  },
  bn: {
    eyebrow: "ক্রেতা সুরক্ষা",
    title: "৭ দিনের রিটার্ন ও রিফান্ড নীতি",
    intro:
      "পণ্য নষ্ট অবস্থায় পৌঁছালে বা বর্ণনার সঙ্গে না মিললে ডেলিভারির ৭ দিনের মধ্যে রিটার্ন বা রিফান্ডের আবেদন করতে পারবেন।",
    sections: [
      {
        title: "কী কী আওতাভুক্ত",
        body: [
          "পরিবহনের সময় ক্ষতিগ্রস্ত বা পৌঁছানোর সময় ত্রুটিপূর্ণ পণ্য।",
          "অর্ডারের তুলনায় ভুল পণ্য, ভ্যারিয়েন্ট, সাইজ বা রং।",
          "একাধিক পণ্যের পার্সেল থেকে কোনো পণ্য বাদ পড়া।",
          "পণ্যের বিবরণের সঙ্গে মূলত অমিল এমন পণ্য।",
        ],
      },
      {
        title: "কী আওতাভুক্ত নয়",
        body: [
          "ব্যবহৃত, ধোয়া, পরিবর্তিত বা পরা পণ্য, কিংবা মূল ট্যাগ ও প্যাকেজিং ছাড়া পণ্য।",
          "স্বাস্থ্যসংবেদনশীল বা কাস্টম-তৈরি পণ্যে মন বদলের রিটার্ন, যদি না পণ্য ত্রুটিপূর্ণ অবস্থায় আসে।",
          "ডেলিভারির ৭ দিনের বেশি পরে করা আবেদন।",
        ],
      },
      {
        title: "রিটার্নের আবেদন কীভাবে করবেন",
        body: [
          "ট্র্যাকিং পেজে আপনার অর্ডার খুলুন অথবা অর্ডার নম্বরসহ সাপোর্টে যোগাযোগ করুন।",
          "পণ্য ও প্যাকেজিংয়ের স্পষ্ট ছবি পাঠান এবং কী সমস্যা হয়েছে জানান।",
          "অনুমোদনের পর বিক্রেতার সঙ্গে পিকআপ বা ড্রপ-অফের ব্যবস্থা করে পরবর্তী ধাপ জানিয়ে দেওয়া হবে।",
        ],
      },
      {
        title: "রিফান্ড",
        body: [
          "অনুমোদিত রিফান্ড মূল পেমেন্ট পদ্ধতিতে, অথবা ওপেন-বক্স COD অর্ডারের ক্ষেত্রে বিকাশ/নগদে পাঠানো হয়।",
          "ফেরত পণ্য পাওয়া ও যাচাই করার পর ৫–৭ কর্মদিবসের মধ্যে রিফান্ড প্রক্রিয়া সম্পন্ন হয়।",
          "আমাদের বা বিক্রেতার ভুল থাকলে ডেলিভারি চার্জও ফেরত দেওয়া হয়।",
        ],
      },
      {
        title: "ওপেন-বক্স COD যাচাই",
        body: [
          "ক্যাশ অন ডেলিভারি অর্ডারে পেমেন্টের আগে দরজায় পণ্যটি দেখে নিন।",
          "পণ্য নষ্ট বা ভুল হলে কোনো খরচ ছাড়াই পার্সেল ফিরিয়ে দিন — আলাদা রিটার্ন আবেদন লাগবে না।",
        ],
      },
    ],
    trackLink: "অর্ডার ট্র্যাক করুন",
    contactLink: "সাপোর্টে যোগাযোগ করুন",
  },
};

export default async function ReturnsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const safeLocale: Locale = locale === "bn" ? "bn" : "en";
  const copy = COPY[safeLocale];

  return (
    <PolicyShell
      locale={safeLocale}
      eyebrow={copy.eyebrow}
      title={copy.title}
      intro={copy.intro}
    >
      {copy.sections.map((section, index) => (
        <PolicySection key={section.title} title={section.title}>
          {section.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          {index === copy.sections.length - 1 && (
            <p className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs font-medium">
              <Link href="/track" className="text-primary hover:underline">
                {copy.trackLink}
              </Link>
              <Link href="/contact" className="text-primary hover:underline">
                {copy.contactLink}
              </Link>
            </p>
          )}
        </PolicySection>
      ))}
    </PolicyShell>
  );
}
