import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { auth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { buildProductMatcher } from "@/server/purchasing-match";

const MAX_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_HEADER_SCAN_ROWS = 25;
const MAX_DATA_ROWS = 5000;

type Key = "model" | "description" | "barcode" | "quantity" | "unitCost" | "total";

// Supplier spreadsheets never share one exact layout, so headers are matched
// by a generous set of aliases (accents/case/punctuation ignored) instead of
// fixed column positions.
const HEADER_ALIASES: Record<Key, string[]> = {
  model: ["modelo", "referencia", "ref", "codigo", "codigo producto", "codigo modelo", "cod", "sku", "articulo", "item", "model", "reference"],
  description: ["descripcion", "detalle", "nombre", "producto", "description", "name"],
  barcode: ["codigo de barras", "cod barras", "ean", "upc", "barcode"],
  quantity: ["cantidad", "cant", "qty", "unidades", "piezas", "pcs", "quantity"],
  unitCost: ["precio unitario", "costo unitario", "valor unitario", "precio unit", "costo unit", "p unitario", "p unit", "precio", "costo", "unit price", "unit cost", "price", "cost"],
  total: ["total", "monto", "subtotal", "importe", "valor total", "total linea", "amount"],
};

function normalizeHeader(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function headerKey(raw: string): Key | null {
  const h = normalizeHeader(raw);
  if (!h) return null;
  for (const key of Object.keys(HEADER_ALIASES) as Key[]) {
    if (HEADER_ALIASES[key].includes(h)) return key;
  }
  return null;
}

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "object") {
    if ("result" in value) return String((value as { result?: unknown }).result ?? "").trim();
    if ("text" in value) return String((value as { text?: unknown }).text ?? "").trim();
    if ("richText" in value) {
      return ((value as { richText: { text: string }[] }).richText ?? []).map((r) => r.text).join("").trim();
    }
  }
  return String(value).trim();
}

/** Accepts 1234567, "$1.234.567", "1,234,567", "1234,56" and "1.234,56". */
function parseNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value && typeof value === "object" && "result" in value) {
    return parseNumber((value as { result?: unknown }).result);
  }
  let s = cellText(value).replace(/[^\d.,-]/g, "");
  if (!s) return null;
  const hasDot = s.includes(".");
  const hasComma = s.includes(",");
  if (hasDot && hasComma) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (hasDot) {
    if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  } else if (hasComma) {
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

type ParsedRow = {
  model: string;
  description: string;
  barcode: string;
  quantity: number;
  unitCost: number;
  error?: string;
};

function parseSheet(sheet: ExcelJS.Worksheet): ParsedRow[] | null {
  let headerRow = -1;
  let columns = new Map<number, Key>();
  for (let r = 1; r <= Math.min(MAX_HEADER_SCAN_ROWS, sheet.rowCount); r++) {
    const map = new Map<number, Key>();
    const seen = new Set<Key>();
    sheet.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
      const key = headerKey(cellText(cell.value));
      if (key && !seen.has(key)) {
        seen.add(key);
        map.set(col, key);
      }
    });
    const hasIdentity = seen.has("model") || seen.has("barcode");
    if (hasIdentity && seen.has("quantity") && (seen.has("unitCost") || seen.has("total"))) {
      headerRow = r;
      columns = map;
      break;
    }
  }
  if (headerRow === -1) return null;

  const rows: ParsedRow[] = [];
  const last = Math.min(sheet.rowCount, headerRow + MAX_DATA_ROWS);
  for (let r = headerRow + 1; r <= last; r++) {
    const row = sheet.getRow(r);
    if (row.cellCount === 0) continue;
    const raw: Partial<Record<Key, unknown>> = {};
    for (const [col, key] of columns) raw[key] = row.getCell(col).value;

    const barcode = cellText(raw.barcode);
    const model = cellText(raw.model) || barcode;
    // Title / subtotal / grand-total rows have no model — skipped, not errors.
    if (!model) continue;

    const qty = parseNumber(raw.quantity);
    const unit = parseNumber(raw.unitCost);
    const total = parseNumber(raw.total);
    const quantity = qty !== null ? Math.round(qty) : 0;
    const unitCost = unit !== null ? Math.round(unit) : quantity > 0 && total !== null ? Math.round(total / quantity) : 0;

    let error: string | undefined;
    if (quantity <= 0) error = "Cantidad inválida";
    else if (unit === null && total === null) error = "Sin costo";

    rows.push({ model, description: cellText(raw.description), barcode, quantity, unitCost, error });
  }
  return rows;
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!can(session.user.role, "purchasing:manage")) {
    return NextResponse.json({ error: "Sin permisos" }, { status: 403 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Archivo no válido" }, { status: 400 });
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "El archivo supera los 10MB permitidos." }, { status: 400 });
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    return NextResponse.json(
      { error: "No se pudo leer el archivo. ¿Es un Excel (.xlsx) válido?" },
      { status: 400 },
    );
  }

  let rows: ParsedRow[] | null = null;
  for (const sheet of workbook.worksheets) {
    rows = parseSheet(sheet);
    if (rows) break;
  }
  if (!rows) {
    return NextResponse.json(
      {
        error:
          "No se encontraron las columnas esperadas: Modelo (o Referencia / Código de barras), Cantidad y Precio unitario (o Total).",
      },
      { status: 400 },
    );
  }
  if (rows.length === 0) {
    return NextResponse.json({ error: "El archivo no tiene filas de productos." }, { status: 400 });
  }

  const matchProduct = await buildProductMatcher();
  return NextResponse.json({
    rows: rows.map((r) => ({ ...r, matched: matchProduct(r) })),
  });
}
