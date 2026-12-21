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
    returnsLink: string;
  }
> = {
  en: {
    eyebrow: "Delivery Across Bangladesh",
    title: "Shipping & Delivery Policy",
    intro:
      "Haat delivers to all 64 districts across Bangladesh's 8 divisions, with clear BDT charges shown before you confirm your order.",
    sections: [
      {
        title: "Coverage",
        body: [
          "We deliver to all 64 districts and their upazilas, from Dhaka metro to remote villages.",
          "Orders with items from more than one seller may arrive in separate parcels, each with its own tracking number.",
        ],
      },
      {
        title: "Delivery time & charges",
        body: [
          "Dhaka Metro: 1–2 days · ৳60",
          "Dhaka Suburb (Savar, Keraniganj, Gazipur, Narayanganj, Munshiganj): 2–3 days · ৳90",
          "Outside Dhaka (all other districts): 3–5 days · ৳120",
          "Free delivery on orders of ৳2,500 or more per seller.",
        ],
      },
      {
        title: "Tracking your parcel",
        body: [
          "Every order gets an order number and a private tracking token. Use the tracking page to see status, shipment tracking numbers, and estimated delivery.",
          "You can also cancel an order from the tracking page before it ships.",
        ],
      },
      {
        title: "Open-Box Cash on Delivery",
        body: [
          "Pay in cash when the parcel arrives, after checking the item at your doorstep.",
          "Online payments via bKash, Nagad, Rocket, or cards are also supported at checkout.",
        ],
      },
    ],
    trackLink: "Track your order",
    returnsLink: "Read the 7-Day Return & Refund Policy",
  },
  bn: {
    eyebrow: "সারা বাংলাদেশে ডেলিভারি",
    title: "শিপিং ও ডেলিভারি নীতি",
    intro:
      "হাট বাংলাদেশের ৮ বিভাগের সব ৬৪ জেলায় ডেলিভারি দেয়, আর অর্ডার নিশ্চিত করার আগেই স্পষ্ট টাকায় চার্জ দেখানো হয়।",
    sections: [
      {
        title: "ডেলিভারি এলাকা",
        body: [
          "ঢাকা মেট্রো থেকে প্রত্যন্ত গ্রাম পর্যন্ত সব ৬৪ জেলা ও উপজেলায় আমরা ডেলিভারি দিই।",
          "একাধিক বিক্রেতার পণ্য থাকলে অর্ডার আলাদা আলাদা পার্সেলে আসতে পারে, প্রতিটির নিজস্ব ট্র্যাকিং নম্বর থাকবে।",
        ],
      },
      {
        title: "ডেলিভারির সময় ও চার্জ",
        body: [
          "ঢাকা মেট্রো: ১–২ দিন · ৳৬০",
          "ঢাকা শহরতলি (সাভার, কেরানীগঞ্জ, গাজীপুর, নারায়ণগঞ্জ, মুন্সিগঞ্জ): ২–৩ দিন · ৳৯০",
          "ঢাকার বাইরে (অন্য সব জেলা): ৩–৫ দিন · ৳১২০",
          "প্রতি বিক্রেতার ৳২,৫০০ বা তার বেশি অর্ডারে ফ্রি ডেলিভারি।",
        ],
      },
      {
        title: "পার্সেল ট্র্যাক করা",
        body: [
          "প্রতিটি অর্ডারে একটি অর্ডার নম্বর ও ব্যক্তিগত ট্র্যাকিং টোকেন থাকে। অবস্থা, শিপমেন্ট ট্র্যাকিং নম্বর ও সম্ভাব্য ডেলিভারি দেখতে ট্র্যাকিং পেজ ব্যবহার করুন।",
          "শিপমেন্ট শুরু হওয়ার আগে ট্র্যাকিং পেজ থেকেই অর্ডার বাতিলও করতে পারবেন।",
        ],
      },
      {
        title: "ওপেন-বক্স ক্যাশ অন ডেলিভারি",
        body: [
          "পার্সেল পৌঁছালে দরজায় পণ্যটি দেখে নিয়ে নগদে পেমেন্ট করুন।",
          "চেকআউটে বিকাশ, নগদ, রকেট বা কার্ডে অনলাইন পেমেন্টও সমর্থিত।",
        ],
      },
    ],
    trackLink: "অর্ডার ট্র্যাক করুন",
    returnsLink: "৭ দিনের রিটার্ন ও রিফান্ড নীতি পড়ুন",
  },
};

export default async function ShippingPage({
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
              <Link href="/returns" className="text-primary hover:underline">
                {copy.returnsLink}
              </Link>
            </p>
          )}
        </PolicySection>
      ))}
    </PolicyShell>
  );
}
