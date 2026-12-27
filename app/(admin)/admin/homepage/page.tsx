"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, Package, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase/client";
import { formatNepaliCurrency } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProductSelector } from "@/components/admin/ProductSelector";

interface Product {
  id: string;
  name: string;
  base_price: number;
  hero_image_url: string | null;
  is_active: boolean;
}

interface Section {
  id: string;
  title: string;
  label: string | null;
  is_active: boolean;
  product_ids: string[];
}

/** Returns a copy of the list with item `index` moved by `delta` (-1 up, +1 down). */
function move<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function ProductThumb({ product }: { product: Product | undefined }) {
  return (
    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded bg-muted">
      {product?.hero_image_url ? (
        <Image src={product.hero_image_url} alt={product.name} fill sizes="40px" className="object-cover" />
      ) : (
        <Package className="m-2.5 h-5 w-5 text-muted-foreground" />
      )}
    </div>
  );
}

function MoveButtons({
  index,
  count,
  onMove,
  disabled,
}: {
  index: number;
  count: number;
  onMove: (delta: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex shrink-0 gap-1">
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Move up"
        onClick={() => onMove(-1)} disabled={disabled || index === 0}>
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Move down"
        onClick={() => onMove(1)} disabled={disabled || index === count - 1}>
        <ArrowDown className="h-4 w-4" />
      </Button>
    </div>
  );
}

// ── One homepage section: title, label, visibility and its products ─────────
function SectionEditor({
  section,
  index,
  count,
  products,
  productMap,
  onMoveSection,
  onSaved,
  onDelete,
  busy,
}: {
  section: Section;
  index: number;
  count: number;
  products: Product[];
  productMap: Map<string, Product>;
  onMoveSection: (delta: number) => void;
  onSaved: (section: Section) => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const [title, setTitle] = useState(section.title);
  const [label, setLabel] = useState(section.label ?? "");
  const [isActive, setIsActive] = useState(section.is_active);
  const [productIds, setProductIds] = useState(section.product_ids);
  const [saving, setSaving] = useState(false);

  const dirty =
    title !== section.title ||
    label !== (section.label ?? "") ||
    isActive !== section.is_active ||
    productIds.join() !== section.product_ids.join();

  const available = products.filter((p) => p.is_active && !productIds.includes(p.id));

  const save = async () => {
    if (!title.trim()) {
      toast.error("Section title is required");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/homepage-sections/${section.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, label, is_active: isActive, product_ids: productIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save section");
      onSaved({ ...section, title: title.trim(), label: label.trim() || null, is_active: isActive, product_ids: productIds });
      toast.success(`"${title.trim()}" saved`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save section");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className={isActive ? "" : "opacity-70"}>
      <CardContent className="space-y-4 pt-6">
        <div className="flex flex-wrap items-end gap-3">
          <MoveButtons index={index} count={count} onMove={onMoveSection} disabled={busy || saving} />
          <div className="min-w-[180px] flex-1 space-y-1">
            <Label className="text-xs">Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="New Arrivals" />
          </div>
          <div className="min-w-[140px] flex-1 space-y-1">
            <Label className="text-xs">Small label above title (optional)</Label>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} placeholder="Just landed" />
          </div>
          <div className="flex items-center gap-2 pb-2">
            <Switch checked={isActive} onCheckedChange={setIsActive} id={`active-${section.id}`} />
            <Label htmlFor={`active-${section.id}`} className="text-sm">
              {isActive ? "Shown" : "Hidden"}
            </Label>
          </div>
          <Button type="button" variant="ghost" size="icon" className="text-red-500" title="Delete section"
            onClick={onDelete} disabled={busy || saving}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        <div className="space-y-2">
          {productIds.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No products yet. Sections without products are not shown on the homepage.
            </p>
          )}
          {productIds.map((id, i) => {
            const product = productMap.get(id);
            return (
              <div key={id} className="flex items-center gap-3 rounded-md border p-2">
                <MoveButtons index={i} count={productIds.length}
                  onMove={(d) => setProductIds(move(productIds, i, d))} disabled={saving} />
                <ProductThumb product={product} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{product?.name ?? "Deleted product"}</p>
                  {product && (
                    <p className="text-xs text-muted-foreground">
                      {formatNepaliCurrency(product.base_price)}
                      {!product.is_active && " · inactive, not shown"}
                    </p>
                  )}
                </div>
                <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Remove from section"
                  onClick={() => setProductIds(productIds.filter((p) => p !== id))} disabled={saving}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[240px] flex-1">
            <ProductSelector
              products={available}
              value=""
              onValueChange={(id) => id && setProductIds([...productIds, id])}
              currentProductName="+ Add a product to this section"
            />
          </div>
          <Button type="button" onClick={save} disabled={!dirty || saving}>
            {saving ? "Saving..." : dirty ? "Save section" : "Saved"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────
export default function HomepageAdminPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [shopOrder, setShopOrder] = useState<string[]>([]);
  const [savedShopOrder, setSavedShopOrder] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Section | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: productRows, error: productError }, sectionsRes] = await Promise.all([
        supabase
          .from("products")
          .select("id, name, base_price, hero_image_url, is_active")
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: false }),
        fetch("/api/homepage-sections"),
      ]);
      if (productError) throw productError;
      const sectionsData = await sectionsRes.json();
      if (!sectionsRes.ok) throw new Error(sectionsData.error || "Failed to load sections");

      const rows = (productRows ?? []) as Product[];
      const activeOrder = rows.filter((p) => p.is_active).map((p) => p.id);
      setProducts(rows);
      setShopOrder(activeOrder);
      setSavedShopOrder(activeOrder);
      setSections(sectionsData.sections);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load homepage settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addSection = async () => {
    if (!newTitle.trim()) {
      toast.error("Enter a title for the new section");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/homepage-sections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle, label: newLabel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create section");
      setSections([...sections, data.section]);
      setNewTitle("");
      setNewLabel("");
      toast.success("Section created. Now add products to it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create section");
    } finally {
      setBusy(false);
    }
  };

  const moveSection = async (index: number, delta: number) => {
    const next = move(sections, index, delta);
    if (next === sections) return;
    const previous = sections;
    setSections(next);
    setBusy(true);
    try {
      const res = await fetch("/api/homepage-sections/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: next.map((s) => s.id) }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed to reorder");
    } catch (error) {
      setSections(previous);
      toast.error(error instanceof Error ? error.message : "Failed to reorder sections");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/homepage-sections/${target.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json()).error || "Failed to delete");
      setSections(sections.filter((s) => s.id !== target.id));
      toast.success(`"${target.title}" deleted`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete section");
    } finally {
      setBusy(false);
    }
  };

  const saveShopOrder = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/products/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: shopOrder }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Failed to save order");
      setSavedShopOrder(shopOrder);
      toast.success("Shop All order saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save order");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <p className="text-muted-foreground">Loading homepage settings...</p>
      </div>
    );
  }

  const shopOrderDirty = shopOrder.join() !== savedShopOrder.join();

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-4 md:p-8">
      <div>
        <h1 className="text-3xl font-bold">Homepage</h1>
        <p className="text-muted-foreground">
          Choose which product sections appear on the homepage and in what order.
          Banners are managed in Settings.
        </p>
      </div>

      {/* Custom sections */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Product sections</h2>
          <p className="text-sm text-muted-foreground">
            Shown on the homepage above &quot;Shop All&quot;, top to bottom in this order.
          </p>
        </div>

        {sections.map((section, i) => (
          <SectionEditor
            key={section.id}
            section={section}
            index={i}
            count={sections.length}
            products={products}
            productMap={productMap}
            busy={busy}
            onMoveSection={(d) => moveSection(i, d)}
            onSaved={(updated) => setSections(sections.map((s) => (s.id === updated.id ? updated : s)))}
            onDelete={() => setDeleteTarget(section)}
          />
        ))}

        <Card className="border-dashed">
          <CardContent className="flex flex-wrap items-end gap-3 pt-6">
            <div className="min-w-[180px] flex-1 space-y-1">
              <Label className="text-xs">New section title</Label>
              <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={80}
                placeholder="e.g. New Arrivals, Ferrari Collection"
                onKeyDown={(e) => e.key === "Enter" && addSection()} />
            </div>
            <div className="min-w-[140px] flex-1 space-y-1">
              <Label className="text-xs">Small label (optional)</Label>
              <Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} maxLength={40}
                placeholder="e.g. Just landed" />
            </div>
            <Button type="button" onClick={addSection} disabled={busy}>
              <Plus className="mr-2 h-4 w-4" /> Add section
            </Button>
          </CardContent>
        </Card>
      </section>

      {/* Shop All order */}
      <Card>
        <CardHeader>
          <CardTitle>&quot;Shop All&quot; order</CardTitle>
          <CardDescription>
            The homepage shows the first 8 active products in this order, followed by a
            &quot;View All&quot; button. The shop page uses the same order by default.
            New products appear at the top until you move them.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {shopOrder.length === 0 && <p className="text-sm text-muted-foreground">No active products.</p>}
          {shopOrder.map((id, i) => {
            const product = productMap.get(id);
            return (
              <div key={id} className="flex items-center gap-3 rounded-md border p-2">
                <span className="w-6 text-right text-xs text-muted-foreground">{i + 1}</span>
                <MoveButtons index={i} count={shopOrder.length} onMove={(d) => setShopOrder(move(shopOrder, i, d))} disabled={busy} />
                <ProductThumb product={product} />
                <p className="min-w-0 flex-1 truncate text-sm font-medium">{product?.name}</p>
                {i < 8 && <Badge variant="secondary">On homepage</Badge>}
              </div>
            );
          })}
          <div className="flex justify-end pt-2">
            <Button type="button" onClick={saveShopOrder} disabled={!shopOrderDirty || busy}>
              {shopOrderDirty ? "Save order" : "Saved"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &quot;{deleteTarget?.title}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              The section is removed from the homepage. The products themselves are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
