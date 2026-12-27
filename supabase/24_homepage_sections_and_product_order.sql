-- ============================================
-- 24: Product order ("Shop All") + custom homepage sections
-- ============================================
-- 1. products.sort_order: admin-controlled order used by the homepage "Shop All"
--    section and the default /shop order (lowest first, then newest).
--    Existing products keep today's order (newest first). New products get 0,
--    so they appear first until arranged.
-- 2. homepage_sections + homepage_section_products: admin-made sections
--    (e.g. "New Arrivals") with hand-picked, ordered products.
--
-- Run in the Supabase SQL Editor BEFORE deploying the matching app code.

BEGIN;

-- --------------------------------------------
-- 1. Product order
-- --------------------------------------------
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

-- Keep the current homepage order (newest first) as the starting point
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at DESC) AS rn
  FROM public.products
)
UPDATE public.products p SET sort_order = r.rn
FROM ranked r WHERE p.id = r.id;

CREATE INDEX IF NOT EXISTS idx_products_sort_order ON public.products(sort_order, created_at DESC);

-- Saves a new order in one statement: p_ids[1] gets sort_order 1, and so on.
-- Runs with the caller's permissions, so only admin/staff (RLS) can change anything.
CREATE OR REPLACE FUNCTION public.reorder_products(p_ids UUID[])
RETURNS VOID
LANGUAGE sql
AS $$
  UPDATE public.products p
  SET sort_order = o.ord
  FROM unnest(p_ids) WITH ORDINALITY AS o(id, ord)
  WHERE p.id = o.id;
$$;

-- --------------------------------------------
-- 2. Homepage sections
-- --------------------------------------------
CREATE TABLE IF NOT EXISTS public.homepage_sections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  label TEXT,                       -- small red text above the title, optional
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.homepage_section_products (
  section_id UUID NOT NULL REFERENCES public.homepage_sections(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (section_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_homepage_sections_order ON public.homepage_sections(sort_order);
CREATE INDEX IF NOT EXISTS idx_homepage_section_products_section ON public.homepage_section_products(section_id, sort_order);

DROP TRIGGER IF EXISTS update_homepage_sections_updated_at ON public.homepage_sections;
CREATE TRIGGER update_homepage_sections_updated_at
  BEFORE UPDATE ON public.homepage_sections
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.homepage_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_section_products ENABLE ROW LEVEL SECURITY;

-- Visitors see active sections; admin/staff see and manage everything
DROP POLICY IF EXISTS "Anyone can read active homepage sections" ON public.homepage_sections;
CREATE POLICY "Anyone can read active homepage sections"
  ON public.homepage_sections FOR SELECT
  USING (is_active OR is_admin_or_staff());

DROP POLICY IF EXISTS "Admin/staff manage homepage sections" ON public.homepage_sections;
CREATE POLICY "Admin/staff manage homepage sections"
  ON public.homepage_sections FOR ALL TO authenticated
  USING (is_admin_or_staff())
  WITH CHECK (is_admin_or_staff());

DROP POLICY IF EXISTS "Anyone can read homepage section products" ON public.homepage_section_products;
CREATE POLICY "Anyone can read homepage section products"
  ON public.homepage_section_products FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin/staff manage homepage section products" ON public.homepage_section_products;
CREATE POLICY "Admin/staff manage homepage section products"
  ON public.homepage_section_products FOR ALL TO authenticated
  USING (is_admin_or_staff())
  WITH CHECK (is_admin_or_staff());

-- Saves the order of sections in one statement
CREATE OR REPLACE FUNCTION public.reorder_homepage_sections(p_ids UUID[])
RETURNS VOID
LANGUAGE sql
AS $$
  UPDATE public.homepage_sections s
  SET sort_order = o.ord
  FROM unnest(p_ids) WITH ORDINALITY AS o(id, ord)
  WHERE s.id = o.id;
$$;

-- Replaces a section's products with the given list, in that order (atomic)
CREATE OR REPLACE FUNCTION public.set_homepage_section_products(p_section_id UUID, p_product_ids UUID[])
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM public.homepage_section_products WHERE section_id = p_section_id;
  INSERT INTO public.homepage_section_products (section_id, product_id, sort_order)
  SELECT p_section_id, o.id, o.ord
  FROM unnest(p_product_ids) WITH ORDINALITY AS o(id, ord);
END;
$$;

-- Only logged-in users may call these (RLS then limits changes to admin/staff)
REVOKE EXECUTE ON FUNCTION public.reorder_products(UUID[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.reorder_homepage_sections(UUID[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_homepage_section_products(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reorder_products(UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reorder_homepage_sections(UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_homepage_section_products(UUID, UUID[]) TO authenticated;

COMMIT;

-- Verify
SELECT name, sort_order FROM public.products ORDER BY sort_order LIMIT 5;
SELECT tablename, policyname FROM pg_policies
WHERE tablename IN ('homepage_sections', 'homepage_section_products');
