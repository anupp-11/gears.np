import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { revalidateStore } from "@/lib/revalidate";
import { parseIdList } from "@/lib/validate";

// POST /api/products/reorder — admin: body { ids: string[] } in "Shop All" order.
// Used by the homepage "Shop All" section and the default /shop order.
export async function POST(request: NextRequest) {
  const auth = await requireStaff();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => ({}));
  const ids = parseIdList(body.ids, 2000);
  if (!ids) return NextResponse.json({ error: "Invalid product list" }, { status: 400 });

  const { error } = await auth.supabase.rpc("reorder_products", { p_ids: ids });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  revalidateStore();
  return NextResponse.json({ success: true });
}
