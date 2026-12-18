import "server-only";
import { db } from "@/lib/db";
import { normalizeModel } from "@/lib/purchasing";

export type MatchedProduct = { id: string; name: string; brand: string; model: string };

/**
 * Links purchase-order rows to catalog products: exact barcode first, then
 * the model (ignoring case/spaces/punctuation). A model shared by several
 * products is ambiguous, so it stays unmatched instead of guessing wrong and
 * polluting some other product's unit cost.
 */
export async function buildProductMatcher() {
  const products = await db.product.findMany({
    select: { id: true, name: true, brand: true, model: true, barcode: true },
  });
  const byBarcode = new Map<string, MatchedProduct>();
  const byModel = new Map<string, MatchedProduct[]>();
  for (const p of products) {
    byBarcode.set(p.barcode, p);
    const key = normalizeModel(p.model);
    if (!key) continue;
    byModel.set(key, [...(byModel.get(key) ?? []), p]);
  }

  return (row: { model: string; barcode?: string | null }): MatchedProduct | null => {
    const barcode = row.barcode?.trim();
    if (barcode && byBarcode.has(barcode)) return byBarcode.get(barcode)!;
    const candidates = byModel.get(normalizeModel(row.model));
    return candidates?.length === 1 ? candidates[0] : null;
  };
}
