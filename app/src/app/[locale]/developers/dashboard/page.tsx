import { setRequestLocale } from "next-intl/server";
import { auth } from "@/lib/auth";
import { isHaatRole } from "@/lib/rbac";
import { SiteHeader } from "@/components/SiteHeader";
import { Footer } from "@/components/Footer";
import { DeveloperDashboardClient } from "@/components/DeveloperDashboardClient";

export const dynamic = "force-dynamic";

export default async function DeveloperDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const safeLocale = locale === "bn" ? "bn" : "en";

  const session = await auth();
  const userRole = isHaatRole(session?.user?.role) ? session.user.role : null;

  return (
    <>
      <SiteHeader locale={safeLocale} userRole={userRole} active="developers" />
      <DeveloperDashboardClient locale={safeLocale} />
      <Footer locale={safeLocale} />
    </>
  );
}
