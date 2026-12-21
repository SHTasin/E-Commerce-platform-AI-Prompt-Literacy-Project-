import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { asUser } from "@/db";
import { orders } from "@/db/schema";

const MAX_ORDERS = 20;

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ title: "Unauthorized", status: 401 }, { status: 401 });
  }

  const rows = await asUser(
    { userId: session.user.id, role: session.user.role },
    async (tx) =>
      tx
        .select({
          id: orders.id,
          number: orders.number,
          status: orders.status,
          totalPaisa: orders.totalPaisa,
          currency: orders.currency,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .where(eq(orders.userId, session.user.id))
        .orderBy(desc(orders.createdAt))
        .limit(MAX_ORDERS)
  );

  return NextResponse.json({ orders: rows });
}
