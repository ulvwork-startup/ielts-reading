// Generates the PWA icons (public/icons/*.png) without image libraries: an open book on the app's accent colour.
// Usage: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const ACCENT = [0x1f, 0x4e, 0x79];
const PAGE = [0xff, 0xff, 0xff];
const LINE = [0xc9, 0xd7, 0xe6];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

/** Draws the icon. `inset` keeps the book inside the safe zone for maskable icons. */
function icon(size, { rounded, inset }) {
  const px = (x, y) => {
    const u = x / size;
    const v = y / size;
    // Rounded square background (transparent corners) for the normal icon; full bleed for maskable.
    if (rounded) {
      const r = 0.22;
      const cx = Math.min(Math.max(u, r), 1 - r);
      const cy = Math.min(Math.max(v, r), 1 - r);
      if ((u - cx) ** 2 + (v - cy) ** 2 > r * r) return null;
    }
    // Book: two pages, scaled into the inner area.
    const s = (t) => (t - inset) / (1 - 2 * inset);
    const bu = s(u);
    const bv = s(v);
    const inBook = bu > 0.16 && bu < 0.84 && bv > 0.26 && bv < 0.76;
    if (inBook) {
      // Pages droop slightly towards the spine.
      const spine = Math.abs(bu - 0.5);
      const top = 0.26 + (0.5 - spine) * 0.08;
      if (bv < top) return ACCENT;
      if (spine < 0.012) return ACCENT;
      // Text lines on each page.
      const lineRow = (bv - 0.36) / 0.075;
      if (bv > 0.34 && bv < 0.7 && Math.abs(lineRow - Math.round(lineRow)) < 0.12 && spine > 0.06 && spine < 0.29) return LINE;
      return PAGE;
    }
    return ACCENT;
  };
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const c = px(x + 0.5, y + 0.5);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      if (c) {
        raw[o] = c[0];
        raw[o + 1] = c[1];
        raw[o + 2] = c[2];
        raw[o + 3] = 255;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

mkdirSync("public/icons", { recursive: true });
writeFileSync("public/icons/icon-192.png", icon(192, { rounded: true, inset: 0 }));
writeFileSync("public/icons/icon-512.png", icon(512, { rounded: true, inset: 0 }));
writeFileSync("public/icons/icon-maskable-512.png", icon(512, { rounded: false, inset: 0.12 }));
writeFileSync("public/icons/apple-touch-icon.png", icon(180, { rounded: false, inset: 0.06 }));
console.log("Wrote public/icons/icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png");
