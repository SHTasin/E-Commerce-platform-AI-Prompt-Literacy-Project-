import { setRequestLocale } from "next-intl/server";
import { auth } from "@/lib/auth";
import { isHaatRole } from "@/lib/rbac";
import { trackOrder } from "@/modules/orders/queries";
import { SiteHeader } from "@/components/SiteHeader";
import { Footer } from "@/components/Footer";
import { TrackView } from "./client";

export const dynamic = "force-dynamic";

export default async function TrackPage({
  searchParams,
  params,
}: {
  searchParams: Promise<{ order?: string; token?: string }>;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const searchParamsObj = await searchParams;
  setRequestLocale(locale);
  const safeLocale = locale === "bn" ? "bn" : "en";
  const session = await auth();
  const role = isHaatRole(session?.user?.role) ? session.user.role : null;

  const orderNumber = searchParamsObj.order;
  const guestToken = searchParamsObj.token;

  // trackOrder() also resolves authenticated owners by session userId, so a
  // signed-in buyer can open their own order from "My Orders" without a guest token.
  let orderData = null;
  if (orderNumber) {
    orderData = await trackOrder(orderNumber, guestToken ?? "");
  }

  return (
    <>
      <SiteHeader locale={safeLocale} userRole={role} active="track" />
      <TrackView
        key={`${orderNumber ?? ""}:${guestToken ?? ""}`}
        locale={safeLocale}
        orderData={orderData}
        orderNumber={orderNumber ?? ""}
        guestToken={guestToken ?? ""}
      />
      <Footer locale={safeLocale} />
    </>
  );
}
