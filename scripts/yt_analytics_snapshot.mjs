/**
 * yt_analytics_snapshot.mjs — YouTube Studio 채널 분석 + 각 Shorts 성과 수집
 */
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import os from 'os';

const SESSION = path.join(os.homedir(), '.yt-ekaledma-session');
const SNAP_DIR = 'data/3_screenshots';
const wait = ms => new Promise(r => setTimeout(r, ms));

async function snap(page, name) {
  const p = `${SNAP_DIR}/analytics_${name}.png`;
  await page.screenshot({ path: p, fullPage: false });
  console.log(`📸 ${p}`);
}

async function main() {
  const ctx = await chromium.launchPersistentContext(SESSION, {
    headless: false,
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--no-first-run', '--disable-blink-features=AutomationControlled'],
    viewport: { width: 1400, height: 900 },
  });

  const page = await ctx.newPage();

  // 1. YouTube Studio 채널 전환 → @dmalog
  console.log('🔑 YouTube Studio 접속...');
  await page.goto('https://studio.youtube.com', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await wait(3000);
  await snap(page, '00_dashboard');

  // 채널 확인 (타이틀에서 채널명 읽기)
  const channelName = await page.locator('#channel-title, yt-channel-title-container, ytd-topbar-logo-renderer').first().textContent().catch(() => '');
  console.log('현재 채널:', channelName.trim());

  // 2. 채널 분석 - 개요
  console.log('\n📊 채널 분석 이동...');
  await page.goto('https://studio.youtube.com/channel/analytics/tab-overview/period-default', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await wait(4000);
  await snap(page, '01_overview');

  // 3. 채널 분석 - 도달범위 (노출수/CTR)
  await page.goto('https://studio.youtube.com/channel/analytics/tab-reach/period-default', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await wait(3000);
  await snap(page, '02_reach');

  // 4. 채널 분석 - 참여도 (평균 시청 지속 시간/이탈률)
  await page.goto('https://studio.youtube.com/channel/analytics/tab-engagement/period-default', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await wait(3000);
  await snap(page, '03_engagement');

  // 5. 콘텐츠 목록 - 최근 Shorts 성과
  console.log('\n📋 콘텐츠 목록 이동...');
  await page.goto('https://studio.youtube.com/channel/videos/shorts', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await wait(4000);
  await snap(page, '04_shorts_list');

  // 콘텐츠 텍스트 추출
  const rows = await page.locator('ytcp-video-row, #video-list ytcp-video-row-v2').all().catch(() => []);
  const results = [];
  for (const row of rows.slice(0, 10)) {
    const title = await row.locator('[title]').first().getAttribute('title').catch(() => '');
    const views = await row.locator('.view-count, [class*="view"]').first().textContent().catch(() => '');
    results.push({ title: title?.trim(), views: views?.trim() });
  }
  if (results.length) {
    console.log('\n최근 Shorts:');
    results.forEach((r, i) => console.log(`  ${i+1}. ${r.title} | ${r.views}`));
  }

  // 6. 가장 최근 Shorts 개별 분석
  const videoLinks = await page.locator('a[href*="/video/"]').all().catch(() => []);
  if (videoLinks.length > 0) {
    const firstHref = await videoLinks[0].getAttribute('href').catch(() => null);
    if (firstHref) {
      const videoId = firstHref.match(/\/video\/([^/]+)/)?.[1];
      if (videoId) {
        console.log(`\n🎬 첫 번째 영상 분석: ${videoId}`);
        await page.goto(`https://studio.youtube.com/video/${videoId}/analytics/tab-overview/period-default`, {
          waitUntil: 'domcontentloaded', timeout: 30000
        });
        await wait(4000);
        await snap(page, '05_video_analytics');

        // 시청 지속 시간 탭
        await page.goto(`https://studio.youtube.com/video/${videoId}/analytics/tab-engagement/period-default`, {
          waitUntil: 'domcontentloaded', timeout: 30000
        });
        await wait(3000);
        await snap(page, '06_video_retention');
      }
    }
  }

  // 7. 결과 저장
  const report = {
    timestamp: new Date().toISOString(),
    channelName: channelName.trim(),
    topShorts: results,
  };
  fs.writeFileSync('data/yt_analytics_report.json', JSON.stringify(report, null, 2));
  console.log('\n✅ 분석 완료 → data/yt_analytics_report.json');
  console.log('📸 스크린샷: data/3_screenshots/analytics_*.png');

  await ctx.close();
}

main().catch(e => { console.error('💥', e.message); process.exit(1); });
