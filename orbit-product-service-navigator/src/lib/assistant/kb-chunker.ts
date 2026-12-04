// Splits a knowledge-base Markdown file (knowledge/**/*.md) into chunks for indexing.
// Pure functions only: no I/O, runs anywhere.

export type KbSource = "system" | "tmf";

export type KbDoc = {
  id: string;
  title: string;
  source: KbSource;
  version: number;
  body: string;
};

export type KbChunk = {
  id: string;
  docId: string;
  docTitle: string;
  section: string;
  source: KbSource;
  docVersion: number;
  /** Text that is embedded and shown to the model. Starts with "<doc title> > <section>". */
  content: string;
};

/** Sections longer than this are split at paragraph boundaries (~800 tokens). */
const MAX_CHARS = 3200;
/** Text before the first "##" becomes an "Introduction" chunk only if it has at least this many words. */
const MIN_INTRO_WORDS = 25;

export function parseKbDoc(raw: string, path: string): KbDoc {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) throw new Error(`${path}: missing frontmatter`);
  const meta: Record<string, string> = {};
  for (const line of (m[1] ?? "").split(/\r?\n/)) {
    const kv = /^([a-z_]+):\s*(.*?)\s*(#.*)?$/.exec(line.trim());
    if (kv?.[1]) meta[kv[1]] = (kv[2] ?? "").replace(/^["']|["']$/g, "");
  }
  const id = meta["id"];
  const title = meta["title"];
  const source = meta["source"];
  const version = Number(meta["version"] ?? "1");
  if (!id || !/^[a-z0-9-]+$/.test(id)) throw new Error(`${path}: invalid or missing id`);
  if (!title) throw new Error(`${path}: missing title`);
  if (source !== "system" && source !== "tmf")
    throw new Error(`${path}: source must be system or tmf`);
  if (!Number.isInteger(version) || version < 1)
    throw new Error(`${path}: version must be a positive integer`);
  return { id, title, source, version, body: m[2] ?? "" };
}

export function chunkKbDoc(doc: KbDoc): KbChunk[] {
  const sections: { title: string; text: string }[] = [];
  let current = { title: "Introduction", text: "" };
  for (const line of doc.body.split(/\r?\n/)) {
    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2?.[1]) {
      sections.push(current);
      current = { title: h2[1], text: "" };
    } else if (!/^#\s/.test(line)) {
      current.text += `${line}\n`;
    }
  }
  sections.push(current);

  const chunks: KbChunk[] = [];
  const usedSlugs = new Map<string, number>();
  for (const [i, s] of sections.entries()) {
    const text = s.text.trim();
    if (!text) continue;
    if (i === 0 && wordCount(text) < MIN_INTRO_WORDS) continue;

    const base = slug(s.title) || "section";
    const seen = usedSlugs.get(base) ?? 0;
    usedSlugs.set(base, seen + 1);
    const sectionSlug = seen ? `${base}-${seen + 1}` : base;

    const parts = splitText(text, MAX_CHARS);
    parts.forEach((part, p) => {
      chunks.push({
        id: `${doc.id}#${sectionSlug}${parts.length > 1 ? `-p${p + 1}` : ""}`,
        docId: doc.id,
        docTitle: doc.title,
        section: s.title,
        source: doc.source,
        docVersion: doc.version,
        content: `${doc.title} > ${s.title}\n\n${part}`,
      });
    });
  }
  return chunks;
}

function splitText(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let buf = "";
  for (const para of text.split(/\n{2,}/)) {
    if (buf && buf.length + para.length + 2 > max) {
      parts.push(buf.trim());
      buf = "";
    }
    buf += `${para}\n\n`;
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts;
}

function slug(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function wordCount(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
