/** Generiše PWA ikonice (bez spoljnih alata). */
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const sizes = [192, 512];
await mkdir("public/icons", { recursive: true });

for (const size of sizes) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
    <rect width="512" height="512" rx="96" fill="#1e40af"/>
    <path d="M96 120h120c26 0 40 14 40 40v232c0-26-14-40-40-40H96z" fill="#ffffff"/>
    <path d="M416 120H296c-26 0-40 14-40 40v232c0-26 14-40 40-40h120z" fill="#f59e0b"/>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(`public/icons/icon-${size}.png`);
  console.log(`✓ icon-${size}.png`);
}
