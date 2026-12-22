// A small tar (USTAR) reader/writer for the data-exchange archive. The archive mirrors the layout of
// a GetDone local backup (docs/local/backup.md) — a `backup.json` manifest, the data file, and a
// `files/` entry — but carries business data, not a database a restore would put in place. Only the
// handful of features we need are supported: regular files and directories, with UTF-8 names.

interface Entry {
  name: string;
  data: Uint8Array;
  dir: boolean;
}

/** Builds a USTAR archive from the entries, in order. */
export function tar(entries: Entry[]): Uint8Array {
  const blocks: Uint8Array[] = [];
  for (const e of entries) {
    const header = headerFor(e);
    blocks.push(header);
    if (!e.dir && e.data.length) {
      blocks.push(e.data);
      const pad = (512 - (e.data.length % 512)) % 512;
      if (pad) blocks.push(new Uint8Array(pad));
    }
  }
  blocks.push(new Uint8Array(1024)); // two zero blocks end the archive
  const total = blocks.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const b of blocks) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

function headerFor(e: Entry): Uint8Array {
  const h = new Uint8Array(512);
  const write = (offset: number, text: string) => {
    const bytes = new TextEncoder().encode(text);
    h.set(bytes.subarray(0, 512 - offset), offset);
  };
  write(0, e.name);
  write(100, "0000644\0"); // mode
  write(108, "0000000\0"); // uid
  write(116, "0000000\0"); // gid
  const size = e.dir ? 0 : e.data.length;
  write(124, `${size.toString(8).padStart(11, "0")}\0`);
  write(136, "00000000000\0"); // mtime
  h[148] = 0x20; // checksum placeholder: space, as the format asks
  h[156] = e.dir ? "5".charCodeAt(0) : "0".charCodeAt(0); // typeflag
  write(257, "ustar\0"); // magic
  write(263, "00"); // version
  let sum = 0;
  for (const b of h) sum += b;
  write(148, `${sum.toString(8).padStart(6, "0")}\0 `);
  return h;
}

/** Reads a tar, returning its file entries. Throws on a malformed archive. */
export function untar(bytes: Uint8Array): Entry[] {
  const out: Entry[] = [];
  let at = 0;
  while (at + 512 <= bytes.length) {
    const header = bytes.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const name = cstr(header, 0, 100);
    if (!name) break;
    const size = octal(cstr(header, 124, 12));
    const type = String.fromCharCode(header[156]);
    const prefix = cstr(header, 345, 155);
    const full = prefix ? `${prefix}/${name}` : name;
    at += 512;
    const data = bytes.subarray(at, at + size);
    if (!Number.isFinite(size) || at + size > bytes.length) throw new Error("bad tar");
    out.push({ name: full.replace(/\/+$/, ""), data, dir: type === "5" || full.endsWith("/") });
    at += size + (512 - (size % 512)) % 512;
  }
  return out;
}

function cstr(bytes: Uint8Array, offset: number, length: number): string {
  let end = offset;
  while (end < offset + length && bytes[end] !== 0) end++;
  return new TextDecoder().decode(bytes.subarray(offset, end));
}

function octal(text: string): number {
  const n = Number.parseInt(text.replace(/\0/g, "").trim(), 8);
  return Number.isNaN(n) ? Number.NaN : n;
}

/** The bytes of a file entry by name (without a trailing slash). */
export function file(entries: Entry[], name: string): Uint8Array | undefined {
  return entries.find((e) => !e.dir && e.name === name)?.data;
}
