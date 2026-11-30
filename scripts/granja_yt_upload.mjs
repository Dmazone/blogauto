/**
 * 그냥멍 YouTube Studio Playwright 업로드 스크립트 v4
 * 채널: UCB0r5no5dVM6X00ZzvMwADw
 * 전략: Studio UI에서 업로드 + 예약 직접 설정 (별도 API 불필요)
 */
import { chromium } from 'playwright';
import path from 'path';
import os from 'os';
import fs from 'fs';

const SESSION = path.join(os.homedir(), '.yt-ekaledma-session');
const CHANNEL_ID = 'UCB0r5no5dVM6X00ZzvMwADw';
const OUT_DIR = 'C:\\Users\\Paydma\\AppData\\Local\\Temp\\granja_videos';
const RESULT_FILE = 'C:\\Users\\Paydma\\AppData\\Local\\Temp\\granja_upload_results.json';
const SNAP_DIR = 'C:\\Users\\Paydma\\AppData\\Local\\Temp\\granja_snaps';
const wait = ms => new Promise(r => setTimeout(r, ms));

// 006부터 시작 (001=수동완료, 002~005=비공개업로드됨→별도예약필요)
const VIDEOS = [
  { file: 'granja_006.mp4', title: '배달 앱 고민 #그냥멍 #공감 #shorts', date: '2026-12-02', hour: 7 },
  { file: 'granja_007.mp4', title: '쇼핑몰 장바구니 #그냥멍 #공감 #shorts', date: '2026-12-02', hour: 15 },
  { file: 'granja_008.mp4', title: '퇴근 카운트다운 #그냥멍 #공감 #shorts', date: '2026-12-02', hour: 23 },
  { file: 'granja_009.mp4', title: '점심 메뉴 고민 #그냥멍 #공감 #shorts', date: '2026-12-03', hour: 7 },
  { file: 'granja_010.mp4', title: '냉장고 습관 #그냥멍 #공감 #shorts', date: '2026-12-03', hour: 15 },
  { file: 'granja_011.mp4', title: '주말 계획 #그냥멍 #공감 #shorts', date: '2026-12-03', hour: 23 },
  { file: 'granja_012.mp4', title: '카페 자리 #그냥멍 #공감 #shorts', date: '2026-12-04', hour: 7 },
  { file: 'granja_013.mp4', title: '월세 날짜 #그냥멍 #공감 #shorts', date: '2026-12-04', hour: 15 },
  { file: 'granja_014.mp4', title: '이어폰 한쪽 #그냥멍 #공감 #shorts', date: '2026-12-04', hour: 23 },
  { file: 'granja_015.mp4', title: 'SNS 비교 #그냥멍 #공감 #shorts', date: '2026-12-05', hour: 7 },
  { file: 'granja_016.mp4', title: '저녁 뭐먹지 #그냥멍 #공감 #shorts', date: '2026-12-05', hour: 15 },
  { file: 'granja_017.mp4', title: '청소 시작 #그냥멍 #공감 #shorts', date: '2026-12-05', hour: 23 },
  { file: 'granja_018.mp4', title: '오늘 하루 #그냥멍 #공감 #shorts', date: '2026-12-06', hour: 7 },
  { file: 'granja_019.mp4', title: '운동복 준비 #그냥멍 #공감 #shorts', date: '2026-12-06', hour: 15 },
  { file: 'granja_020.mp4', title: '그냥 괜찮아 #그냥멍 #공감 #shorts', date: '2026-12-06', hour: 23 },
];

function ensureDir(d) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

async function snap(page, name) {
  ensureDir(SNAP_DIR);
  const p = path.join(SNAP_DIR, `${name}.png`);
  await page.screenshot({ path: p });
  console.log(`  📸 ${name}.png`);
}

async function clickNext(page) {
  for (const selector of [
    'ytcp-button#next-button',
    'ytcp-button:has-text("다음")',
    'ytcp-button:has-text("Next")',
  ]) {
    try {
      await page.locator(selector).first().click({ timeout: 4000 });
      await wait(1500);
      return true;
    } catch {}
  }
  return false;
}

/**
 * 공개상태 단계에서 예약 설정
 * date: "2026-12-01", hour: 7
 * 성공시 true, 실패시 false (비공개로 fallback)
 */
async function setSchedule(page, date, hour) {
  await snap(page, `sched_01_before_${date}_${hour}`);
  const [year, month, day] = date.split('-').map(Number);

  // 1. "예약" 아코디언 섹션 클릭 (라디오 버튼이 아닌 별도 패널)
  let schedClicked = false;

  // ytcp-visibility-accordion-section 중 "예약" 텍스트 포함된 것 클릭
  for (const sel of [
    'ytcp-visibility-accordion-section',
    'ytcp-accordion-trigger',
    '[class*="accordion"]',
    '[class*="schedule"]',
  ]) {
    try {
      const els = await page.locator(sel).all();
      for (const el of els) {
        const t = (await el.textContent() || '').trim();
        if (t.includes('예약') || t.includes('Schedule')) {
          await el.click({ timeout: 3000 });
          schedClicked = true;
          console.log(`  예약 섹션 클릭(${sel})`);
          break;
        }
      }
      if (schedClicked) break;
    } catch {}
  }

  // fallback: 텍스트로 직접 찾기
  if (!schedClicked) {
    try {
      // "예약" 텍스트를 가진 클릭 가능한 요소 (라디오 제외)
      await page.locator('text=예약').filter({ hasNot: page.locator('tp-yt-paper-radio-button') }).first().click({ timeout: 3000 });
      schedClicked = true;
      console.log('  예약 텍스트 클릭');
    } catch {}
  }

  if (!schedClicked) {
    console.log('  ⚠ 예약 섹션 못 찾음');
    await snap(page, `sched_ERR_no_radio_${date}_${hour}`);
    return false;
  }
  await wait(2000);
  await snap(page, `sched_02_radio_clicked_${date}_${hour}`);

  // 2. 날짜 입력
  // YouTube Studio 날짜 입력: ytcp-date-picker 내부 input
  let dateSet = false;

  // 시도 1: ytcp-date-picker input에 MM/DD/YYYY
  try {
    const dateInput = page.locator('ytcp-date-picker input').first();
    await dateInput.click({ clickCount: 3, timeout: 5000 });
    await wait(300);
    await dateInput.fill(`${String(month).padStart(2,'0')}/${String(day).padStart(2,'0')}/${year}`);
    await dateInput.press('Tab');
    dateSet = true;
    console.log(`  날짜(ytcp-date-picker MM/DD/YYYY): ${month}/${day}/${year}`);
  } catch {}

  // 시도 2: input[type="date"]
  if (!dateSet) {
    try {
      const dateInput = page.locator('input[type="date"]').first();
      await dateInput.fill(date, { timeout: 3000 });
      dateSet = true;
      console.log(`  날짜(type=date): ${date}`);
    } catch {}
  }

  // 시도 3: JS injection
  if (!dateSet) {
    const jsResult = await page.evaluate(({ m, d, y }) => {
      const pickers = document.querySelectorAll('ytcp-date-picker');
      for (const pk of pickers) {
        const inp = pk.querySelector('input');
        if (inp) {
          const fmtDate = `${String(m).padStart(2,'0')}/${String(d).padStart(2,'0')}/${y}`;
          inp.value = fmtDate;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          inp.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
          return fmtDate;
        }
      }
      return null;
    }, { m: month, d: day, y: year });
    if (jsResult) {
      dateSet = true;
      console.log(`  날짜(JS): ${jsResult}`);
    }
  }

  if (!dateSet) {
    console.log('  ⚠ 날짜 설정 실패');
    await snap(page, `sched_ERR_date_${date}_${hour}`);
    return false;
  }
  await wait(1000);

  // 3. 시간 선택
  // YouTube Studio 시간: ytcp-timepicker 내부 select 또는 input
  const hourStr = `${String(hour).padStart(2,'0')}:00`;
  let timeSet = false;

  // 시도 1: ytcp-timepicker select
  try {
    const sel = page.locator('ytcp-timepicker select').first();
    // 옵션 텍스트를 먼저 확인
    const options = await sel.locator('option').allTextContents();
    console.log('  시간 옵션(처음 3개):', options.slice(0,3).join(' / '));
    // 정확한 텍스트 or 값으로 선택
    const target = options.find(o => o.includes(hourStr) || o.startsWith(hourStr));
    if (target) {
      await sel.selectOption({ label: target });
      timeSet = true;
      console.log(`  시간(select): ${target}`);
    } else {
      // value로 직접 시도 (숫자 인덱스 or 00:00 형식)
      await sel.selectOption(hourStr);
      timeSet = true;
      console.log(`  시간(select value): ${hourStr}`);
    }
  } catch {}

  // 시도 2: input에 직접 입력
  if (!timeSet) {
    try {
      const timeInput = page.locator('ytcp-timepicker input').first();
      await timeInput.click({ clickCount: 3, timeout: 3000 });
      await timeInput.fill(hourStr);
      await timeInput.press('Tab');
      timeSet = true;
      console.log(`  시간(input): ${hourStr}`);
    } catch {}
  }

  // 시도 3: JS injection
  if (!timeSet) {
    await page.evaluate((h) => {
      const pickers = document.querySelectorAll('ytcp-timepicker');
      for (const pk of pickers) {
        const sel = pk.querySelector('select');
        if (sel) {
          sel.value = h;
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
        const inp = pk.querySelector('input');
        if (inp) {
          inp.value = h;
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
      }
    }, hourStr);
    console.log(`  시간(JS fallback): ${hourStr}`);
    timeSet = true;
  }

  await wait(1000);
  await snap(page, `sched_03_datetime_set_${date}_${hour}`);
  return true;
}

async function uploadOne(page, videoPath, title, date, hour) {
  const studioUrl = `https://studio.youtube.com/channel/${CHANNEL_ID}`;
  await page.goto(studioUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await wait(2000);

  // upload-icon 대기 후 클릭
  await page.waitForSelector('ytcp-icon-button#upload-icon', { state: 'visible', timeout: 30000 });
  await page.locator('ytcp-icon-button#upload-icon').click();
  console.log('  upload-icon 클릭');
  await wait(1500);

  // input[name="Filedata"] 대기 (hidden 요소)
  await page.waitForSelector('input[type=file][name="Filedata"]', { state: 'attached', timeout: 15000 });
  await page.locator('input[type=file][name="Filedata"]').setInputFiles(videoPath);
  console.log('  파일 설정 완료');
  await wait(5000);

  // 제목 입력란 대기 (업로드 완료 신호)
  await page.waitForSelector('[id="textbox"][aria-label*="제목"], [id="textbox"][aria-label*="Title"]', { timeout: 180000 });
  console.log('  업로드 완료');

  // 제목 입력
  const titleBox = page.locator('[id="textbox"][aria-label*="제목"], [id="textbox"][aria-label*="Title"]').first();
  await titleBox.click({ clickCount: 3 });
  await titleBox.fill(title);
  console.log(`  제목: ${title}`);
  await wait(1000);

  // 다음 × 3
  for (let i = 0; i < 3; i++) {
    const ok = await clickNext(page);
    if (!ok) console.log(`  ⚠ 다음 ${i+1} 실패`);
  }
  console.log('  다음 × 3 완료');
  await wait(1500);

  // 예약 설정 시도
  const scheduled = await setSchedule(page, date, hour);

  if (!scheduled) {
    // fallback: 비공개로 저장
    console.log('  ↩ 비공개로 fallback');
    for (const sel of [
      'tp-yt-paper-radio-button#private-radio-button',
    ]) {
      try { await page.locator(sel).click({ timeout: 3000 }); break; } catch {}
    }
    if (!scheduled) {
      const radios = await page.locator('tp-yt-paper-radio-button').all();
      for (const r of radios) {
        const t = (await r.textContent() || '').trim();
        if (t === '비공개' || t === 'Private') { await r.click(); break; }
      }
    }
  }
  await wait(1000);

  // done-button 클릭 (저장 or 예약)
  let saved = false;
  const doneTexts = scheduled
    ? ['예약', '게시 예약', 'Schedule', 'Publish', '예약 설정', '완료', '저장']
    : ['저장', 'Save', '비공개로 저장', 'Save as private', '완료'];

  try {
    await page.locator('ytcp-button#done-button').first().click({ timeout: 5000 });
    saved = true;
    console.log('  done-button 클릭');
  } catch {}

  if (!saved) {
    const btns = await page.locator('ytcp-button').all();
    for (const btn of btns) {
      const t = (await btn.textContent() || '').trim();
      if (doneTexts.includes(t)) {
        await btn.click();
        saved = true;
        console.log(`  ${t} 버튼 클릭`);
        break;
      }
    }
  }
  await wait(5000);
  await snap(page, `upload_done_${date}_${hour}`);

  // video ID 추출 (URL 또는 페이지에서)
  const curUrl = page.url();
  let videoId = null;
  const urlMatch = curUrl.match(/\/video\/([^/]+)\/edit/);
  if (urlMatch) videoId = urlMatch[1];

  if (!videoId) {
    videoId = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll('a[href*="shorts/"]'));
      for (const l of links) {
        const m = l.href.match(/shorts\/([A-Za-z0-9_-]+)/);
        if (m) return m[1];
      }
      return null;
    });
  }

  return { videoId, scheduled };
}

async function main() {
  console.log('그냥멍 업로드 v4 (업로드 + Studio 예약 직접 설정)');
  console.log(`세션: ${SESSION}\n`);
  ensureDir(SNAP_DIR);

  const lockFile = path.join(SESSION, 'SingletonLock');
  if (fs.existsSync(lockFile)) {
    fs.unlinkSync(lockFile);
    console.log('SingletonLock 제거');
  }

  const ctx = await chromium.launchPersistentContext(SESSION, {
    headless: false,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      '--no-first-run',
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox',
      '--window-position=-3000,0',  // 화면 밖으로 이동 (사용자에게 안 보임)
      '--window-size=1280,900',
    ],
    viewport: { width: 1280, height: 900 },
  });

  const page = await ctx.newPage();
  const results = [];
  const failed = [];
  const needManualSchedule = [];

  for (let i = 0; i < VIDEOS.length; i++) {
    const v = VIDEOS[i];
    const videoPath = path.join(OUT_DIR, v.file);
    const idx = i + 6;

    if (!fs.existsSync(videoPath)) {
      console.log(`[${idx}/20] ❌ 파일 없음: ${v.file}`);
      failed.push({ file: v.file, date: v.date, hour: v.hour });
      continue;
    }

    const size = Math.round(fs.statSync(videoPath).size / 1024);
    console.log(`\n[${idx}/20] ${v.title} (${size}KB) → ${v.date} ${v.hour}:00 KST`);

    try {
      const { videoId, scheduled } = await uploadOne(page, videoPath, v.title, v.date, v.hour);
      if (videoId) {
        const status = scheduled ? '✅ 예약됨' : '⚠ 비공개(수동예약필요)';
        console.log(`  ${status} | video ID: ${videoId}`);
        results.push({ videoId, title: v.title, date: v.date, hour: v.hour, scheduled });
        if (!scheduled) needManualSchedule.push({ videoId, date: v.date, hour: v.hour });
      } else {
        console.log('  ⚠ video ID 미획득');
        failed.push({ file: v.file, date: v.date, hour: v.hour });
      }
    } catch (e) {
      console.log(`  ❌ 오류: ${e.message}`);
      failed.push({ file: v.file, date: v.date, hour: v.hour });
    }
    await wait(3000);
  }

  // 결과 저장
  const output = { results, failed, needManualSchedule, uploadedAt: new Date().toISOString() };
  fs.writeFileSync(RESULT_FILE, JSON.stringify(output, null, 2), 'utf-8');

  console.log(`\n${'='.repeat(60)}`);
  console.log(`완료: ${results.length}개 / 실패: ${failed.length}개`);
  console.log(`예약 성공: ${results.filter(r=>r.scheduled).length}개`);
  console.log(`수동 예약 필요: ${needManualSchedule.length}개`);
  console.log(`결과 저장: ${RESULT_FILE}`);
  console.log(`스크린샷: ${SNAP_DIR}`);

  results.forEach(r => {
    const mark = r.scheduled ? '✅' : '⚠';
    console.log(`  ${mark} ${r.date} ${r.hour}:00 | ${r.videoId} | ${r.title}`);
  });

  if (needManualSchedule.length > 0) {
    console.log('\n수동 예약 필요한 영상:');
    needManualSchedule.forEach(v => console.log(`  ${v.videoId} → ${v.date} ${v.hour}:00 KST`));
  }

  await wait(5000);
  await ctx.close();
}

main().catch(e => { console.error('❌ FATAL:', e.message); process.exit(1); });
