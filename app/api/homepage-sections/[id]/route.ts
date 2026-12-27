import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { revalidateStore } from "@/lib/revalidate";
import { parseIdList } from "@/lib/validate";

// PATCH /api/homepage-sections/[id] — admin: update title/label/active and/or the product list
// Body: { title?, label?, is_active?, product_ids?: string[] (in display order) }
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaff();
  if ("response" in auth) return auth.response;
  const { id } = await params;
  const body = await request.json().catch(() => ({}));

  const update: Record<string, unknown> = {};
  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 80) {
      return NextResponse.json({ error: "Title is required (max 80 characters)" }, { status: 400 });
    }
    update.title = title;
  }
  if (body.label !== undefined) {
    update.label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 40) : null;
  }
  if (body.is_active !== undefined) update.is_active = body.is_active === true;

  if (Object.keys(update).length > 0) {
    const { error } = await auth.supabase.from("homepage_sections").update(update).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (body.product_ids !== undefined) {
    const productIds = parseIdList(body.product_ids, 48);
    if (!productIds) {
      return NextResponse.json({ error: "Invalid product list (max 48 products)" }, { status: 400 });
    }
    const { error } = await auth.supabase.rpc("set_homepage_section_products", {
      p_section_id: id,
      p_product_ids: productIds,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  }

  revalidateStore();
  return NextResponse.json({ success: true });
}

// DELETE /api/homepage-sections/[id] — admin: delete a section (its product links go with it)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaff();
  if ("response" in auth) return auth.response;
  const { id } = await params;

  const { error } = await auth.supabase.from("homepage_sections").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  revalidateStore();
  return NextResponse.json({ success: true });
}
