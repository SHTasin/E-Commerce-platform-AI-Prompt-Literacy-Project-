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
    returnsLink: string;
    contactLink: string;
  }
> = {
  en: {
    eyebrow: "Marketplace Terms",
    title: "Terms & Conditions",
    intro:
      "The simple ground rules for buying and selling on Haat. By placing an order or listing a product, you agree to these terms.",
    sections: [
      {
        title: "Using Haat",
        body: [
          "Haat is a multi-vendor marketplace that connects buyers across Bangladesh with independent makers and sellers.",
          "Each seller is responsible for the accuracy of their product listings, stock counts, and the quality of the items they ship.",
        ],
      },
      {
        title: "Orders & pricing",
        body: [
          "All prices are shown in Bangladeshi Taka (BDT), with delivery charges calculated for your district before you confirm.",
          "An order is confirmed once it appears in your account or on the tracking page with an order number and tracking token.",
          "If an item turns out to be out of stock or a pricing error occurs, we may cancel and refund that order.",
        ],
      },
      {
        title: "Cash on Delivery & open-box inspection",
        body: [
          "With Open-Box COD, you may open the parcel at your doorstep and check the item before paying.",
          "If the item is damaged, wrong, or missing, refuse the delivery at no cost and contact support.",
        ],
      },
      {
        title: "Cancellations",
        body: [
          "You can cancel an order from the tracking page before it ships; reserved stock is released automatically.",
          "Sellers must pack and hand over confirmed orders promptly, and cannot cancel a confirmed order without a valid reason such as stock unavailability.",
        ],
      },
      {
        title: "Seller responsibilities",
        body: [
          "Describe every product honestly in both English and Bangla, including fabric, craft origin, and care notes.",
          "Keep stock counts up to date and honour the return policy for damaged or wrong items.",
        ],
      },
      {
        title: "Returns & changes",
        body: [
          "Returns and refunds are covered by our 7-Day Return & Refund Policy.",
          "We may update these terms as the marketplace evolves; the latest version always lives on this page.",
        ],
      },
    ],
    returnsLink: "Read the 7-Day Return & Refund Policy",
    contactLink: "Contact support",
  },
  bn: {
    eyebrow: "মার্কেটপ্লেস শর্তাবলি",
    title: "শর্তাবলি ও নিয়মাবলি",
    intro:
      "হাটে কেনাকাটা ও বিক্রির সহজ নিয়মগুলো। অর্ডার দিলে বা পণ্য তালিকাভুক্ত করলে আপনি এই শর্তাবলিতে সম্মত হচ্ছেন।",
    sections: [
      {
        title: "হাট ব্যবহার",
        body: [
          "হাট একটি মাল্টি-ভেন্ডর মার্কেটপ্লেস, যা সারা বাংলাদেশের ক্রেতাদের স্বাধীন কারিগর ও বিক্রেতার সঙ্গে যুক্ত করে।",
          "প্রতিটি বিক্রেতা নিজের পণ্যের বিবরণ, স্টকের সংখ্যা ও পাঠানো পণ্যের মানের জন্য দায়ী।",
        ],
      },
      {
        title: "অর্ডার ও মূল্য",
        body: [
          "সব মূল্য বাংলাদেশি টাকায় (BDT) দেখানো হয় এবং নিশ্চিত করার আগেই আপনার জেলার ডেলিভারি চার্জ হিসাব করে দেখানো হয়।",
          "অর্ডার নিশ্চিত হয় যখন তা আপনার অ্যাকাউন্টে বা ট্র্যাকিং পেজে অর্ডার নম্বর ও ট্র্যাকিং টোকেনসহ দেখা যায়।",
          "পণ্য স্টকে না থাকলে বা মূল্যে ভুল হলে আমরা সেই অর্ডার বাতিল ও রিফান্ড করতে পারি।",
        ],
      },
      {
        title: "ক্যাশ অন ডেলিভারি ও ওপেন-বক্স যাচাই",
        body: [
          "ওপেন-বক্স COD-এ পেমেন্টের আগে দরজায় পার্সেল খুলে পণ্যটি দেখে নিতে পারবেন।",
          "পণ্য নষ্ট, ভুল বা অসম্পূর্ণ হলে কোনো খরচ ছাড়াই ডেলিভারি ফিরিয়ে দিন এবং সাপোর্টে জানান।",
        ],
      },
      {
        title: "অর্ডার বাতিল",
        body: [
          "শিপমেন্ট শুরু হওয়ার আগে ট্র্যাকিং পেজ থেকে অর্ডার বাতিল করতে পারবেন; সংরক্ষিত স্টক স্বয়ংক্রিয়ভাবে ফিরে যায়।",
          "বিক্রেতাদের নিশ্চিত অর্ডার দ্রুত প্যাক করে হস্তান্তর করতে হবে এবং স্টক না থাকার মতো বৈধ কারণ ছাড়া নিশ্চিত অর্ডার বাতিল করতে পারবেন না।",
        ],
      },
      {
        title: "বিক্রেতার দায়িত্ব",
        body: [
          "ইংরেজি ও বাংলা দুই ভাষাতেই প্রতিটি পণ্যের সৎ বিবরণ দিন — কাপড়, কারুশিল্পের উৎস ও যত্নের নির্দেশনা সহ।",
          "স্টকের সংখ্যা হালনাগাদ রাখুন এবং নষ্ট বা ভুল পণ্যের রিটার্ন নীতিটি মানুন।",
        ],
      },
      {
        title: "রিটার্ন ও পরিবর্তন",
        body: [
          "রিটার্ন ও রিফান্ড আমাদের ৭ দিনের রিটার্ন ও রিফান্ড নীতি অনুযায়ী পরিচালিত হয়।",
          "মার্কেটপ্লেসের উন্নয়নের সঙ্গে আমরা এই শর্তাবলি হালনাগাদ করতে পারি; সর্বশেষ সংস্করণ সবসময় এই পেজেই থাকবে।",
        ],
      },
    ],
    returnsLink: "৭ দিনের রিটার্ন ও রিফান্ড নীতি পড়ুন",
    contactLink: "সাপোর্টে যোগাযোগ করুন",
  },
};

export default async function TermsPage({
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
              <Link href="/returns" className="text-primary hover:underline">
                {copy.returnsLink}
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
