import { setRequestLocale } from "next-intl/server";
import { auth } from "@/lib/auth";
import { isHaatRole } from "@/lib/rbac";
import { SiteHeader } from "@/components/SiteHeader";
import { Footer } from "@/components/Footer";
import { VisualSearchClient } from "@/components/VisualSearchClient";

export const dynamic = "force-dynamic";

export default async function VisualSearchPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const safeLocale = locale === "bn" ? "bn" : "en";
  const isBn = safeLocale === "bn";
  const session = await auth();

  return (
    <>
      <SiteHeader
        locale={safeLocale}
        userRole={isHaatRole(session?.user?.role) ? session.user.role : null}
        active="none"
      />

      <main className="mx-auto min-h-[70vh] w-full max-w-6xl px-4 pb-16 pt-10 sm:px-6 lg:px-8">
        <section className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            {isBn ? "ভিজ্যুয়াল সার্চ" : "Visual search"}
          </p>
          <h1 className="mt-3 font-display text-4xl font-medium leading-tight text-ink sm:text-5xl">
            {isBn
              ? "যে বুনন দেখেছেন, সেটাই খুঁজুন"
              : "Find the weave you photographed"}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-ink-muted">
            {isBn
              ? "একটি ছবি আপলোড করুন, Haat ক্যাটালগ থেকে সবচেয়ে কাছের শাড়ি, পাঞ্জাবি, কুর্তি বা কারুশিল্প খুঁজে নিন। আপনার ছবি ডিস্কে সংরক্ষণ করা হয় না।"
              : "Upload a photo and let Haat find the closest saree, panjabi, kurti or craft piece from our approved makers. Your photo is never written to disk."}
          </p>
          <ul className="mt-6 flex flex-wrap gap-2 text-xs">
            {[
              isBn ? "JPEG · PNG · WebP" : "JPEG · PNG · WebP",
              isBn ? "সর্বোচ্চ ৫ MB" : "Up to 5 MB",
              isBn ? "ছবি সংরক্ষণ করা হয় না" : "Photo never saved",
            ].map((item) => (
              <li
                key={item}
                className="rounded-full border border-border bg-surface px-3 py-1.5 font-medium text-ink-muted"
              >
                {item}
              </li>
            ))}
          </ul>
        </section>

        <VisualSearchClient locale={safeLocale} />
      </main>

      <Footer locale={safeLocale} />
    </>
  );
}
