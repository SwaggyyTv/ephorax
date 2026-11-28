// Icone della PWA (02 Target iPhone): quadrato nero con la E bianca, come il logo di M-01.
// Si rigenerano con `node scripts/icons.mjs`; i PNG stanno in public/icons. Colori: token ink / on-ink.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const INK = [0x1d, 0x1d, 0x1f];
const ON = [0xff, 0xff, 0xff];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function png(size) {
  // E: asta verticale + tre barre, in proporzione al lato
  const u = size / 16;
  const inE = (x, y) => {
    const X = x / u, Y = y / u;
    if (X < 5 || X >= 11 || Y < 4 || Y >= 12) return false;
    if (X < 6.6) return true; // asta
    return (Y < 5.5) || (Y >= 7.25 && Y < 8.75 && X < 10.2) || (Y >= 10.5);
  };
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const p = inE(x, y) ? ON : INK;
      p.forEach((v, i) => (raw[y * (size * 3 + 1) + 1 + x * 3 + i] = v));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

for (const s of [180, 192, 512]) writeFileSync(new URL(`../public/icons/icon-${s}.png`, import.meta.url), png(s));
console.log('icone scritte');
