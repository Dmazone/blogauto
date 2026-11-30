#!/usr/bin/env node
/**
 * fix_missing_v7.mjs — 이미지 없는 포스트 28개 썸네일 생성
 * 2026-11-29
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
    slug: 'brokerage-promissory-note-5-percent-rate-2026',
    section: 'economy',
    prompt: 'financial document promissory note with 5% interest rate stamp, pen and calculator on wooden desk, professional natural lighting, no text overlay, 16:9 landscape',
  },
  {
    slug: 'class-action-law-expansion-all-industries-2026',
    section: 'economy',
    prompt: 'modern courtroom interior with gavel wooden desk, law books, scales of justice concept, professional lighting, no text, 16:9 landscape',
  },
  {
    slug: 'donghae-gs-ai-data-center-120-trillion-2026',
    section: 'economy',
    prompt: 'large modern data center server racks with blue LED lighting, tech concept, cool tones, no text, 16:9 landscape',
  },
  {
    slug: 'ai-diet-cgm-accuracy-check-2026',
    section: 'health',
    prompt: 'healthy food flat lay with fresh vegetables fruits salad bowl on white background, nutrition concept, overhead shot, natural light, no text, 16:9 landscape',
  },
  {
    slug: 'ai-precision-diet-cgm-accuracy-2026',
    section: 'health',
    prompt: 'continuous glucose monitor CGM wearable device on wrist, digital health tracking concept, clean background, modern minimal, no text, 16:9 landscape',
  },
  {
    slug: 'natural-ozempic-fiber-satiety-diet-2026-895055',
    section: 'health',
    prompt: 'colorful high-fiber vegetables beans legumes avocado on white wooden surface, diet satiety concept, natural light, no text, 16:9 landscape',
  },
  {
    slug: 'winter-blood-sugar-diet-guide-2026',
    section: 'health',
    prompt: 'winter healthy grain bowl with low glycemic ingredients nuts seeds on warm wooden table, cozy atmosphere, no text, 16:9 landscape',
  },
  {
    slug: 'go-yuseop-art-philosophy-festival-2026',
    section: 'humanities',
    prompt: 'abstract modern art exhibition with large colorful canvas artwork in white gallery space, minimalist aesthetic, natural skylight, no text, 16:9 landscape',
  },
  {
    slug: 'modern-art-birth-exhibition-museum-role-2026',
    section: 'humanities',
    prompt: 'spacious modern museum interior with contemporary sculpture installation, high ceiling glass windows, visitors silhouette, no text, 16:9 landscape',
  },
  {
    slug: 'acer-gr100f-ar-glasses-launch-2026',
    section: 'it-devices',
    prompt: 'futuristic AR augmented reality smart glasses on white surface, tech product photography, studio light clean background, no logos no text, 16:9 landscape',
  },
  {
    slug: 'openai-apple-ai-device-trade-secret-countersuit-2026',
    section: 'it-devices',
    prompt: 'abstract scales of justice with AI chip circuit board elements, legal tech concept, dark professional background, no text, 16:9 landscape',
  },
  {
    slug: 'samsung-gemini-ai-glasses-december-launch-2026',
    section: 'it-devices',
    prompt: 'sleek modern smart glasses with subtle glowing tech elements on dark background, premium product look, studio lighting, no logos no text, 16:9 landscape',
  },
  {
    slug: 'gunpo-housing-price-sanbon-reconstruction-2026',
    section: 'kr-realestate',
    prompt: 'Korean apartment complex buildings with renovation construction crane urban cityscape, blue sky, real estate concept, no text, 16:9 landscape',
  },
  {
    slug: 'seoul-house-price-001-lowest-downturn-2026',
    section: 'kr-realestate',
    prompt: 'Seoul Han river cityscape with apartment high-rise buildings at dusk, housing market concept, cool blue tones, no text, 16:9 landscape',
  },
  {
    slug: 'claude-artifacts-desktop-app-launch-2026',
    section: 'latest-tech',
    prompt: 'minimal clean AI chat interface on laptop screen at modern minimalist desk, natural light, productivity concept, no text visible, 16:9 landscape',
  },
  {
    slug: 'daechi-dong-apartment-fire-evacuation-2026',
    section: 'society',
    prompt: 'emergency exit sign illuminated green above staircase, fire safety evacuation route, concrete corridor, no actual fire, no text, 16:9 landscape',
  },
  {
    slug: 'drug-crime-all-out-war-strategy-meeting-2026',
    section: 'society',
    prompt: 'government officials in formal meeting room around conference table, strategy briefing concept, professional lighting, no faces, no text, 16:9 landscape',
  },
  {
    slug: 'infant-emergency-medical-gap-airlift-2026',
    section: 'society',
    prompt: 'rescue helicopter flying over city skyline golden hour, emergency medical service concept, blue and orange sky, no text, 16:9 landscape',
  },
  {
    slug: 'choi-min-jeong-world-tour-1000m-4th-gold-2026',
    section: 'sports',
    prompt: 'speed skater in full gear racing on ice rink, dynamic motion blur, dramatic lighting, no faces close-up, 16:9 landscape',
  },
  {
    slug: 'shin-jia-nhk-trophy-gold-2026',
    section: 'sports',
    prompt: 'figure skater in elegant spin on ice rink, sparkling ice surface bokeh lights, artistic concept, no face close-up, 16:9 landscape',
  },
  {
    slug: 'anc-wireless-earbuds-top3-2026',
    section: 'trending-picks',
    prompt: 'three different wireless earbuds in their charging cases arranged on white surface, product comparison, studio lighting, no logos no text, 16:9 landscape',
  },
  {
    slug: 'single-monitor-arm-top3-2026',
    section: 'trending-picks',
    prompt: 'clean minimal home office desk with adjustable monitor arm holding screen, Scandinavian aesthetic, natural daylight, no text, 16:9 landscape',
  },
  {
    slug: 'tablet-smartwatch-deals-top3-2026',
    section: 'trending-picks',
    prompt: 'tablet and smartwatch and earbuds on clean white wooden surface, top 3 deals concept, overhead flat lay, no logos no text, 16:9 landscape',
  },
  {
    slug: 'nvidia-blackwell-shanghai-data-center-2026',
    section: 'us-trends',
    prompt: 'advanced GPU semiconductor chip on printed circuit board macro photography, vivid blue purple tones, dark background, no text, 16:9 landscape',
  },
  {
    slug: 'strait-of-hormuz-blockade-2026-global-trade-shifts',
    section: 'us-trends',
    prompt: 'large container cargo ship sailing through narrow strait at sunset, global trade route concept, wide angle, no text, 16:9 landscape',
  },
  {
    slug: 'eta-visitor-visa-8503-condition-expansion-2026',
    section: 'world-travel',
    prompt: 'open passport with colorful visa stamps and boarding pass on world map, travel concept, natural light, no text overlay, 16:9 landscape',
  },
  {
    slug: 'paris-winter-illuminations-night-walk-guide-2026',
    section: 'world-travel',
    prompt: 'Paris Eiffel Tower sparkling lights at night, winter boulevard illuminations warm golden glow, romantic atmosphere, no text, 16:9 landscape',
  },
  {
    slug: 'regional-airport-inbound-travel-trends-2026',
    section: 'world-travel',
    prompt: 'modern regional airport terminal interior with travelers, large windows natural light, clean architecture, no text, 16:9 landscape',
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
  console.log(`  📊 이미지 ${buffers.length}장, 최대 ${Math.round(largest.length / 1024)}KB`);

  try {
    await sharp(largest)
      .resize(1280, 720, { fit: 'cover', position: 'centre' })
      .webp({ quality: 88, effort: 6 })
      .toFile(destPath);
    const kb = Math.round(fs.statSync(destPath).size / 1024);
    if (fs.statSync(destPath).size < MIN_OUTPUT_KB * 1024) {
      fs.unlinkSync(destPath);
      console.warn(`  🗑️  ${path.basename(destPath)} (${kb}KB) — 너무 작음`);
      return false;
    }
    console.log(`  💾 ${path.basename(destPath)} (${kb}KB)`);
    return true;
  } catch (err) {
    console.warn(`  ⚠️  저장 실패: ${err.message}`);
    return false;
  }
}

async function main() {
  const { GeminiSession } = await import('./gemini_browser.js');
  const sharp = (await import('sharp')).default;

  console.log(`\n🔄 fix_missing_v7 — ${TARGETS.length}개 썸네일 생성\n`);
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
      console.warn(`  ⚠️  디렉토리 없음 — 건너뜀`);
      failed++; failedList.push(t.slug); continue;
    }

    // 이미 충분한 이미지 있으면 스킵
    if (fs.existsSync(thumbPath) && fs.statSync(thumbPath).size >= MIN_OUTPUT_KB * 1024) {
      console.log(`  ✅ 이미 존재 — 스킵`);
      continue;
    }

    let success = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (attempt > 1) {
        console.log(`  🔁 재시도 ${attempt}/3 — ${15 * attempt}초 대기`);
        await new Promise(r => setTimeout(r, 15000 * attempt));
      }
      try {
        success = await tryGenerate(session, t, thumbPath, sharp);
        if (success) break;
      } catch (err) {
        console.error(`  💥 attempt ${attempt} 오류: ${err.message}`);
      }
    }

    if (success) {
      fixed++;
      console.log(`  ✅ 완료 (${fixed}/${TARGETS.length})`);
    } else {
      failed++;
      failedList.push(t.slug);
      console.warn(`  ❌ 실패`);
    }

    await new Promise(r => setTimeout(r, 8000));
  }

  await session.close();

  console.log(`\n${'='.repeat(50)}`);
  console.log(`✅ 성공: ${fixed}개 / ❌ 실패: ${failed}개`);
  if (failedList.length > 0) {
    console.log(`\n실패 목록:`);
    failedList.forEach(s => console.log(`  - ${s}`));
  }

  if (fixed > 0) {
    console.log(`\n📌 Hugo 빌드 후 Cloudflare 배포 필요`);
  }
}

main().catch(err => {
  console.error('💥 치명적 오류:', err);
  process.exit(1);
});
