#!/usr/bin/env node
/**
 * fix_missing_v8.mjs — 이미지 없는 포스트 21개 썸네일 생성
 * 2026-11-30
 */

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT, '.env') });

const MIN_OUTPUT_KB = 50;

const TARGETS = [
  {
    slug: 'bok-semiconductor-576t-value-added-domestic-demand-2026',
    section: 'economy',
    prompt: 'Korean semiconductor chip factory interior with high-tech equipment and workers in cleanroom suits, industrial tech concept, blue tones, no text, 16:9 landscape',
  },
  {
    slug: 'class-action-law-expansion-all-industries-2026',
    section: 'economy',
    prompt: 'modern courtroom interior with gavel wooden desk, law books, scales of justice concept, professional lighting, no text, 16:9 landscape',
  },
  {
    slug: 'delisting-criteria-relaxation-profit-exception-2026',
    section: 'economy',
    prompt: 'stock market chart data on digital screen with fluctuating graph lines, financial trading concept, dark background blue green tones, no text, 16:9 landscape',
  },
  {
    slug: 'entertainment-issue-selection-guide-2026-11-30',
    section: 'entertainment',
    prompt: 'Korean entertainment industry concept, colorful stage spotlights on empty performance stage, dramatic lighting, no people, no text, 16:9 landscape',
  },
  {
    slug: 'entertainment-issue-trends-2026-11-30',
    section: 'entertainment',
    prompt: 'entertainment media screens collage of bright colorful lights, trending concept, vibrant neon colors, modern aesthetic, no text, 16:9 landscape',
  },
  {
    slug: 'ai-precision-diet-cgm-accuracy-2026',
    section: 'health',
    prompt: 'continuous glucose monitor CGM wearable device on wrist, digital health tracking concept, clean background, modern minimal, no text, 16:9 landscape',
  },
  {
    slug: 'ban-hwi-eun-ai-humanities-essay-2026',
    section: 'humanities',
    prompt: 'open book on wooden desk with soft library background, pen and notepad, writing philosophy concept, warm cozy lighting, no text, 16:9 landscape',
  },
  {
    slug: 'go-yuseop-art-philosophy-festival-2026',
    section: 'humanities',
    prompt: 'abstract modern art exhibition with large colorful canvas artwork in white gallery space, minimalist aesthetic, natural skylight, no text, 16:9 landscape',
  },
  {
    slug: 'gunggeumhan-reading-party-mapo-2026',
    section: 'humanities',
    prompt: 'cozy book cafe interior with people reading, warm lighting bookshelves stacked with books, inviting atmosphere, no faces close-up, no text, 16:9 landscape',
  },
  {
    slug: 'kim-sung-il-archive-exhibition-hamad-2026',
    section: 'humanities',
    prompt: 'art archive exhibition hall with large photographs mounted on white walls, gallery viewers silhouettes, contemporary art concept, no text, 16:9 landscape',
  },
  {
    slug: 'acer-gr100f-ar-glasses-launch-2026',
    section: 'it-devices',
    prompt: 'futuristic AR augmented reality smart glasses on white surface, tech product photography, studio light clean background, no logos no text, 16:9 landscape',
  },
  {
    slug: 'samsung-gemini-ai-glasses-december-launch-2026',
    section: 'it-devices',
    prompt: 'sleek modern smart glasses with subtle glowing tech elements on dark background, premium product look, studio lighting, no logos no text, 16:9 landscape',
  },
  {
    slug: '2026-japan-imanaga-shota-rangers-contract-korea-view',
    section: 'japan-trends',
    prompt: 'baseball pitcher in action throwing ball on professional stadium, dynamic sports motion, stadium lights, no faces close-up, no text, 16:9 landscape',
  },
  {
    slug: 'llbean-japan-closure-2027-key-points',
    section: 'japan-trends',
    prompt: 'outdoor lifestyle brand concept, rugged backpack and outdoor gear on natural landscape trail, autumn forest, no logos no text, 16:9 landscape',
  },
  {
    slug: 'ai-encryption-math-breakthrough-security-2026-11-29',
    section: 'latest-tech',
    prompt: 'abstract mathematical equations and digital encryption code floating in dark background, cybersecurity concept, blue purple glow, no text, 16:9 landscape',
  },
  {
    slug: 'drug-crime-all-out-war-strategy-meeting-2026-630682',
    section: 'society',
    prompt: 'government officials in formal meeting room around conference table, strategy briefing concept, professional lighting, no faces, no text, 16:9 landscape',
  },
  {
    slug: 'incheon-daechojido-ship-collision-rescue-2026',
    section: 'society',
    prompt: 'rescue helicopter flying over ocean at sunrise, emergency maritime service concept, blue sky golden hour, no text, 16:9 landscape',
  },
  {
    slug: 'anc-wireless-earbuds-top3-2026',
    section: 'trending-picks',
    prompt: 'three different wireless earbuds in their charging cases arranged on white surface, product comparison, studio lighting, no logos no text, 16:9 landscape',
  },
  {
    slug: 'ceramic-fan-heater-top3-2026',
    section: 'trending-picks',
    prompt: 'modern ceramic space heater on clean wooden floor in cozy minimalist living room, warm winter comfort concept, no logos no text, 16:9 landscape',
  },
  {
    slug: 'smart-air-purifier-top3-comparison-2026',
    section: 'trending-picks',
    prompt: 'sleek white modern air purifier in clean minimalist living room interior, indoor air quality concept, soft natural light, no logos no text, 16:9 landscape',
  },
  {
    slug: 'wireless-mini-projector-top3-2026',
    section: 'trending-picks',
    prompt: 'compact portable mini projector projecting image on white wall in dark cozy room, home cinema concept, warm ambient lighting, no logos no text, 16:9 landscape',
  },
];

async function tryGenerate(session, t, destPath, sharp) {
  await session.newConversation();
  await session.useImageMaker(
    `이미지 1장 생성:\n\n${t.prompt}\n\n규칙: 텍스트·로고·브랜드명 없음, 얼굴 클로즈업 없음, 가로 16:9`
  );

  const buffers = await session.extractImagesFromLastResponse(1, 25000);
  if (buffers.length === 0) return false;

  const largest = buffers.reduce((a, b) => (a.length > b.length ? a : b));
  console.log(`  이미지 ${buffers.length}장, 최대 ${Math.round(largest.length / 1024)}KB`);

  try {
    await sharp(largest)
      .resize(1280, 720, { fit: 'cover', position: 'centre' })
      .webp({ quality: 88, effort: 6 })
      .toFile(destPath);
    const kb = Math.round(fs.statSync(destPath).size / 1024);
    if (fs.statSync(destPath).size < MIN_OUTPUT_KB * 1024) {
      fs.unlinkSync(destPath);
      console.warn(`  삭제 ${path.basename(destPath)} (${kb}KB) — 너무 작음`);
      return false;
    }
    console.log(`  저장 ${path.basename(destPath)} (${kb}KB)`);
    return true;
  } catch (err) {
    console.warn(`  저장 실패: ${err.message}`);
    return false;
  }
}

async function main() {
  const { GeminiSession } = await import('./gemini_browser.js');
  const sharp = (await import('sharp')).default;

  console.log(`\nfix_missing_v8 — ${TARGETS.length}개 썸네일 생성\n`);
  const gemUrl = process.env.GEMINI_GEM_URL;
  if (!gemUrl) throw new Error('GEMINI_GEM_URL 미설정');

  const session = new GeminiSession({ headless: false, gemUrl });
  await session.init();

  let fixed = 0;
  let failed = 0;
  const failedList = [];

  for (let i = 0; i < TARGETS.length; i++) {
    const t = TARGETS[i];
    const bundleDir = path.join(ROOT, 'content', 'posts', t.section, t.slug);
    const thumbPath = path.join(bundleDir, `${t.slug}-thumb.webp`);

    console.log(`\n[${i + 1}/${TARGETS.length}] ${t.section}/${t.slug}`);

    if (!fs.existsSync(bundleDir)) {
      console.warn(`  디렉토리 없음 — 건너뜀`);
      failed++; failedList.push(t.slug); continue;
    }

    if (fs.existsSync(thumbPath) && fs.statSync(thumbPath).size >= MIN_OUTPUT_KB * 1024) {
      console.log(`  이미 존재 — 스킵`);
      continue;
    }

    let success = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (attempt > 1) {
        console.log(`  재시도 ${attempt}/3 — ${15 * attempt}초 대기`);
        await new Promise(r => setTimeout(r, 15000 * attempt));
      }
      try {
        success = await tryGenerate(session, t, thumbPath, sharp);
        if (success) break;
      } catch (err) {
        console.error(`  attempt ${attempt} 오류: ${err.message}`);
      }
    }

    if (success) {
      fixed++;
      console.log(`  완료 (${fixed}/${TARGETS.length})`);
    } else {
      failed++;
      failedList.push(t.slug);
      console.warn(`  실패`);
    }

    await new Promise(r => setTimeout(r, 8000));
  }

  await session.close();

  console.log(`\n${'='.repeat(50)}`);
  console.log(`성공: ${fixed}개 / 실패: ${failed}개`);
  if (failedList.length > 0) {
    console.log(`\n실패 목록:`);
    failedList.forEach(s => console.log(`  - ${s}`));
  }
}

main().catch(console.error);
