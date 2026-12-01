#!/usr/bin/env node
/**
 * enforce_images.mjs
 * 이미지 없는 글 → draft:true 강제 처리 (빌드 전 최종 방어선)
 * 이미지 기준: static/images/{slug}-thumb.webp 또는 Page Bundle에 *-thumb.webp
 * 60KB 미만은 불량 이미지로 간주
 */

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const POSTS = path.join(ROOT, 'content', 'posts');
const STATIC_IMAGES = path.join(ROOT, 'static', 'images');
const MIN_KB = 60;

const SECTIONS = [
  'latest-tech','economy','society','humanities','entertainment',
  'japan-trends','health','it-devices','kr-realestate',
  'world-travel','sports','us-trends','trending-picks'
];

function hasValidImage(slug, postDir) {
  const checks = [
    path.join(STATIC_IMAGES, `${slug}-thumb.webp`),
    path.join(postDir, `${slug}-thumb.webp`),
    path.join(postDir, 'thumb.webp'),
  ];
  for (const p of checks) {
    if (fs.existsSync(p) && fs.statSync(p).size >= MIN_KB * 1024) return true;
  }
  // cover.image 절대경로로 지정된 경우
  const mdPath = path.join(postDir, 'index.md');
  if (fs.existsSync(mdPath)) {
    const md = fs.readFileSync(mdPath, 'utf8');
    const m = md.match(/^\s*image:\s*["']?\/images\/([^"'\s]+)["']?\s*$/m);
    if (m) {
      const imgPath = path.join(STATIC_IMAGES, m[1]);
      if (fs.existsSync(imgPath) && fs.statSync(imgPath).size >= MIN_KB * 1024) return true;
    }
  }
  return false;
}

function setDraft(mdPath) {
  let md = fs.readFileSync(mdPath, 'utf8');
  if (/^draft:\s*true/m.test(md)) return false;
  md = md.replace(/^draft:\s*false/m, 'draft: true');
  if (!/^draft:/m.test(md)) {
    md = md.replace(/^---\n/, '---\ndraft: true\n');
  }
  fs.writeFileSync(mdPath, md);
  return true;
}

let drafted = 0;
let ok = 0;

for (const sec of SECTIONS) {
  const dir = path.join(POSTS, sec);
  if (!fs.existsSync(dir)) continue;
  for (const slug of fs.readdirSync(dir)) {
    const postDir = path.join(dir, slug);
    if (!fs.statSync(postDir).isDirectory()) continue;
    const mdPath = path.join(postDir, 'index.md');
    if (!fs.existsSync(mdPath)) continue;

    if (hasValidImage(slug, postDir)) {
      ok++;
    } else {
      const changed = setDraft(mdPath);
      if (changed) {
        console.log(`⛔ 이미지 없음 → draft:true: [${sec}] ${slug}`);
        drafted++;
      }
    }
  }
}

console.log(`\n✅ 이미지 정상: ${ok}개 | ⛔ draft 처리: ${drafted}개`);
if (drafted > 0) {
  console.log('⚠️  이미지 없는 글이 draft 처리되었습니다. 이미지를 추가해야 발행됩니다.');
  process.exit(0);
}
