import { createWriteStream } from "fs";
import { pipeline } from "stream/promises";
import fetch from "node-fetch";
import sharp from "sharp";
import { readFileSync, writeFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const SLUG = "wireless-mini-projector-top3-2026";
const FOLDER = path.join(ROOT, "content/posts/trending-picks", SLUG);

const files = [
  { name: `${SLUG}-thumb.webp`, prompt: "wireless mini projector home cinema living room dark cozy evening light beam wall" },
  { name: `${SLUG}-01.webp`,    prompt: "portable projector movie night bedroom ceiling projection modern interior" },
  { name: `${SLUG}-02.webp`,    prompt: "mini projector comparison three models technology product display" },
];

async function downloadAndConvert(prompt, seed, destPath) {
  const enc = encodeURIComponent(prompt);
  const url = `https://image.pollinations.ai/prompt/${enc}?width=1280&height=720&model=flux&nologo=true&enhance=false&seed=${seed}`;
  console.log(`Downloading: ${path.basename(destPath)}`);

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { timeout: 60000 });
      if (!res.ok) {
        console.log(`  Attempt ${attempt}: HTTP ${res.status}, retrying...`);
        await new Promise(r => setTimeout(r, 15000));
        continue;
      }
      const buffer = await res.buffer();
      // sharp로 PNG 경유해서 클린 WebP로 재인코딩 (libvips 호환)
      const webp = await sharp(buffer)
        .resize(1280, 720, { fit: "cover" })
        .webp({ quality: 85 })
        .toBuffer();
      writeFileSync(destPath, webp);
      console.log(`  OK: ${webp.length} bytes`);
      return true;
    } catch (e) {
      console.log(`  Attempt ${attempt} error: ${e.message}`);
      if (attempt < 3) await new Promise(r => setTimeout(r, 10000));
    }
  }
  return false;
}

(async () => {
  for (let i = 0; i < files.length; i++) {
    const { name, prompt } = files[i];
    const dest = path.join(FOLDER, name);
    const seed = 7700 + i;
    await downloadAndConvert(prompt, seed, dest);
    if (i < files.length - 1) await new Promise(r => setTimeout(r, 5000));
  }

  console.log("\nCommitting and pushing...");
  execSync("git add content/posts/trending-picks/wireless-mini-projector-top3-2026/", { cwd: ROOT, stdio: "inherit" });
  execSync(`git commit -m "fix: regenerate projector images (libvips-safe webp)"`, { cwd: ROOT, stdio: "inherit" });
  execSync("git push", { cwd: ROOT, stdio: "inherit" });
  console.log("Done!");
})();
