#!/usr/bin/env node
/**
 * fix_missing_v6.mjs — 5개 잔여 포스팅 (별 아이콘 회피용 수동 프롬프트)
 * apple-october-28 / huawei-harmonyos / next-gen-it-devices / hybrid-humidifier / wireless-lumbar
 */

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT, '.env') });

const MIN_OUTPUT_KB = 60;

const TARGETS = [
  {
    slug: 'apple-october-28-event-touch-macbook-leak-2026',
    section: 'it-devices',
    p1: 'thin modern laptop open on white desk bathed in warm daylight, no brand logos, clean workspace, 16:9',
    p2: 'hand touching a slim laptop screen showing abstract light patterns, close-up, no text, 16:9',
    p3: 'three sleek laptops arranged on white surface, tech comparison, no logos, studio light, 16:9',
  },
  {
    slug: 'huawei-harmonyos-100-million-devices-2026',
    section: 'it-devices',
    p1: 'multiple connected devices smartphone tablet laptop on clean white surface, ecosystem concept, no logos, 16:9',
    p2: 'abstract glowing network of circles representing connected devices, dark background, blue tones, no text, 16:9',
    p3: 'smartphone displaying colorful abstract interface on dark background, tech concept, no brand logos, 16:9',
  },
  {
    slug: 'next-gen-it-devices-trends-2026',
    section: 'it-devices',
    p1: 'futuristic tech devices on a clean white table, soft ambient studio light, no logos, 16:9',
    p2: 'abstract glowing circuit board pattern, dark background, blue and green hues, no text, 16:9',
    p3: 'minimal product lineup of three gadgets side by side, clean white backdrop, 16:9',
  },
  {
    slug: 'hybrid-humidifier-top3-2026',
    section: 'trending-picks',
    p1: 'white cylindrical home humidifier on wooden shelf with indoor plants, cozy interior, no text, 16:9',
    p2: 'three white home humidifiers on clean white surface, product comparison, no logos, studio light, 16:9',
    p3: 'fine water mist rising from a small appliance on a wooden table, macro close-up, soft light, 16:9',
  },
  {
    slug: 'wireless-heated-lumbar-massager-top3-2026',
    section: 'trending-picks',
    p1: 'ergonomic back support cushion on office chair, comfortable workspace, no text, 16:9',
    p2: 'three massage belt products on white surface, product comparison, no logos, clean background, 16:9',
    p3: 'abstract warm red and orange glow concept representing heat therapy, minimal, no text, 16:9',
  },
];

async function tryGenerate(session, t, destPaths) {
  const { sharp } = session._deps;

  await session.newConversation();

  await session.useImageMaker(
    `이미지 3장 생성:\n\n[1] ${t.p1}\n\n[2] ${t.p2}\n\n[3] ${t.p3}\n\n규칙: 텍스트·로고 없음, 얼굴 클로즈업 없음, 16:9 가로`
  );

  const buffers = await session.extractImagesFromLastResponse(1, 25000);
  if (buffers.length === 0) return 0;

  console.log(`  📊 raw 버퍼: ${buffers.length}장, 최대 ${Math.round(Math.max(...buffers.map(b => b.length)) / 1024)}KB`);

  const sorted = [...buffers].sort((a, b) => b.length - a.length);
  let savedCount = 0;

  const needFix = [
    { buf: sorted[0], dest: destPaths[0] },
    { buf: sorted[1], dest: destPaths[1] },
    { buf: sorted[2], dest: destPaths[2] },
  ].filter(({ buf, dest }) => buf != null && !(fs.existsSync(dest) && fs.statSync(dest).size >= MIN_OUTPUT_KB * 1024));

  for (const { buf, dest } of needFix) {
    try {
      await sharp(buf)
        .resize(1280, 720, { fit: 'cover', position: 'centre' })
        .webp({ quality: 90, effort: 6 })
        .toFile(dest);
      const kb = Math.round(fs.statSync(dest).size / 1024);
      if (fs.statSync(dest).size < MIN_OUTPUT_KB * 1024) {
        fs.unlinkSync(dest);
        console.warn(`  🗑️  ${path.basename(dest)} (${kb}KB) — 별 아이콘`);
      } else {
        console.log(`  💾 ${path.basename(dest)} (${kb}KB)`);
        savedCount++;
      }
    } catch (err) {
      console.warn(`  ⚠️  저장 실패: ${err.message}`);
    }
  }
  return savedCount;
}

async function main() {
  const { GeminiSession } = await import('./gemini_browser.js');
  const sharp = (await import('sharp')).default;
  const { execSync } = await import('child_process');

  console.log(`🔄 이미지 재생성 v6 — ${TARGETS.length}개 잔여 (수동 프롬프트)`);
  const gemUrl = process.env.GEMINI_GEM_URL;
  if (!gemUrl) throw new Error('GEMINI_GEM_URL 미설정');

  const session = new GeminiSession({ headless: false, gemUrl });
  session._deps = { sharp, execSync };
  await session.init();

  let fixed = 0;
  let failed = 0;
  const failedList = [];

  for (let i = 0; i < TARGETS.length; i++) {
    const t = TARGETS[i];
    console.log(`\n[${i + 1}/${TARGETS.length}] 📁 ${t.section}/${t.slug}`);
    const bundleDir = path.join(ROOT, 'content', 'posts', t.section, t.slug);

    if (!fs.existsSync(bundleDir)) {
      console.warn(`  ⚠️  디렉토리 없음 — 건너뜀`);
      failed++; failedList.push(t.slug); continue;
    }

    const p01   = path.join(bundleDir, `${t.slug}-01.webp`);
    const p02   = path.join(bundleDir, `${t.slug}-02.webp`);
    const pth   = path.join(bundleDir, `${t.slug}-thumb.webp`);

    // 불량 파일 삭제
    for (const p of [p01, p02, pth]) {
      if (fs.existsSync(p) && fs.statSync(p).size < MIN_OUTPUT_KB * 1024) {
        fs.unlinkSync(p); console.log(`  🗑️  불량 삭제: ${path.basename(p)}`);
      }
    }

    const ok = p => fs.existsSync(p) && fs.statSync(p).size >= MIN_OUTPUT_KB * 1024;
    if (ok(p01) && ok(p02) && ok(pth)) { console.log(`  ✅ 이미 정상 — 스킵`); continue; }

    let success = 0;
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (attempt > 1) {
        console.log(`  🔁 재시도 ${attempt}/3 — ${15 * attempt}초 대기`);
        await new Promise(r => setTimeout(r, 15000 * attempt));
      }
      try {
        success = await tryGenerate(session, t, [pth, p01, p02]);
        if (success > 0) break;
      } catch (err) {
        console.error(`  💥 attempt ${attempt} 오류: ${err.message}`);
      }
    }

    if (success > 0) {
      fixed++;
      // -02 없으면 -01 복사
      if (!ok(p02) && ok(p01)) {
        fs.copyFileSync(p01, p02);
        console.log(`  📋 -02 없음 → -01 복사`);
      }
      try {
        execSync('git add content/', { cwd: ROOT, stdio: 'inherit' });
        execSync(`git commit -m "fix: ${t.slug} 이미지 생성 (v6)"`, { cwd: ROOT, stdio: 'inherit' });
        execSync('git push origin main', { cwd: ROOT, stdio: 'inherit' });
        console.log(`  🚀 push 완료`);
      } catch (e) {
        console.error(`  ❌ push 실패: ${e.message}`);
      }
    } else {
      console.warn(`  ⛔ ${t.slug} 최종 실패`);
      failed++; failedList.push(t.slug);
    }

    await new Promise(r => setTimeout(r, 10000));
  }

  await session.close();

  console.log(`\n${'='.repeat(50)}`);
  console.log(`✅ 성공: ${fixed}개 / ❌ 실패: ${failed}개`);
  if (failedList.length > 0) {
    console.log(`\n실패:`);
    failedList.forEach(s => console.log(`  - ${s}`));
  }
}

main().catch(err => {
  console.error('💥 치명적 오류:', err);
  process.exit(1);
});
