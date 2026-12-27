import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { revalidateStore } from "@/lib/revalidate";

// GET /api/homepage-sections — admin: all sections (active or not) with their product ids in order
export async function GET() {
  const auth = await requireStaff();
  if ("response" in auth) return auth.response;

  const { data, error } = await auth.supabase
    .from("homepage_sections")
    .select("id, title, label, sort_order, is_active, homepage_section_products(product_id, sort_order)")
    .order("sort_order")
    .order("created_at");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const sections = (data ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    label: s.label,
    sort_order: s.sort_order,
    is_active: s.is_active,
    product_ids: [...(s.homepage_section_products ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((p) => p.product_id),
  }));
  return NextResponse.json({ sections });
}

// POST /api/homepage-sections — admin: create a section (added at the bottom)
export async function POST(request: NextRequest) {
  const auth = await requireStaff();
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const label = typeof body.label === "string" && body.label.trim() ? body.label.trim() : null;
  if (!title || title.length > 80) {
    return NextResponse.json({ error: "Title is required (max 80 characters)" }, { status: 400 });
  }

  const { data: last } = await auth.supabase
    .from("homepage_sections")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await auth.supabase
    .from("homepage_sections")
    .insert({ title, label, is_active: body.is_active !== false, sort_order: (last?.sort_order ?? 0) + 1 })
    .select("id, title, label, sort_order, is_active")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  revalidateStore();
  return NextResponse.json({ section: { ...data, product_ids: [] } }, { status: 201 });
}
