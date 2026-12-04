#!/usr/bin/env node
/**
 * daily_runner.js — 12개 섹션 하루 6개씩 예약발행 (홀/짝 그룹 교대)
 *
 * 사용법:
 *   node scripts/daily_runner.js                    # 브라우저 모드 (제미나이 웹, Gem)
 *   node scripts/daily_runner.js --from 3           # 3번째 섹션부터 재개
 *   node scripts/daily_runner.js --only economy,health  # 특정 섹션만
 *   node scripts/daily_runner.js --date 2026-09-05  # 소급 발행 (해당 날짜 05:00 기준, 과거면 즉시 공개)
 *
 * 예약발행 원리:
 *   - 그룹 1(홀수날): latest-tech, economy, society, humanities, entertainment, japan-trends
 *   - 그룹 2(짝수날): health, it-devices, kr-realestate, world-travel, sports, us-trends
 *   - 각 글의 publishDate = 07:00, 07:30, ..., 09:30 KST (30분 간격 × 6개)
 *   - Hugo 빌드 시 publishDate가 지난 글만 포함
 *   - scheduled-deploy.yml 이 30분마다 재빌드 → 글 하나씩 공개
 */

import { runForSection, setGeminiBrowserSession } from './agent_core.js';
import { SECTIONS, getSectionById, getHealthSubtopic } from './sections.js';
import { sendTelegram } from './telegram.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { writeFileSync, mkdirSync, appendFileSync, existsSync } from 'fs';
import { spawn, execFileSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// ── 파일 로그 (Task Scheduler 실행 시 콘솔 출력이 사라지므로 파일에도 기록) ──
const LOG_DIR  = path.join(__dirname, '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, `runner-${new Date().toISOString().slice(0, 10)}.log`);
mkdirSync(LOG_DIR, { recursive: true });

const log = (emoji, msg) => {
  const line = `[${new Date().toISOString()}] ${emoji}  ${msg}`;
  console.log(line);
  try { appendFileSync(LOG_FILE, line + '\n', 'utf8'); } catch {}
};

/**
 * 날짜(또는 오늘) 기준 홀/짝으로 발행 그룹 결정
 * 홀수 날 → 그룹 1 (latest-tech, economy, society, humanities, entertainment)
 * 짝수 날 → 그룹 2 (health, it-devices, kr-realestate, world-travel, sports)
 */
function getTodayGroup(baseDate) {
  const d = baseDate || new Date(Date.now() + 9 * 60 * 60 * 1000);
  const day = d instanceof Date ? d.getUTCDate() : new Date(d).getUTCDate();
  return day % 2 === 1 ? 1 : 2;
}

/**
 * 지정 날짜의 KST 05:00 기준 + index * 30분 오프셋 ISO 날짜
 * baseDate가 과거이면 즉시 공개, 미래이면 예약 발행
 */
function getPublishDate(sectionIndex, baseDate) {
  let target;
  if (baseDate) {
    // 지정 날짜 KST 05:00
    const [y, m, d] = baseDate.split('-').map(Number);
    target = new Date(Date.UTC(y, m - 1, d, -4, 0, 0)); // KST 05:00 = UTC 전날 20:00
  } else {
    const now = new Date();
    target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
    target.setMinutes(target.getMinutes() - 240);
  }
  target.setMinutes(target.getMinutes() + sectionIndex * 30);
  const kst = new Date(target.getTime() + 9 * 60 * 60 * 1000);
  const p   = (n) => String(n).padStart(2, '0');
  return (
    `${kst.getUTCFullYear()}-${p(kst.getUTCMonth() + 1)}-${p(kst.getUTCDate())}` +
    `T${p(kst.getUTCHours())}:${p(kst.getUTCMinutes())}:00+09:00`
  );
}

/**
 * 즉시 발행용: 현재 시각 + index * 30분 오프셋 ISO 날짜 (오늘 날짜, 과거 시각도 Hugo가 즉시 공개)
 */
function getNowPublishDate(sectionIndex) {
  const now = new Date(Date.now() + sectionIndex * 30 * 60 * 1000);
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const p   = (n) => String(n).padStart(2, '0');
  return (
    `${kst.getUTCFullYear()}-${p(kst.getUTCMonth() + 1)}-${p(kst.getUTCDate())}` +
    `T${p(kst.getUTCHours())}:${p(kst.getUTCMinutes())}:00+09:00`
  );
}

// ── 비정상 종료 감지 → 텔레그램 알림 ────────────────────────────────────
let _runnerDone = false;
const _crashAlert = async (reason, detail = '') => {
  if (_runnerDone) return;
  try {
    const msg = `⚠️ daily_runner 비정상 종료!\n원인: ${reason}\n${detail}\n→ 포스팅 누락 가능. 수동 점검 필요.`;
    const logLine = `[${new Date().toISOString()}] ⚠️  CRASH: ${reason} ${detail}`;
    try { appendFileSync(LOG_FILE, logLine + '\n', 'utf8'); } catch {}
    await sendTelegram(msg);
  } catch {}
};
process.on('uncaughtException', async (err) => {
  await _crashAlert('uncaughtException', err.message);
  process.exit(1);
});
process.on('unhandledRejection', async (reason) => {
  await _crashAlert('unhandledRejection', String(reason));
  process.exit(1);
});
process.on('SIGTERM', async () => {
  await _crashAlert('SIGTERM (강제 종료)');
  process.exit(1);
});

async function main() {
  const args    = process.argv.slice(2);
  const publishNow = args.includes('--now'); // 예약 없이 즉시 발행 (재발행/복구용)

  // --date YYYY-MM-DD : 소급 발행 날짜 지정 (해당 날짜 05:00으로 발행, 과거면 즉시 공개)
  const dateArg = (() => {
    const i = args.findIndex(a => a.startsWith('--date=') || a === '--date');
    if (i < 0) return null;
    const val = args[i].includes('=') ? args[i].split('=')[1] : args[i + 1];
    return /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : null;
  })();

  // --from N : N번째(1-based)부터 재개
  const fromIdx = (() => {
    const i = args.indexOf('--from');
    return i >= 0 ? Math.max(0, Number(args[i + 1]) - 1) : 0;
  })();

  // --only a,b : 특정 섹션만
  const onlyIds = (() => {
    const i = args.indexOf('--only');
    return i >= 0 ? args[i + 1].split(',').map((s) => s.trim()) : null;
  })();

  // 그룹 자동 선택 (홀수 날=1, 짝수 날=2) — --only 또는 --from 시 무시
  // group: 0 섹션(trending-picks 등)은 매일 실행 — 그룹 섹션 뒤에 추가
  const todayGroup = getTodayGroup(dateArg ? new Date(dateArg + 'T12:00:00+09:00') : null);
  const dailySections = SECTIONS.filter(s => s.group === 0);
  const targetSections = onlyIds
    ? onlyIds.map((id) => getSectionById(id)).filter(Boolean)
    : fromIdx > 0
      ? [...SECTIONS.filter(s => s.group === todayGroup), ...dailySections].slice(fromIdx)
      : [...SECTIONS.filter(s => s.group === todayGroup), ...dailySections];

  // ── 브라우저 모드 초기화 ────────────────────────────────────────────────
  const gemUrl = process.env.GEMINI_GEM_URL || null;
  if (gemUrl) {
    const { GeminiSession } = await import('./gemini_browser.js');
    const geminiSession = new GeminiSession({ headless: !!process.env.CI, gemUrl });
    await geminiSession.init();
    setGeminiBrowserSession(geminiSession);
    const modeLabel = gemUrl.includes('/notebook/') ? 'Notebook 모드' : 'Gem 모드';
    log('💎', `${modeLabel}: ${gemUrl}`);
  } else {
    log('⚠️', 'GEMINI_GEM_URL 미설정 → Claude API 전용 모드');
  }

  log('🚀', `daily_runner 시작 — 그룹 ${todayGroup} / ${targetSections.length}개 섹션`);
  log('📅', publishNow ? `즉시 발행 모드 (30분 간격)` : `예약 발행: 05:00~07:30 KST (다음날, 30분 간격)`);
  console.log('');

  // ── 텔레그램 시작 알림 ──────────────────────────────────────────────────
  const startDate = new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
  const tomorrowStr = (() => {
    const t = new Date(); t.setDate(t.getDate() + 1);
    return t.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
  })();
  await sendTelegram(
    `🚀 트렌드줌 ${publishNow ? '즉시발행' : '예약발행'} 작업 시작!\n` +
    `📅 작업일: ${startDate}\n` +
    `📂 그룹 ${todayGroup} (${targetSections.map(s=>s.name).join(', ')})\n` +
    `⏰ ${publishNow ? '즉시 발행 (30분 간격)' : `발행 예정: ${tomorrowStr} 05:00~07:30 KST`}\n` +
    `📝 총 ${targetSections.length}개 고품질 포스팅 진행합니다.`
  );

  const healthSubtopic = getHealthSubtopic();
  let successCount = 0, failCount = 0;
  const publishedPosts = []; // 성공한 포스트 목록 (텔레그램 알림용)

  for (let i = 0; i < targetSections.length; i++) {
    const section   = targetSections[i];
    const globalIdx = targetSections.findIndex((s) => s.id === section.id);
    const dateStr   = publishNow ? getNowPublishDate(i) : getPublishDate(globalIdx, dateArg);
    const subtopic  = section.id === 'health' ? healthSubtopic : null;

    log('📰', `[${i + 1}/${targetSections.length}] ${section.name}${subtopic ? ` (${subtopic})` : ''}`);
    log('📅', `발행 예약: ${dateStr}`);

    let sectionSuccess = false;
    // 최대 3회 시도 (첫 실패 시 3분 후 재시도)
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const result = await runForSection(section, { subtopic, dateOverride: dateStr, skipSns: false });
        successCount++;
        if (result?.title && result?.slug) {
          publishedPosts.push({ ...result, sectionId: section.id });
        } else if (result === undefined) {
          // 이미 존재하는 포스팅 스킵 — 성공으로 간주
          log('⏭️', `${section.name}: 이미 발행된 포스팅 스킵`);
        }
        sectionSuccess = true;
        break;
      } catch (err) {
        log('❌', `${section.name} 실패 (시도 ${attempt}/3): ${err.message}`);
        if (process.env.DEBUG) appendFileSync(LOG_FILE, err.stack + '\n', 'utf8');
        if (attempt < 3) {
          log('⏳', '3분 후 재시도...');
          await new Promise((resolve) => setTimeout(resolve, 3 * 60 * 1000));
        }
      }
    }

    if (!sectionSuccess) failCount++;

    // 마지막 섹션이 아니면 대기 (SECTION_DELAY_MIN으로 조정 가능, 기본 20분)
    if (i < targetSections.length - 1) {
      const delayMin = Number(process.env.SECTION_DELAY_MIN ?? 20);
      log('⏸️', `다음 섹션까지 ${delayMin}분 대기...`);
      await new Promise((resolve) => setTimeout(resolve, delayMin * 60 * 1000));
    }
  }

  // ── 브라우저 정리 ────────────────────────────────────────────────────────
  if (geminiSession) {
    await geminiSession.close();
    log('🔒', '브라우저 세션 종료');
  }

  console.log('\n' + '='.repeat(60));
  log('🎉', `완료 — 성공 ${successCount}개 / 실패 ${failCount}개`);
  console.log('='.repeat(60));

  // ── posts_log.json 저장 (verify_posts.js가 다음날 읽음) ─────────────────
  savePostsLog(publishedPosts, targetSections.length);

  // ── IndexNow 즉시 색인 요청 (Bing / Yahoo / DuckDuckGo) ─────────────────
  if (publishedPosts.length > 0) await submitIndexNow(publishedPosts);

  // ── 핑 서비스 (WebSub / Ping-O-Matic / Naver) — Google 빠른 크롤링 유도 ──
  if (publishedPosts.length > 0) {
    try {
      const { default: pingMain } = await import('./ping_services.mjs');
      await pingMain();
      log('📡', '핑 서비스 제출 완료 (WebSub + Ping-O-Matic + Naver)');
    } catch (err) {
      log('⚠️', `핑 서비스 실패 (IndexNow는 성공): ${err.message}`);
    }
  }

  // ── YouTube Shorts 자동 생성 + 업로드 (trending-picks 포스팅 완료 시) ────
  const tpPost = publishedPosts.find(p => p.sectionId === 'trending-picks');
  if (tpPost) {
    log('🎬', `YouTube Shorts 생성 시작: ${tpPost.slug}`);
    try {
      const { generate } = await import('./yt_make_shorts.mjs');
      const mp4Path = await generate(tpPost.slug);
      log('✅', `Shorts 영상 생성 완료: ${mp4Path}`);

      // yt_upload.mjs — child process로 실행 (Playwright 별도 프로세스 필요)
      // stdout 캡처해서 VIDEO_ID 추출 → yt_comment.mjs 자동 호출
      const videoId = await new Promise((resolve) => {
        const rawTitle = tpPost.title || '트렌드 상품 추천 TOP3';
        const hookSeed = [...rawTitle].reduce((a, c) => a + c.charCodeAt(0), 0);
        const ytHooks = [
          `이거 모르면 손해💸 ${rawTitle}`,
          `${rawTitle} 솔직 비교 (충격 결과)`,
          `요즘 가장 많이 팔리는 ${rawTitle}`,
          `${rawTitle} 1분 완벽 정리 ✅`,
          `사기 전에 꼭 보세요 ${rawTitle}`,
        ];
        const title  = ytHooks[hookSeed % ytHooks.length].slice(0, 100);
        const tagStr = rawTitle.replace(/\s+/g, '').replace(/[^가-힣a-zA-Z0-9]/g, '');
        const desc   = `${rawTitle}\n\n지금 가장 많이 팔리는 TOP3 직접 비교했어요! 쿠팡 최저가 링크는 설명란에서 확인해봐 👇\n\n#Shorts #쿠팡추천 #${tagStr} #트렌드줌`;
        const proc   = spawn(process.execPath, [
          path.join(__dirname, 'yt_upload.mjs'), mp4Path, title, desc,
        ], { cwd: path.join(__dirname, '..'), stdio: ['inherit', 'pipe', 'inherit'] });
        let out = '';
        proc.stdout.on('data', d => { process.stdout.write(d); out += d; });
        proc.on('close', code => {
          if (code === 0) {
            log('✅', 'YouTube 업로드 완료');
          } else {
            log('⚠️', `YouTube 업로드 실패 (exit ${code}) — 재업로드 큐 등록`);
            addPendingUpload(tpPost.slug);
          }
          const m = out.match(/VIDEO_ID:([a-zA-Z0-9_-]+)/);
          resolve(m ? m[1] : null);
        });
      });

      // 업로드 성공 시 재업로드 큐에서 제거
      if (videoId && videoId !== 'unknown') removePendingUpload(tpPost.slug);

      // 업로드 성공 + video ID 확인 시 쿠팡 링크 댓글 달기
      if (videoId && videoId !== 'unknown') {
        log('💬', `쿠팡 링크 댓글 달기: ${videoId}`);
        await new Promise((resolve) => {
          const proc = spawn(process.execPath, [
            path.join(__dirname, 'yt_comment.mjs'), videoId, tpPost.slug,
          ], { cwd: path.join(__dirname, '..'), stdio: 'inherit' });
          proc.on('close', code => {
            if (code === 0) log('✅', '댓글 게시 완료');
            else            log('⚠️', '댓글 게시 실패 (업로드는 성공)');
            resolve();
          });
        });
      }
    } catch (err) {
      log('⚠️', `YouTube Shorts 실패 (포스팅은 정상): ${err.message}`);
    }
  }

  // ── 텔레그램 완료 알림 ──────────────────────────────────────────────────
  await sendTelegramDailyReport(publishedPosts, successCount, failCount, publishNow);

  // ── 스레드 자동 연동 ────────────────────────────────────────────────────
  // --now 모드(즉시 발행)일 때만 자동 실행. 예약 발행 모드에서는 포스팅이
  // 07:00~09:00 KST에 공개되므로 threads_poster는 /threads-post 스킬(10:00 KST)로 실행.
  const threadsScript = path.join(__dirname, 'threads_poster.js');
  const connectChromeScript = path.join(__dirname, 'connect_chrome.js');
  if (successCount > 0 && publishNow) {
    if (existsSync(threadsScript) && existsSync(connectChromeScript)) {
      log('🧵', '스레드 게시 + 스하리 자동 시작 (--now 모드)...');
      const threadsProc = spawn(process.execPath, [threadsScript], {
        cwd:   path.join(__dirname, '..'),
        stdio: 'inherit',
        detached: false,
      });
      await new Promise((resolve) => threadsProc.on('close', resolve));
      log('✅', '스레드 게시 + 스하리 완료');
    } else {
      log('⏸️', '스레드 보류 중 (connect_chrome.js 없음) — 스킵');
    }
  } else if (successCount > 0) {
    log('📌', '예약 발행 모드 — threads_poster는 10:00 KST /threads-post 스킬로 별도 실행');
  }

  // ── 네이버 블로그 미러링 (쿠키 파일이 있을 때만 자동 실행) ─────────────────
  const naverCookiePath = path.join(__dirname, '..', 'data', 'naver-cookies.json');
  if (successCount > 0 && existsSync(naverCookiePath)) {
    log('🗞️', '네이버 블로그 미러링 시작...');
    await new Promise((resolve) => {
      const proc = spawn(process.execPath, [path.join(__dirname, 'naver_mirror.mjs')], {
        cwd: path.join(__dirname, '..'), stdio: 'inherit', detached: false,
      });
      proc.on('close', (code) => {
        log(code === 0 ? '✅' : '⚠️', `네이버 미러링 종료 (코드: ${code})`);
        resolve();
      });
      proc.on('error', (err) => { log('⚠️', `네이버 미러링 오류: ${err.message}`); resolve(); });
    });
  }

  // ── 이미지 누락 자동 복구 (포스팅 완료 직후 항상 실행) ───────────────────
  if (successCount > 0) {
    log('🖼️', '이미지 누락 최종 점검 자동 실행 중...');
    await new Promise((resolve) => {
      const fixProc = spawn(process.execPath, [path.join(__dirname, 'fix_missing_images.mjs')], {
        cwd: path.join(__dirname, '..'),
        stdio: 'inherit',
        detached: false,
      });
      fixProc.on('close', (code) => {
        if (code === 0) log('✅', '이미지 누락 점검 완료');
        else log('⚠️', `이미지 누락 점검 종료 (코드: ${code})`);
        resolve();
      });
      fixProc.on('error', (err) => {
        log('⚠️', `이미지 누락 점검 실행 오류: ${err.message}`);
        resolve();
      });
    });

    // fix_missing_images가 생성한 이미지 파일이 있으면 커밋 + 푸시
    const ROOT = path.join(__dirname, '..');
    try {
      execFileSync('git', ['add', 'content/'], { cwd: ROOT, stdio: 'pipe' });
      const staged = execFileSync('git', ['diff', '--cached', '--name-only'], { cwd: ROOT }).toString().trim();
      if (staged) {
        execFileSync('git', ['commit', '-m', 'fix: 누락 이미지 자동 복구'], { cwd: ROOT, stdio: 'inherit' });
        execFileSync('git', ['push'], { cwd: ROOT, stdio: 'inherit' });
        log('✅', '누락 이미지 복구 커밋 & 푸시 완료');
        await sendTelegram('🖼️ 누락 이미지 자동 복구 완료 — GitHub 재배포 시작');
      } else {
        log('✅', '누락 이미지 없음 — 모든 이미지 정상');
      }
    } catch (err) {
      log('⚠️', `이미지 복구 커밋 실패: ${err.message}`);
    }
  }

  _runnerDone = true;
}

// ── IndexNow — 발행된 URL을 빙/야후/덕덕고에 즉시 제출 ─────────────────────
async function submitIndexNow(posts) {
  if (!posts.length) return;
  const key     = 'c025a607af5dbc0a7c80e1a5058761ad';
  const baseUrl = (process.env.BLOG_BASE_URL ?? 'https://bimil.site').replace(/\/$/, '');
  const urlList = posts
    .filter(p => p.slug && p.sectionDir)
    .map(p => `${baseUrl}/posts/${p.sectionDir}/${p.slug}/`);
  if (!urlList.length) return;
  try {
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host:        'bimil.site',
        key,
        keyLocation: `${baseUrl}/${key}.txt`,
        urlList,
      }),
    });
    log('🔍', `IndexNow 제출 완료 (HTTP ${res.status}): ${urlList.length}개 URL → Bing/Yahoo/DuckDuckGo`);
  } catch (err) {
    log('⚠️', `IndexNow 제출 실패: ${err.message}`);
  }
}

function savePostsLog(posts, totalCount) {
  try {
    const baseUrl  = (process.env.BLOG_BASE_URL ?? 'https://bimil.site').replace(/\/$/, '');
    const tomorrow = (() => { const t = new Date(); t.setDate(t.getDate() + 1); return t.toISOString().slice(0, 10); })();
    const dataDir  = path.join(__dirname, '..', 'data');
    mkdirSync(dataDir, { recursive: true });
    const logData = {
      date:         tomorrow,
      generatedAt:  new Date().toISOString(),
      publishWindow: `${tomorrow} 05:00~07:30 KST`,
      totalCount,
      posts: posts.map((p, i) => ({
        title:      p.title,
        slug:       p.slug,
        sectionDir: p.sectionDir,
        url:        `${baseUrl}/posts/${p.sectionDir}/${p.slug}/`,
        publishTime: `0${5 + Math.floor(i / 2)}:${i % 2 === 0 ? '00' : '30'} KST`,
      })),
    };
    writeFileSync(path.join(dataDir, 'posts_log.json'), JSON.stringify(logData, null, 2), 'utf8');
    log('💾', 'posts_log.json 저장 완료');
  } catch (err) {
    log('⚠️', `posts_log 저장 실패: ${err.message}`);
  }
}

// ── YouTube 재업로드 큐 관리 ──────────────────────────────────────────────
const PENDING_YT_PATH = path.join(__dirname, '..', 'data', 'pending_yt_upload.json');
function addPendingUpload(slug) {
  try {
    const list = existsSync(PENDING_YT_PATH)
      ? JSON.parse(readFileSync(PENDING_YT_PATH, 'utf8'))
      : [];
    if (!list.includes(slug)) { list.push(slug); writeFileSync(PENDING_YT_PATH, JSON.stringify(list, null, 2)); }
    log('📋', `재업로드 큐 등록: ${slug}`);
  } catch {}
}
function removePendingUpload(slug) {
  try {
    if (!existsSync(PENDING_YT_PATH)) return;
    const list = JSON.parse(readFileSync(PENDING_YT_PATH, 'utf8')).filter(s => s !== slug);
    writeFileSync(PENDING_YT_PATH, JSON.stringify(list, null, 2));
  } catch {}
}

async function sendTelegramDailyReport(posts, successCount, failCount, publishNow = false) {
  const baseUrl  = (process.env.BLOG_BASE_URL ?? 'https://bimil.site').replace(/\/$/, '');
  const tomorrow = (() => { const t = new Date(); t.setDate(t.getDate() + 1); return t.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }); })();
  const todayStr = new Date().toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

  const lines = [
    `✅ 트렌드줌 ${publishNow ? '즉시발행' : '예약발행'} 완료!`,
    `📅 ${publishNow ? `발행 완료: ${todayStr} (즉시 공개)` : `발행 예정: ${tomorrow} 05:00~07:30 KST`}`,
    `성공 ${successCount}개 / 실패 ${failCount}개`,
    '',
  ];

  posts.forEach((p, i) => {
    const url = `${baseUrl}/posts/${p.sectionDir}/${p.slug}/`;
    lines.push(`${i + 1}. ${p.title}`);
    lines.push(`   ${url}`);
  });

  lines.push('', `🔗 블로그: ${baseUrl}/`);

  await sendTelegram(lines.join('\n'));
  log('📱', '텔레그램 완료 알림 전송');
}

main().catch((err) => {
  console.error('❌ daily_runner 치명적 오류:', err.message);
  process.exit(1);
});
