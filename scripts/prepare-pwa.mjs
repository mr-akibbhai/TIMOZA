import { readFile, writeFile, readdir } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";
const dist = "apps/web/dist";
function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type);
  const l = Buffer.alloc(4);
  l.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([l, t, data, crc]);
}
for (const size of [192, 256, 512]) {
  const pixels = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * (size * 4 + 1) + 1 + x * 4;
      const a = x / size,
        b = y / size;
      const ink =
        (a > 0.25 && a < 0.75 && b > 0.24 && b < 0.39) ||
        (a > 0.42 && a < 0.58 && b >= 0.39 && b < 0.79) ||
        Math.hypot(a - 0.75, b - 0.75) < 0.055;
      const c = ink ? [23, 61, 49] : [165, 237, 207];
      pixels.set([...c, 255], i);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  await writeFile(
    `${dist}/icon-${size}.png`,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(pixels)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}
const icon = await readFile(`${dist}/icon-256.png`);
const icoHeader = Buffer.alloc(22);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(1, 4);
icoHeader.writeUInt16LE(1, 10);
icoHeader.writeUInt16LE(32, 12);
icoHeader.writeUInt32LE(icon.length, 14);
icoHeader.writeUInt32LE(22, 18);
await writeFile(`${dist}/icon.ico`, Buffer.concat([icoHeader, icon]));
const assets = (await readdir(`${dist}/assets`)).map((n) => `./assets/${n}`);
const precache = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  ...assets,
];
const template = await readFile("apps/web/src/sw-template.js", "utf8");
const cacheDigest=createHash('sha256').update(template);
for(const path of [...new Set(precache.map(path=>path==='./'?'index.html':path.slice(2)))]){
  cacheDigest.update(path).update(await readFile(`${dist}/${path}`));
}
const hash=cacheDigest.digest('hex').slice(0,12);
await writeFile(
  `${dist}/sw.js`,
  `const CACHE='timoza-${hash}';const PRECACHE=${JSON.stringify(precache)};\n${template}`,
);
console.log("PWA icons and revisioned offline cache generated.");
