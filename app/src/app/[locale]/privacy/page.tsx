import { setRequestLocale } from "next-intl/server";
import { PolicyShell, PolicySection } from "@/components/PolicyShell";

type Locale = "en" | "bn";

const COPY: Record<
  Locale,
  {
    eyebrow: string;
    title: string;
    intro: string;
    sections: Array<{ title: string; body: string[] }>;
  }
> = {
  en: {
    eyebrow: "Trust & Safety",
    title: "Privacy Policy",
    intro:
      "How Haat handles your account, delivery, and order information. This is a working demonstration marketplace, so we keep this summary plain and honest.",
    sections: [
      {
        title: "What we collect",
        body: [
          "Account details you provide: name, email address, phone number, and saved delivery addresses.",
          "Order details: items, delivery address, chosen payment method (Open-Box COD or online), and order status.",
          "Basic technical data needed to keep the store working, such as your theme preference and bag stored in your browser.",
        ],
      },
      {
        title: "How we use it",
        body: [
          "To confirm and deliver your orders, share only the details a seller needs to pack and ship, and show delivery estimates for your district.",
          "To keep your account secure and help our Dhaka support team resolve order questions.",
          "We do not sell your personal data or run third-party advertising trackers.",
        ],
      },
      {
        title: "Demo & data storage",
        body: [
          "Haat is a demonstration project. Data is stored in the app's own database and stays within the local or self-hosted environment it runs in.",
          "Full card numbers are never stored. Online payment status is recorded as a simple confirmed or pending state.",
          "There is no company registration or legal entity number behind this demo.",
        ],
      },
      {
        title: "Your choices",
        body: [
          "You can update or remove saved addresses from your account at any time.",
          "You can ask what is stored for your account, or request deletion, by contacting support.",
          "Clearing your browser storage removes your local theme and bag preferences.",
        ],
      },
    ],
  },
  bn: {
    eyebrow: "আস্থা ও নিরাপত্তা",
    title: "প্রাইভেসি পলিসি",
    intro:
      "হাট কীভাবে আপনার অ্যাকাউন্ট, ডেলিভারি ও অর্ডারের তথ্য পরিচালনা করে। এটি একটি কার্যকর ডেমো মার্কেটপ্লেস, তাই এই সারাংশটি সহজ ও সৎ রাখা হয়েছে।",
    sections: [
      {
        title: "আমরা কী তথ্য নিই",
        body: [
          "আপনি যে অ্যাকাউন্ট তথ্য দেন: নাম, ইমেইল ঠিকানা, মোবাইল নম্বর ও সংরক্ষিত ডেলিভারি ঠিকানা।",
          "অর্ডারের তথ্য: পণ্য, ডেলিভারি ঠিকানা, বেছে নেওয়া পেমেন্ট পদ্ধতি (ওপেন-বক্স COD বা অনলাইন) ও অর্ডারের অবস্থা।",
          "স্টোর চালানোর জন্য প্রয়োজনীয় সাধারণ তথ্য, যেমন আপনার ব্রাউজারে রাখা থিম পছন্দ ও ব্যাগ।",
        ],
      },
      {
        title: "আমরা কীভাবে ব্যবহার করি",
        body: [
          "আপনার অর্ডার নিশ্চিত ও ডেলিভারি করতে, বিক্রেতাকে শুধু প্যাকিং ও শিপিংয়ের প্রয়োজনীয় তথ্য দেওয়া এবং আপনার জেলার ডেলিভারি সময় দেখানো।",
          "আপনার অ্যাকাউন্ট নিরাপদ রাখতে এবং অর্ডার সংক্রান্ত প্রশ্নে আমাদের ঢাকা সাপোর্ট টিমকে সহায়তা করতে।",
          "আমরা আপনার ব্যক্তিগত তথ্য বিক্রি করি না এবং তৃতীয় পক্ষের বিজ্ঞাপন ট্র্যাকার চালাই না।",
        ],
      },
      {
        title: "ডেমো ও তথ্য সংরক্ষণ",
        body: [
          "হাট একটি ডেমো প্রকল্প। তথ্য অ্যাপের নিজস্ব ডেটাবেসে সংরক্ষিত থাকে এবং যেখানে অ্যাপটি চলে সেই লোকাল বা সেলফ-হোস্টেড পরিবেশেই থাকে।",
          "পূর্ণ কার্ড নম্বর কখনো সংরক্ষণ করা হয় না। অনলাইন পেমেন্টের অবস্থা শুধু নিশ্চিত বা অপেক্ষমাণ হিসেবে রাখা হয়।",
          "এই ডেমোর পেছনে কোনো কোম্পানি রেজিস্ট্রেশন বা আইনি নম্বর নেই।",
        ],
      },
      {
        title: "আপনার অধিকার",
        body: [
          "আপনি যেকোনো সময় অ্যাকাউন্ট থেকে সংরক্ষিত ঠিকানা বদলাতে বা মুছে ফেলতে পারেন।",
          "সাপোর্টে যোগাযোগ করে আপনার অ্যাকাউন্টে কী সংরক্ষিত আছে জানতে বা মুছে ফেলার অনুরোধ করতে পারেন।",
          "ব্রাউজারের স্টোরেজ মুছে দিলে আপনার লোকাল থিম ও ব্যাগ পছন্দ মুছে যাবে।",
        ],
      },
    ],
  },
};

export default async function PrivacyPolicyPage({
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
      {copy.sections.map((section) => (
        <PolicySection key={section.title} title={section.title}>
          {section.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </PolicySection>
      ))}
    </PolicyShell>
  );
}
