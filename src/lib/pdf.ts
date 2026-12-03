import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

/**
 * Small PDF writer for onboarding documents (contracts, signed forms,
 * references). Built on pdf-lib (pure JavaScript, no browser or native
 * binaries), so it runs inside the app container within its memory cap.
 *
 * Input is a list of simple blocks. `htmlToBlocks` turns the site's
 * already-sanitised contract HTML (plain formatting tags only) into blocks.
 */

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

export type Block =
  | { type: "heading"; text: string }
  | { type: "paragraph"; runs: Run[]; tight?: boolean }
  | { type: "bullet"; runs: Run[]; marker: string }
  | { type: "field"; label: string; value: string }
  | { type: "rule" }
  | { type: "spacer"; size?: number };

export interface SignatureInfo {
  signedName: string;
  signedAt: string; // ISO
  signatureData: string | null; // PNG data URL
}

export interface PdfInput {
  title: string;
  subtitle?: string;
  person: string; // shown in the footer
  blocks: Block[];
  signature?: SignatureInfo | null;
  /** Extra line under the signature, e.g. the agreement wording. */
  signatureNote?: string;
}

/* ───────────────────────── Text encoding ─────────────────────────
 * The built-in Helvetica only knows the Windows-1252 character set. Swap the
 * common extras for close matches and drop anything else, so one odd
 * character (an emoji in a referee's answer) can't break a download.
 */
const SWAPS: Record<string, string> = {
  "→": "->", "←": "<-", "✓": "Yes", "✔": "Yes", "✗": "No",
  "≤": "<=", "≥": ">=", "−": "-", " ": " ", " ": " ",
  "​": "", "﻿": "", "‑": "-", "‐": "-", "′": "'", "″": '"',
};

function encodable(font: PDFFont, cache: Map<string, boolean>, ch: string): boolean {
  let ok = cache.get(ch);
  if (ok === undefined) {
    try {
      font.encodeText(ch);
      ok = true;
    } catch {
      ok = false;
    }
    cache.set(ch, ok);
  }
  return ok;
}

function cleanText(font: PDFFont, cache: Map<string, boolean>, s: string): string {
  let out = "";
  for (const ch of s.replace(/[\t\r\n]+/g, " ")) {
    const swap = SWAPS[ch];
    if (swap !== undefined) out += swap;
    else if (encodable(font, cache, ch)) out += ch;
  }
  return out;
}

/* ───────────────────────── HTML → blocks ───────────────────────── */

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", pound: "£",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
  ndash: "–", mdash: "—", hellip: "…", bull: "•", euro: "€",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/**
 * Convert sanitised HTML (see `sanitizeHtml`) into blocks. Only formatting
 * tags matter here; tables become one line per row.
 */
export function htmlToBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  let runs: Run[] = [];
  let bold = 0;
  let italic = 0;
  let current: "paragraph" | "heading" | "bullet" = "paragraph";
  const lists: { ordered: boolean; n: number }[] = [];
  let marker = "•";

  const flush = (lineBreak = false) => {
    const text = runs.map((r) => r.text).join("").replace(/\s+/g, " ").trim();
    if (text) {
      if (current === "heading") blocks.push({ type: "heading", text });
      else if (current === "bullet") blocks.push({ type: "bullet", runs: trimRuns(runs), marker });
      else blocks.push({ type: "paragraph", runs: trimRuns(runs), tight: lineBreak });
    }
    runs = [];
    // A <br> keeps going in the same kind of block; a new tag starts a paragraph.
    if (!lineBreak || current === "heading") current = "paragraph";
  };

  const re = /<(\/?)([a-z][a-z0-9]*)[^>]*>|([^<]+)/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const [, closing, rawTag, text] = m;
    if (text !== undefined) {
      const t = decodeEntities(text);
      if (t) runs.push({ text: t, bold: bold > 0, italic: italic > 0 });
      continue;
    }
    const tag = rawTag!.toLowerCase();
    if (tag === "strong" || tag === "b") bold += closing ? -1 : 1;
    else if (tag === "em" || tag === "i") italic += closing ? -1 : 1;
    else if (tag === "br") flush(true);
    else if (/^h[1-6]$/.test(tag)) {
      flush();
      if (!closing) current = "heading";
    } else if (tag === "p" || tag === "div" || tag === "blockquote" || tag === "tr") {
      flush();
    } else if (tag === "td" || tag === "th") {
      if (closing) runs.push({ text: "   " });
    } else if (tag === "ul" || tag === "ol") {
      flush();
      if (closing) lists.pop();
      else lists.push({ ordered: tag === "ol", n: 0 });
    } else if (tag === "li") {
      flush();
      if (!closing) {
        const list = lists[lists.length - 1];
        if (list?.ordered) {
          list.n += 1;
          marker = `${list.n}.`;
        } else marker = "•";
        current = "bullet";
      }
    } else if (tag === "hr") {
      flush();
      blocks.push({ type: "rule" });
    }
    bold = Math.max(0, bold);
    italic = Math.max(0, italic);
  }
  flush();
  return blocks;
}

function trimRuns(runs: Run[]): Run[] {
  const out = runs.map((r) => ({ ...r, text: r.text.replace(/\s+/g, " ") }));
  if (out[0]) out[0].text = out[0].text.trimStart();
  const last = out[out.length - 1];
  if (last) last.text = last.text.trimEnd();
  return out.filter((r) => r.text);
}

/* ───────────────────────── Layout ───────────────────────── */

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN = 56;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BODY = 10.5;
const LEAD = 15;

const PURPLE = rgb(0x48 / 255, 0x06 / 255, 0x5a / 255);
const PINK = rgb(0xb3 / 255, 0x00 / 255, 0x69 / 255);
const INK = rgb(0.13, 0.11, 0.15);
const MUTED = rgb(0.38, 0.35, 0.4);
const LINE = rgb(0.85, 0.82, 0.87);

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  boldItalic: PDFFont;
}

function pickFont(f: Fonts, r: Run): PDFFont {
  if (r.bold && r.italic) return f.boldItalic;
  if (r.bold) return f.bold;
  if (r.italic) return f.italic;
  return f.regular;
}

export async function renderPdf(input: PdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(input.title);
  doc.setAuthor("PossAbilities CIC");
  doc.setCreator("PossAbilities Onboarding");
  doc.setProducer("PossAbilities Onboarding");

  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    boldItalic: await doc.embedFont(StandardFonts.HelveticaBoldOblique),
  };
  const cache = new Map<string, boolean>();
  const clean = (s: string) => cleanText(fonts.regular, cache, s);

  let page: PDFPage = doc.addPage([PAGE_W, PAGE_H]);
  let y = 0;

  const header = (first: boolean) => {
    const top = PAGE_H - MARGIN;
    page.drawText("Poss", { x: MARGIN, y: top - 14, size: 16, font: fonts.bold, color: PINK });
    page.drawText("Abilities", {
      x: MARGIN + fonts.bold.widthOfTextAtSize("Poss", 16),
      y: top - 14,
      size: 16,
      font: fonts.bold,
      color: PURPLE,
    });
    y = top - 30;
    if (first) {
      y -= 14;
      for (const line of wrapPlain(clean(input.title), fonts.bold, 20, CONTENT_W)) {
        page.drawText(line, { x: MARGIN, y, size: 20, font: fonts.bold, color: PURPLE });
        y -= 25;
      }
      if (input.subtitle) {
        for (const line of wrapPlain(clean(input.subtitle), fonts.regular, 10.5, CONTENT_W)) {
          page.drawText(line, { x: MARGIN, y, size: 10.5, font: fonts.regular, color: MUTED });
          y -= 14;
        }
      }
      y -= 4;
      page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 1.5, color: PINK });
      y -= 22;
    } else {
      y -= 10;
    }
  };

  const ensure = (h: number) => {
    if (y - h < MARGIN + 30) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      header(false);
    }
  };

  header(true);

  /** Draw mixed bold/italic runs wrapped to `width`, starting at x. */
  const drawRuns = (runs: Run[], x: number, width: number, size = BODY, color = INK) => {
    type Word = { text: string; font: PDFFont; space: boolean };
    const words: Word[] = [];
    for (const r of runs) {
      const font = pickFont(fonts, r);
      const parts = clean(r.text).split(/(\s+)/);
      for (const p of parts) {
        if (!p) continue;
        if (/^\s+$/.test(p)) {
          if (words.length) words[words.length - 1]!.space = true;
        } else words.push({ text: p, font, space: false });
      }
    }
    let line: Word[] = [];
    let lineW = 0;
    const flushLine = () => {
      ensure(LEAD);
      let cx = x;
      for (const w of line) {
        page.drawText(w.text, { x: cx, y, size, font: w.font, color });
        cx += w.font.widthOfTextAtSize(w.text, size) + (w.space ? w.font.widthOfTextAtSize(" ", size) : 0);
      }
      y -= LEAD;
      line = [];
      lineW = 0;
    };
    for (const w of words) {
      const ww = w.font.widthOfTextAtSize(w.text, size);
      const prev = line[line.length - 1];
      const gap = prev?.space ? prev.font.widthOfTextAtSize(" ", size) : 0;
      if (line.length && lineW + gap + ww > width) flushLine();
      // A single word wider than the line (a long URL): hard-split it.
      if (!line.length && ww > width) {
        let chunk = "";
        for (const ch of w.text) {
          if (w.font.widthOfTextAtSize(chunk + ch, size) > width) {
            line = [{ text: chunk, font: w.font, space: false }];
            flushLine();
            chunk = "";
          }
          chunk += ch;
        }
        line = [{ ...w, text: chunk }];
        lineW = w.font.widthOfTextAtSize(chunk, size);
        continue;
      }
      lineW += (line.length ? gap : 0) + ww;
      line.push(w);
    }
    if (line.length) flushLine();
  };

  let prev: Block["type"] | null = null;
  for (const b of input.blocks) {
    if (prev === "bullet" && b.type !== "bullet") y -= 6;
    prev = b.type;
    switch (b.type) {
      case "heading":
        ensure(40);
        y -= 4;
        for (const line of wrapPlain(clean(b.text), fonts.bold, 12.5, CONTENT_W)) {
          page.drawText(line, { x: MARGIN, y, size: 12.5, font: fonts.bold, color: PURPLE });
          y -= 17;
        }
        y -= 2;
        break;
      case "paragraph":
        drawRuns(b.runs, MARGIN, CONTENT_W);
        if (!b.tight) y -= 6;
        break;
      case "bullet": {
        ensure(LEAD);
        page.drawText(clean(b.marker), { x: MARGIN + 6, y, size: BODY, font: fonts.regular, color: PINK });
        drawRuns(b.runs, MARGIN + 22, CONTENT_W - 22);
        y -= 2;
        break;
      }
      case "field":
        ensure(LEAD * 2);
        page.drawText(clean(b.label).toUpperCase(), { x: MARGIN, y, size: 8, font: fonts.bold, color: MUTED });
        y -= 12;
        drawRuns([{ text: b.value.trim() || "-" }], MARGIN, CONTENT_W);
        y -= 6;
        break;
      case "rule":
        ensure(16);
        page.drawLine({ start: { x: MARGIN, y: y + 4 }, end: { x: PAGE_W - MARGIN, y: y + 4 }, thickness: 0.75, color: LINE });
        y -= 12;
        break;
      case "spacer":
        y -= b.size ?? 10;
        break;
    }
  }

  /* ── Signature ── */
  if (input.signature) {
    const sig = input.signature;
    let img: Awaited<ReturnType<PDFDocument["embedPng"]>> | null = null;
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(sig.signatureData ?? "");
    if (m) {
      try {
        img = await doc.embedPng(Buffer.from(m[1]!, "base64"));
      } catch {
        img = null; // a damaged image shouldn't stop the download
      }
    }
    const imgH = img ? 56 : 0;
    ensure(imgH + 110);
    y -= 10;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.75, color: LINE });
    y -= 20;
    page.drawText("SIGNED ELECTRONICALLY", { x: MARGIN, y, size: 8, font: fonts.bold, color: PINK });
    y -= 8;
    if (img) {
      const scale = imgH / img.height;
      const w = Math.min(img.width * scale, 240);
      const h = (w / img.width) * img.height;
      page.drawImage(img, { x: MARGIN, y: y - h, width: w, height: h });
      y -= h + 6;
    }
    y -= 10;
    page.drawText(clean(sig.signedName), { x: MARGIN, y, size: 12, font: fonts.bold, color: INK });
    y -= 15;
    page.drawText(clean(`Signed on ${formatUkDateTime(sig.signedAt)} (UK time)`), {
      x: MARGIN,
      y,
      size: 9.5,
      font: fonts.regular,
      color: MUTED,
    });
    y -= 14;
    if (input.signatureNote) drawRuns([{ text: input.signatureNote, italic: true }], MARGIN, CONTENT_W, 9, MUTED);
  }

  /* ── Footer on every page ── */
  const pages = doc.getPages();
  const generated = `Downloaded ${formatUkDateTime(new Date().toISOString())}`;
  pages.forEach((p, i) => {
    const left = clean(`${input.person} · ${input.title}`);
    const right = `Page ${i + 1} of ${pages.length}`;
    p.drawLine({ start: { x: MARGIN, y: MARGIN }, end: { x: PAGE_W - MARGIN, y: MARGIN }, thickness: 0.5, color: LINE });
    const maxLeft = CONTENT_W - 80;
    let l = left;
    while (l.length > 4 && fonts.regular.widthOfTextAtSize(l, 8) > maxLeft) l = `${l.slice(0, -2)}…`;
    p.drawText(l, { x: MARGIN, y: MARGIN - 14, size: 8, font: fonts.regular, color: MUTED });
    p.drawText(right, {
      x: PAGE_W - MARGIN - fonts.regular.widthOfTextAtSize(right, 8),
      y: MARGIN - 14,
      size: 8,
      font: fonts.regular,
      color: MUTED,
    });
    p.drawText(clean(`PossAbilities CIC · ${generated}`), { x: MARGIN, y: MARGIN - 25, size: 7, font: fonts.regular, color: MUTED });
  });

  return doc.save();
}

function wrapPlain(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && font.widthOfTextAtSize(next, size) > width) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export function formatUkDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-GB", {
    timeZone: "Europe/London",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
