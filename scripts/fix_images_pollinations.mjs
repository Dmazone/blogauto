#!/usr/bin/env node
/**
 * fix_images_pollinations.mjs
 * thumb 없는 포스트 + PIL 카드(< 60KB) 이미지 → Pollinations.ai로 교체
 * 실행: node scripts/fix_images_pollinations.mjs
 */

import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const POSTS = path.join(ROOT, 'content', 'posts');
const MIN_KB = 60; // 60KB 미만 = PIL 카드 or 불량

const SECTIONS = [
  'latest-tech','economy','society','humanities','entertainment',
  'japan-trends','health','it-devices','kr-realestate',
  'world-travel','sports','us-trends','trending-picks'
];

const SECTION_STYLE = {
  'latest-tech':    'abstract technology concept, glowing circuits blue tones, dark background, no text, 16:9',
  'economy':        'financial business concept, charts cityscape, professional clean, no text, 16:9',
  'society':        'modern Korean urban street scene, realistic natural light, no text, 16:9',
  'humanities':     'open book library interior, warm ambient light, philosophical mood, no text, 16:9',
  'entertainment':  'stage spotlights concert atmosphere, colorful dramatic, no people close-up, no text, 16:9',
  'japan-trends':   'Japanese cultural scene or seasonal landscape, soft pastel tones, no text, 16:9',
  'health':         'wellness health concept, fresh vegetables bright clean studio, no text, 16:9',
  'it-devices':     'tech gadget device concept, clean studio white background, no logos, no text, 16:9',
  'kr-realestate':  'Korean apartment buildings urban skyline, modern architecture blue sky, no text, 16:9',
  'world-travel':   'scenic travel destination landscape wide angle, vibrant colors, no people, no text, 16:9',
  'sports':         'sports stadium action silhouette dramatic lighting, no text, 16:9',
  'us-trends':      'American city skyline business concept, clean modern style, no text, 16:9',
  'trending-picks': 'lifestyle product flat-lay home scene, clean white background, no logos, no text, 16:9',
};

function makePrompt(title, section, type) {
  const style = SECTION_STYLE[section] || 'concept illustration, clean background, no text, 16:9';
  const kw = title.toLowerCase();

  // 타이틀 키워드로 구체적 장면 생성
  if (kw.match(/projector|빔프로젝터/))
    return type === 'thumb'
      ? 'compact wireless mini projector on living room coffee table glowing projection, home cinema, dark ambient, no text, 16:9'
      : 'three mini projectors side by side product comparison, clean white background, no logos, 16:9';
  if (kw.match(/공기청정기|air purifier/))
    return type === 'thumb'
      ? 'modern smart air purifier in bright living room, clean interior design, no text, 16:9'
      : 'three air purifiers comparison product shot, white studio background, no brand logos, 16:9';
  if (kw.match(/히터|heater|온풍기/))
    return type === 'thumb'
      ? 'ceramic fan heater on wooden floor in cozy room, warm orange glow, winter concept, no text, 16:9'
      : 'three compact heaters comparison on clean white surface, product shot, no logos, 16:9';
  if (kw.match(/이어폰|earbuds|이어버드/))
    return type === 'thumb'
      ? 'wireless noise-cancelling earbuds in charging case on clean surface, premium product shot, no logos, 16:9'
      : 'three sets of wireless earbuds comparison, studio white background, no brand text, 16:9';
  if (kw.match(/ar.*glasses|glasses|안경/))
    return type === 'thumb'
      ? 'futuristic AR smart glasses on white surface, tech concept, clean studio lighting, no text, 16:9'
      : 'AR glasses with holographic display concept, blue tech tones, no text, 16:9';
  if (kw.match(/diabetes|당뇨|cgm|혈당/))
    return type === 'thumb'
      ? 'continuous glucose monitor CGM wearable on wrist, digital health tracking, clean minimal, no text, 16:9'
      : 'smartphone showing blood glucose chart with wearable sensor, health tech, no text, 16:9';

  // 기본: 타이틀 첫 20자를 영문 번역해서 프롬프트에 포함
  const base = style.replace(/, 16:9$/, '');
  return type === 'thumb'
    ? `${base}, wide landscape hero shot, ${kw.slice(0,30)}, vivid, 16:9`
    : `${base}, detailed close-up illustration, ${kw.slice(0,30)}, sharp, 16:9`;
}

async function downloadImage(prompt, destPath) {
  const sharp = (await import('sharp')).default;
  const enc = encodeURIComponent(`${prompt}, no watermark, masterpiece, best quality`);
  const seed = Math.floor(Math.random() * 9999) + 1;
  const url = `https://image.pollinations.ai/prompt/${enc}?width=1280&height=720&model=flux&nologo=true&enhance=false&seed=${seed}`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      console.log(`  🖼  Pollinations (시도 ${attempt}): ${path.basename(destPath)}`);
      const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await sharp(buf)
        .resize(1280, 720, { fit: 'cover', position: 'centre' })
        .webp({ quality: 90 })
        .toFile(destPath);
      const size = fs.statSync(destPath).size;
      if (size < 20000) throw new Error(`파일 크기 너무 작음 (${size}B)`);
      console.log(`  ✅ 저장 ${Math.round(size/1024)}KB`);
      return true;
    } catch (e) {
      console.log(`  ⚠️  실패: ${e.message}`);
      if (attempt < 3) await new Promise(r => setTimeout(r, 15000));
    }
  }
  return false;
}

async function main() {
  const targets = [];
  for (const sec of SECTIONS) {
    const dir = path.join(POSTS, sec);
    if (!fs.existsSync(dir)) continue;
    for (const slug of fs.readdirSync(dir)) {
      const d = path.join(dir, slug);
      if (!fs.statSync(d).isDirectory()) continue;
      const mdPath = path.join(d, 'index.md');
      if (!fs.existsSync(mdPath)) continue;
      const md = fs.readFileSync(mdPath, 'utf8');
      const m = md.match(/^title:\s*["']?(.+?)["']?\s*$/m);
      const title = m ? m[1].replace(/["']/g,'').trim() : slug;

      const thumb = path.join(d, `${slug}-thumb.webp`);
      const img01 = path.join(d, `${slug}-01.webp`);

      const needThumb = !fs.existsSync(thumb) || fs.statSync(thumb).size < MIN_KB * 1024;
      const needImg01 = !fs.existsSync(img01) || fs.statSync(img01).size < MIN_KB * 1024;

      if (needThumb || needImg01)
        targets.push({ slug, sec, title, thumb, img01, needThumb, needImg01 });
    }
  }

  console.log(`🔍 대상: ${targets.length}개 포스트\n`);
  let ok = 0, fail = 0;

  for (let i = 0; i < targets.length; i++) {
    const { slug, sec, title, thumb, img01, needThumb, needImg01 } = targets[i];
    console.log(`\n[${i+1}/${targets.length}] [${sec}] ${title.slice(0,50)}`);

    if (needThumb) {
      const prompt = makePrompt(title, sec, 'thumb');
      const r = await downloadImage(prompt, thumb);
      r ? ok++ : fail++;
    }
    if (needImg01) {
      const prompt = makePrompt(title, sec, 'body');
      const r = await downloadImage(prompt, img01);
      r ? ok++ : fail++;
    }
    // 과부하 방지
    await new Promise(r => setTimeout(r, 2000));
  }

  console.log(`\n=== 완료: 성공 ${ok}개 / 실패 ${fail}개 ===`);

  // git commit & push
  if (ok > 0) {
    console.log('\n📤 git push 중...');
    execSync('git add -A && git commit -m "fix: add missing/broken images via Pollinations" && git push', { cwd: ROOT, stdio: 'inherit' });
    console.log('✅ push 완료');
  }
}

main().catch(console.error);
