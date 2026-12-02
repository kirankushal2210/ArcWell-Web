// Reads the first sheet of an .xlsx file into rows of text, with no library (Phase 24).
// An .xlsx file is a zip of XML files; the browser's DecompressionStream("deflate-raw") unzips
// it. Formulas come through as their last calculated value, which Excel stores in the file.

type Entry = { name: string; method: number; offset: number; size: number };

const u16 = (b: Uint8Array, i: number) => (b[i] as number) | ((b[i + 1] as number) << 8);
const u32 = (b: Uint8Array, i: number) => (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0;

function entries(b: Uint8Array): Entry[] {
  // The end-of-central-directory record is in the last 64 KB + 22 bytes.
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i -= 1) {
    if (u32(b, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This isn't an .xlsx file (no zip directory found).");
  const count = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const out: Entry[] = [];
  const dec = new TextDecoder();
  for (let k = 0; k < count; k += 1) {
    if (u32(b, p) !== 0x02014b50) throw new Error("This .xlsx file looks damaged.");
    const method = u16(b, p + 10);
    const size = u32(b, p + 20);
    const nameLen = u16(b, p + 28);
    const extra = u16(b, p + 30);
    const comment = u16(b, p + 32);
    const local = u32(b, p + 42);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nameLen));
    // Data starts after the local header, whose name and extra lengths can differ.
    const offset = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    out.push({ name, method, offset, size });
    p += 46 + nameLen + extra + comment;
  }
  return out;
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readEntry(b: Uint8Array, list: Entry[], name: string): Promise<string | null> {
  const e = list.find((x) => x.name === name);
  if (!e) return null;
  const raw = b.subarray(e.offset, e.offset + e.size);
  if (e.method === 0) return new TextDecoder().decode(raw);
  if (e.method === 8) return new TextDecoder().decode(await inflate(raw));
  throw new Error("This .xlsx file uses a compression Arcwell can't read. Save it as .csv and try that.");
}

const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

/** Text of every <t> inside a fragment, joined (rich text has several runs). */
const textOf = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1] ?? "")).join("");

const colIndex = (ref: string) => {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  return [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
};

/** Numbers as a person would type them: 62.50000001 → "62.5". */
const tidyNumber = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * 1e6) / 1e6) : v;
};

/** The first sheet's rows as text, one per sheet row (empty rows kept, so row numbers match). */
export async function readXlsx(buffer: ArrayBuffer): Promise<{ rows: string[][]; sheetName: string; sheets: number }> {
  const b = new Uint8Array(buffer);
  const list = entries(b);
  const book = (await readEntry(b, list, "xl/workbook.xml")) ?? "";
  const rels = (await readEntry(b, list, "xl/_rels/workbook.xml.rels")) ?? "";
  const sheetTags = [...book.matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]);
  const first = sheetTags[0] ?? "";
  const sheetName = unescapeXml(/name="([^"]*)"/.exec(first)?.[1] ?? "Sheet1");
  const rid = /r:id="([^"]*)"/.exec(first)?.[1];
  const target = rid ? new RegExp(`<Relationship[^>]*Id="${rid}"[^>]*Target="([^"]*)"`).exec(rels)?.[1] ?? new RegExp(`<Relationship[^>]*Target="([^"]*)"[^>]*Id="${rid}"`).exec(rels)?.[1] : undefined;
  const path = target ? (target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`) : "xl/worksheets/sheet1.xml";
  const sheet = await readEntry(b, list, path);
  if (!sheet) throw new Error("Couldn't find the first sheet in this file.");
  const sharedXml = (await readEntry(b, list, "xl/sharedStrings.xml")) ?? "";
  const shared = [...sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1] ?? ""));

  const rows: string[][] = [];
  for (const rm of sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowNo = Number(/r="(\d+)"/.exec(rm[1] ?? "")?.[1] ?? rows.length + 1);
    while (rows.length < rowNo - 1) rows.push([]);
    const row: string[] = [];
    for (const cm of (rm[2] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1] ?? "";
      const inner = cm[2] ?? "";
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const t = /t="([^"]*)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let text = "";
      if (t === "s") text = shared[Number(v)] ?? "";
      else if (t === "inlineStr") text = textOf(inner);
      else if (t === "str" || t === "e") text = unescapeXml(v ?? "");
      else if (t === "b") text = v === "1" ? "TRUE" : "FALSE";
      else text = v !== undefined ? tidyNumber(v) : "";
      const at = ref ? colIndex(ref) : row.length;
      while (row.length < at) row.push("");
      row[at] = text.trim();
    }
    rows.push(row.some((c) => c !== "") ? row : []);
  }
  while (rows.length && !rows[rows.length - 1]?.length) rows.pop();
  return { rows, sheetName, sheets: sheetTags.length };
}
