import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { revalidateStore } from "@/lib/revalidate";
import { parseIdList } from "@/lib/validate";

// POST /api/homepage-sections/reorder — admin: body { ids: string[] } in display order
export async function POST(request: NextRequest) {
  const auth = await requireStaff();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => ({}));
  const ids = parseIdList(body.ids);
  if (!ids) return NextResponse.json({ error: "Invalid section list" }, { status: 400 });

  const { error } = await auth.supabase.rpc("reorder_homepage_sections", { p_ids: ids });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  revalidateStore();
  return NextResponse.json({ success: true });
}
