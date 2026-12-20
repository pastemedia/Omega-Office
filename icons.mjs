import sharp from "sharp";
import fs from "node:fs";
const colors = [
  ["#68dfff", "#0875fa", "#1546c5"],
  ["#89f7ab", "#18c96a", "#008552"],
  ["#ffdb72", "#ff8b21", "#f44c16"],
  ["#eea8ff", "#a450fb", "#6420d4"],
];
const art = [
  '<path d="M28 33h33M28 43h25M28 53h17" stroke="#449aff" stroke-width="4" stroke-linecap="round"/><g transform="rotate(39 60 57)"><path d="M53 33q7-8 14 0v45l-7 12-7-12" fill="url(#g2)"/><path d="M53 39h14M53 75h14" stroke="white" stroke-width="3"/></g>',
  '<path d="M25 31H75M25 44H75M25 57H75M40 22V73M56 22V73" stroke="#a7e9be" stroke-width="2"/><g fill="url(#g1)" stroke="white" stroke-width="1.5"><rect x="32" y="57" width="14" height="26" rx="4"/><rect x="49" y="45" width="14" height="38" rx="4"/><rect x="66" y="32" width="14" height="51" rx="4"/></g>',
  '<path d="M50 70v10m-15 0h30" stroke="white" stroke-width="5" stroke-linecap="round"/><path fill="url(#g2)" d="M48 30a18 18 0 1 0 18 18H48Z"/><path fill="#ffbd38" d="M51 27v18h18a18 18 0 0 0-18-18"/>',
  '<rect x="24" y="31" width="60" height="45" rx="9" fill="url(#g3)" stroke="white" stroke-width="2"/><path d="M46 43Q46 40 49 41L68 52Q71 54 68 56L49 67Q46 68 46 65" fill="white"/>',
];
for (const [i, name] of [
  "Office",
  "Writer",
  "Sheets",
  "Slides",
  "Video",
].entries()) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="1024" height="1024"><defs>${[...colors, ["#fff", "#f6f9ff", "#dae3f0"]].map(([a, b, c], k) => `<linearGradient id="g${k}" x2=".25" y2="1"><stop stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`).join("")}</defs><rect x="2" y="2" width="96" height="96" rx="23" fill="url(#g${i ? i - 1 : 4})"/><rect x="3" y="3" width="94" height="94" rx="22" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width="2"/><path d="M6 28Q6 6 28 6H72Q94 6 94 28V32Q61 23 6 57Z" fill="#fff" opacity=".14"/>${i ? `<rect x="${i > 2 ? 16 : 19}" y="${i > 2 ? 21 : 15}" width="${i > 2 ? 68 : 55}" height="${i > 2 ? 47 : 63}" fill="white" rx="7" opacity=".96"/>${art[i - 1]}` : [0, 1, 2, 3].map((k) => `<g transform="rotate(${90 * k} 50 50)"><path fill="url(#g${k})" fill-opacity=".94" d="M50 50L15 47Q10 46 13 39L23 16Q25 11 31 15L58 31Z"/><path d="M50 50L34 38L58 31Z" fill="white" opacity=".32"/></g>`).join("")}</svg>`;
  const base = "public/icons/" + name;
  fs.writeFileSync(base + ".svg", svg);
  const images = [];
  for (const s of [16, 24, 32, 48, 64, 128, 256, 512, 1024]) {
    const data = await sharp(Buffer.from(svg)).resize(s).png().toBuffer();
    fs.writeFileSync(base + s + ".png", data);
    if (s <= 256) images.push(data);
  }
  const head = Buffer.alloc(6 + images.length * 16);
  head[2] = 1;
  head[4] = images.length;
  let offset = head.length;
  images.forEach((data, j) => {
    const p = 6 + 16 * j;
    head[p] = head[p + 1] = [16, 24, 32, 48, 64, 128, 0][j];
    head[p + 4] = 1;
    head[p + 6] = 32;
    head.writeUInt32LE(data.length, p + 8);
    head.writeUInt32LE(offset, p + 12);
    offset += data.length;
  });
  fs.writeFileSync(base + ".ico", Buffer.concat([head, ...images]));
}
