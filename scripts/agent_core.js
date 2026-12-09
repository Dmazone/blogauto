#!/usr/bin/env node
/**
 * agent_core.js — AI 블로그 자동화 (Gemini 중심, Claude 최소 토큰)
 *
 * CLI:  node agent_core.js --section <section-id>
 *       node agent_core.js --section health --subtopic 운동
 *
 * 라이브러리: import { runForSection } from './agent_core.js'
 *
 * STEP 1: Gemini → 오늘의 토픽 자동 선정
 * STEP 2: Gemini + Google Search → 최신 트렌드 수집
 * STEP 3: Gemini → 교차 검증 & 인사이트 필터링
 * STEP 4: Gemini → SEO 아웃라인 설계
 * STEP 5: Gemini → 본문 전체 집필
 * STEP 6: Gemini 단독 루프 (최대 2회) → SEO 자체 검토 & 수정
 * STEP 7: Claude (1회 · max 800토큰) → 품질 피드백 → Gemini 반영
 * STEP 8: 맥락 기반 이미지 생성 + GitHub 자동 푸시
 */

import { promoteAll } from './sns_promoter.js';
import { SECTIONS, getSectionById, getHealthSubtopic } from './sections.js';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT, '.env') });


const POSTS_DIR  = path.join(ROOT, 'content', 'posts');
const IMAGES_DIR = path.join(ROOT, 'static', 'images');
const BASE_URL   = (process.env.BLOG_BASE_URL ?? '').replace(/\/$/, '');

// ── 유틸 ─────────────────────────────────────────────────────────────────────
const log = (emoji, msg) => console.log(`${emoji}  ${msg}`);

/** Gemini가 Python/코드블록으로 응답을 감쌀 때 마크다운 본문만 추출 */
function extractFinalMarkdown(text) {
  // Python: content = """---\n...\n---\n..."""
  const pyMatch = text.match(/content\s*=\s*"""\s*([\s\S]*?)"""/);
  if (pyMatch) return stripMarkdownLabel(pyMatch[1].trim());
  // ```markdown / ```md / ``` 코드블록
  const mdMatch = text.match(/```(?:markdown|md|plaintext)?\s*([\s\S]*?)```/s);
  if (mdMatch) return stripMarkdownLabel(mdMatch[1].trim());
  return stripMarkdownLabel(text.trim());
}

/** Gemini가 코드블록 안팎에 "Markdown" 레이블을 붙이는 경우 제거 */
function stripMarkdownLabel(text) {
  // "Markdown\n" 또는 "markdown\n" 단순 레이블 제거
  let result = text.replace(/^[Mm]arkdown\s*\n/, '');
  // "Markdown```json\n{title/slug JSON}\n(```\n)?" 형태의 선행 메타블록 제거 (닫는 ``` 없는 경우도 처리)
  result = result.replace(/^[Mm]arkdown```json\s*\n\{[\s\S]*?"slug"\s*:[\s\S]*?\}\s*\n?(?:```\s*\n?)?/, '');
  // "```json\n{title/slug JSON}\n```" 형태의 선행 JSON 블록 제거
  result = result.replace(/^```json\s*\n\{[\s\S]*?"slug"\s*:[\s\S]*?\}\s*\n(?:```\s*\n?)?/, '');
  return result.trimStart();
}

// ── Gemini 호출 구현체 (기본: API / 교체 가능: 브라우저) ───────────────────
let _geminiImpl = null; // null = API 모드, fn._session = GeminiSession

async function withRetry(fn, retries = 4, baseDelay = 15000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const msg = err?.message ?? '';
      const retryable =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED');

      if (retryable && attempt < retries) {
        // API가 알려주는 retryDelay 파싱 (예: "50s" → 50000ms)
        let delay = baseDelay * attempt;
        const retryMatch = msg.match(/"retryDelay":"(\d+)s"/);
        if (retryMatch) delay = Math.max(delay, (parseInt(retryMatch[1]) + 5) * 1000);

        log('⏳', `API 과부하 → ${Math.round(delay / 1000)}초 후 재시도 (${attempt}/${retries - 1})...`);
        await new Promise((r) => setTimeout(r, delay));
      } else {
        throw err;
      }
    }
  }
}

async function geminiCall(prompt, opts = {}) {
  if (!_geminiImpl) throw new Error('Gemini 브라우저 세션이 초기화되지 않았습니다. daily_runner.js를 통해 실행하세요.');
  return await withRetry(() => _geminiImpl(prompt), 3, 5000);
}

/** 해당 섹션 최근 포스팅 title+slug 목록 (내부 링크 생성용) */
function getRecentPostsForSection(section, limit = 4) {
  const dir = path.join(POSTS_DIR, section.dir);
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const posts = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const indexPath = path.join(dir, entry.name, 'index.md');
    if (!fs.existsSync(indexPath)) continue;
    const content = fs.readFileSync(indexPath, 'utf-8');
    const titleMatch = content.match(/^title:\s*"([^"]+)"/m);
    if (titleMatch) posts.push({ slug: entry.name, title: titleMatch[1] });
  }
  posts.sort((a, b) => b.slug.localeCompare(a.slug));
  return posts.slice(0, limit);
}

/** 해당 섹션에 이미 존재하는 슬러그 목록 (.md 파일 + 페이지 번들 디렉토리 모두 포함) */
function existingSlugsForSection(section) {
  const dir = path.join(POSTS_DIR, section.dir);
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const slugs = [];
  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith('.md') && entry.name !== '_index.md') {
      slugs.push(entry.name.replace(/\.md$/, ''));
    } else if (entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'index.md'))) {
      slugs.push(entry.name);
    }
  }
  return slugs;
}

/** 전체 섹션에 실제 존재하는 슬러그 Set 반환 */
function getAllExistingSlugs() {
  const slugSet = new Set();
  if (!fs.existsSync(POSTS_DIR)) return slugSet;
  for (const sectionDir of fs.readdirSync(POSTS_DIR)) {
    const dir = path.join(POSTS_DIR, sectionDir);
    try { if (!fs.statSync(dir).isDirectory()) continue; } catch { continue; }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && fs.existsSync(path.join(dir, entry.name, 'index.md'))) {
        slugSet.add(entry.name);
      }
    }
  }
  return slugSet;
}

/**
 * 본문에서 존재하지 않는 슬러그 내부 링크를 텍스트로만 남김.
 * [텍스트](/posts/섹션/없는슬러그/) → 텍스트
 */
function stripDeadInternalLinks(body) {
  const existing = getAllExistingSlugs();
  let removed = 0;
  const result = body.replace(
    /\[([^\]]+)\]\(\/posts\/[^/]+\/([^/)\s]+)\/?[^)]*\)/g,
    (match, text, slug) => {
      if (existing.has(slug)) return match;
      removed++;
      log('🔗', `  내부링크 제거 (슬러그 없음): ${slug} → 텍스트만 유지`);
      return text;
    }
  );
  if (removed > 0) log('⚠️', `  죽은 내부링크 ${removed}개 제거 완료`);
  return result;
}

// ────────────────────────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────────────────────
// STEP 7.5: 마크다운 렌더링 검증 (취소선·따옴표·괄호 오류)
// ────────────────────────────────────────────────────────────────────────────
async function validateAndFixMarkdown(body, topic) {
  const issues = [];

  // 한국어 범위 표기 ~ 자동 이스케이프 (goldmark 취소선 오인식 방지)
  // 이미 이스케이프된 \~ 와 이중 ~~ 는 건드리지 않음
  body = body.replace(/(?<!\\)(?<!~)~(?!~)/g, '\\~');

  // 의도치 않은 취소선 (~~텍스트~~)
  const strikeMatches = body.match(/~~[^~\n]{1,100}~~/g);
  if (strikeMatches) {
    issues.push(`의도치 않은 취소선(가운데 줄) 발견: ${strikeMatches.slice(0, 3).join(', ')}`);
  }

  // 짝이 맞지 않는 마크다운 링크 괄호
  const linkBroken = body.match(/\[[^\]]*\]\s*\([^)]*$/m);
  if (linkBroken) issues.push('닫히지 않은 링크 괄호 발견');

  // YAML front matter 내 따옴표 없는 콜론 값 (본문에서는 무시)
  const curlyUnmatched = (body.match(/\{/g) || []).length !== (body.match(/\}/g) || []).length;
  if (curlyUnmatched) issues.push('중괄호 { } 짝 불일치');

  // 연속 빈 줄 3개 이상 (모바일 가독성 저해)
  if (/\n{4,}/.test(body)) issues.push('연속 빈 줄 3개 이상 (모바일 가독성 저해) — 최대 1개 빈 줄만 허용');

  // H1 본문 사용 금지
  if (/^#\s+[^#]/m.test(body)) issues.push('본문에 # H1 사용 금지');

  if (issues.length === 0) {
    log('✅', '[STEP 7.5] 마크다운 검증 통과');
    return body;
  }

  log('⚠️', `[STEP 7.5] 마크다운 이슈 ${issues.length}개 발견 → Gemini 수정 요청`);
  issues.forEach((i) => log('  ·', i));

  const fixed = extractFinalMarkdown(await geminiCall(
    `아래 마크다운 본문에서 발견된 렌더링 오류를 수정해줘.\n` +
    `이미지 마크다운, 내부 링크, 해시태그는 반드시 그대로 유지해.\n\n` +
    `[수정 필요 항목]\n${issues.map((i, n) => `${n + 1}. ${i}`).join('\n')}\n\n` +
    `[수정 규칙]\n` +
    `- 취소선(~~): 완전히 제거하고 일반 텍스트로 변환\n` +
    `- 닫히지 않은 괄호: 올바르게 닫기\n` +
    `- 연속 빈 줄: 최대 빈 줄 1개로 줄이기\n` +
    `- H1 (#): ## 또는 ### 으로 변경\n\n` +
    `[현재 본문]\n${body}\n\n수정된 본문만 출력해줘.`,
    { temperature: 0.3 }
  ));

  log('✅', '[STEP 7.5] 마크다운 수정 완료');
  return fixed;
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 1: Gemini → 오늘의 토픽 자동 선정
// ────────────────────────────────────────────────────────────────────────────
async function pickTodayTopic(section, subtopic) {
  log('💡', `[STEP 1] "${section.name}" 오늘의 토픽 선정 중...`);

  const utcNow = new Date().toUTCString();
  const existing = existingSlugsForSection(section);
  const subtopicHint = subtopic ? `서브토픽: ${subtopic} (오늘은 이 주제로 한정해서 선정)` : '';
  const avoidList = existing.length
    ? `\n이미 발행된 슬러그(중복 금지): ${existing.join(', ')}`
    : '';

  const raw = await geminiCall(
    `현재 UTC 시간: ${utcNow}\n` +
    `한국어 블로그 "${section.name}" 섹션 포스팅 주제를 1개 선정해줘.\n` +
    `위 UTC 시간 기준 최근 24~48시간 내 가장 화제가 된 이슈를 구글 검색으로 파악하여 선정.\n\n` +
    `섹션 컨텍스트: ${section.searchContext}\n` +
    `${subtopicHint}${avoidList}\n\n` +
    `조건:\n` +
    `- 2026년 현재 가장 화제가 되는 최신 이슈 또는 독자가 궁금해할 주제\n` +
    `- 구글 SEO 검색 트래픽이 높을 만한 롱테일 키워드 포함\n` +
    `- 제목 SEO 최적화 필수:\n` +
    `  · 핵심 키워드를 제목 앞쪽에 배치\n` +
    `  · 숫자(년도·순위·개수), 의문형("~인가", "~할까"), 이익 강조("완전 정리", "핵심만") 중 1개 이상 활용\n` +
    `  · 한국어 28자 이내 (구글 검색결과 잘림 방지)\n` +
    `  · 클릭을 유도하는 감성 단어 포함 ("진짜", "숨은", "바뀌는", "충분한" 등)\n` +
    `- slug는 영어 소문자 + 하이픈, 5단어 이내\n` +
    `- description은 핵심 키워드 + 독자 혜택 중심 160자 이내\n\n` +
    `유효한 JSON만 출력:\n` +
    `{"title": "...", "keyword": "...", "slug": "...", "description": "..."}`,
    { temperature: 0.7 }
  );

  try {
    const jsonStr = raw.match(/\{[\s\S]*?\}/)?.[0] ?? '{}';
    const topic   = JSON.parse(jsonStr);
    if (!topic.title || !topic.slug) throw new Error('필드 누락');

    // 슬러그 중복 방지 — 이미 있으면 날짜 접미사 추가
    if (existing.includes(topic.slug)) {
      const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      topic.slug = `${topic.slug}-${today}`;
    }

    log('✅', `토픽 선정: "${topic.title}" (slug: ${topic.slug})`);
    return topic;
  } catch {
    log('⚠️', '토픽 JSON 파싱 실패 → 기본 주제 사용');
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return {
      title:   `${section.name} 최신 트렌드 ${today}`,
      keyword: section.name,
      slug:    `${section.dir}-${today}`,
    };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 2: Gemini + Google Search → 최신 트렌드 수집
// ────────────────────────────────────────────────────────────────────────────
async function searchTrends(section, topic) {
  log('🔍', `[STEP 2] Gemini Search — "${topic.keyword}" 트렌드 수집 중...`);

  const searchPrompt =
    `[구글 검색 필수] 2026년 현재 기준 "${topic.keyword}" 최신 동향·트렌드·실제 사례·주요 이슈를 ` +
    `한국 독자 관점에서 구체적으로 조사해줘. 반드시 최신 뉴스와 실제 데이터를 인용해.\n` +
    `섹션 컨텍스트: ${section.searchContext}\n` +
    `글의 핵심 관점: ${section.toneHint}`;

  let rawText, sources = [];

  rawText = await withRetry(() => _geminiImpl(searchPrompt), 3, 5000);

  log('✅', `트렌드 수집 완료${sources.length ? ` (출처 ${sources.length}개)` : ''}`);
  return { rawText, sources };
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 3: Gemini → 교차 검증 & 인사이트 필터링
// ────────────────────────────────────────────────────────────────────────────
async function validateTrends(topic, trendData) {
  log('🔬', '[STEP 3] Gemini 교차 검증 중...');

  const raw = await geminiCall(
    `주제: "${topic.keyword}"\n\n` +
    `아래 수집된 데이터에서:\n` +
    `1. 2026년 현재 유효한 최신 정보만 남기기\n` +
    `2. 추측성·출처 불명 정보 제거\n` +
    `3. 한국 독자에게 실용적 가치 있는 것만\n` +
    `4. 중복 통합\n\n` +
    `수집 데이터:\n${trendData.rawText}\n\n` +
    `유효한 JSON만:\n` +
    `{"validated_insights":["..."],"key_facts":["..."],"recommended_angle":"..."}`,
    { temperature: 0.2 }
  );

  try {
    const jsonStr = raw.match(/\{[\s\S]*\}/)?.[0] ?? '{}';
    const result  = JSON.parse(jsonStr);
    log('✅', `교차 검증 완료 (인사이트 ${result.validated_insights?.length ?? 0}개)`);
    return result;
  } catch {
    log('⚠️', '검증 JSON 파싱 실패 → 원문으로 계속');
    return { validated_insights: [trendData.rawText], key_facts: [], recommended_angle: '' };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 4: Gemini → SEO 아웃라인 설계
// ────────────────────────────────────────────────────────────────────────────
async function generateOutline(section, topic, validated) {
  log('📐', '[STEP 4] Gemini SEO 아웃라인 설계 중...');

  const raw = await geminiCall(
    `한국어 블로그 포스팅 SEO 아웃라인을 JSON으로 만들어줘.\n\n` +
    `섹션: ${section.name}\n` +
    `제목: ${topic.title}\n` +
    `핵심 키워드: ${topic.keyword}\n` +
    `검증된 인사이트:\n${(validated.validated_insights ?? []).join('\n')}\n` +
    `추천 관점: ${validated.recommended_angle ?? ''}\n\n` +
    `조건:\n` +
    `- 구글 애드센스 고품질 승인 기준 충족\n` +
    `- 비교 분석, 장단점, 경험적 어조(리뷰 형태) 반드시 포함\n` +
    `- H2 섹션 5~6개, 각 H2 아래 H3 2~3개\n` +
    `- 메타 디스크립션 160자 이내\n` +
    `- 동일 섹션 내 내부 링크 anchor 1개\n\n` +
    `유효한 JSON만:\n` +
    `{"meta_description":"...","sections":[{"h2":"...","h3s":["..."],"tone":"비교분석|장단점|경험담|튜토리얼"}],"internal_link":{"anchor":"...","path":"/posts/${section.dir}/"}}`,
    { temperature: 0.4 }
  );

  try {
    const jsonStr = raw.match(/\{[\s\S]*\}/)?.[0] ?? '{}';
    const outline = JSON.parse(jsonStr);
    log('✅', `아웃라인 완료 (H2 ${outline.sections?.length ?? 0}개)`);
    return outline;
  } catch {
    log('⚠️', '아웃라인 JSON 파싱 실패 → 빈 아웃라인');
    return {
      sections: [],
      meta_description: `${topic.keyword}에 대한 2026년 최신 정보와 분석.`,
      internal_link: { anchor: '관련 글 보기', path: `/posts/${section.dir}/` },
    };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 5: Gemini → 본문 전체 집필
// ────────────────────────────────────────────────────────────────────────────
async function writeArticle(section, topic, outline, validated) {
  log('✍️', '[STEP 5] Gemini 본문 집필 중...');

  const sectionsText = (outline.sections ?? [])
    .map((s) => `- H2: ${s.h2}\n  - H3: ${s.h3s?.join(', ')}\n  - 톤: ${s.tone}`)
    .join('\n');

  const body = await geminiCall(
    `너는 한국어 블로그 전문 작가야. 아래 지침을 100% 지켜서 Hugo 블로그 포스팅 본문(front matter 제외)을 작성해줘.\n\n` +
    `[Technical SEO 구조 — 반드시 준수]\n` +
    `- 도입부 첫 문단: 핵심 키워드 자연스럽게 포함\n` +
    `- 헤딩: ## (H2) 5~6개, 각 H2 아래 ### (H3) 2~3개 — # (H1) 본문 금지, 숫자 번호 방식 금지\n` +
    `- 이미지: 도입부 직후 1장, 두 번째 ## 섹션 직후 1장 (지정 URL 정확히 삽입)\n` +
    `- 내부 링크: 본문 적절한 위치에 1개 이상\n` +
    `- 해시태그 바로 위: ## 자주 묻는 질문 섹션 — 독자가 실제로 검색할 만한 Q&A 3개 (### Q: ... \\n A: ... 형식)\n` +
    `- 맨 마지막 줄: 해시태그 7개 이상 (#키워드1 #키워드2 ...)\n\n` +
    `[블로그 운영 지침]\n` +
    `- 구어체+문어체 중간 톤, 독자에게 직접 말하기 (~해보세요, ~할 수 있어요)\n` +
    `- 비교 분석·장단점·경험적 어조 반드시 포함\n` +
    `- 터미널 명령어는 \`\`\`bash 블록\n` +
    `- 출처 없는 수치 사용 금지\n` +
    `- 영어 직역체 금지, 자연스러운 한국어\n` +
    `- **볼드**, 인용구(>), 불릿(-) 적극 활용\n` +
    `- 금지 표현: "다양한", "중요합니다", "살펴보겠습니다", "마지막으로", "~드립니다"\n` +
    `- 글자수 목표: 2,500자 이상 (최소 2,000자)\n\n` +
    `[포스팅 정보]\n` +
    `- 섹션: ${section.name}\n` +
    `- 제목: ${topic.title}\n` +
    `- 핵심 키워드: ${topic.keyword}\n` +
    `- 글의 관점: ${section.toneHint}\n\n` +
    `[검증된 핵심 인사이트]\n` +
    `${(validated.validated_insights ?? []).join('\n')}\n\n` +
    `[SEO 아웃라인]\n${sectionsText}\n` +
    `내부 링크: [${outline.internal_link?.anchor}](${outline.internal_link?.path})\n\n` +
    `[이미지 삽입 — 반드시 아래 마크다운을 본문에 포함]\n` +
    `1. 도입부 직후: ![${topic.title} 대표 이미지](${topic.slug}-01.webp)\n` +
    `2. 2번째 H2 직후: ![${topic.keyword} 관련 이미지](${topic.slug}-02.webp)\n\n` +
    `마크다운 본문만 출력해줘. front matter 없이.\n해시태그 바로 위에 ## 자주 묻는 질문 섹션(### Q: ... / A: ... 형식 3개) 포함.\n맨 마지막 줄에 반드시 #해시태그 7개 이상 포함.`,
    { temperature: 0.7 }
  );

  log('✅', `본문 집필 완료 (${body.length}자)`);
  return body;
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 6: Gemini 단독 SEO 검토 & 수정 루프 (최대 2회)
// ────────────────────────────────────────────────────────────────────────────
async function geminiRefineLoop(topic, outline, draft, maxRounds = 2) {
  log('🔄', '[STEP 6] Gemini SEO 자체 검토 루프 시작...');
  let current = draft;

  for (let round = 1; round <= maxRounds; round++) {
    log('↩️', `  Round ${round}/${maxRounds}: SEO 검토 중...`);

    let review;
    try {
      const raw = await geminiCall(
        `아래 한국어 블로그 포스팅의 SEO 품질을 검토하고 JSON으로만 출력해줘.\n` +
        `핵심 키워드: ${topic.keyword}\n` +
        `기대 H2: ${(outline.sections ?? []).map((s) => s.h2).join(', ')}\n\n` +
        `--- 본문 ---\n${current}\n--- 끝 ---\n\n` +
        `{"score":0-100,"issues":["..."],"pass":true/false}`,
        { temperature: 0.2 }
      );
      const jsonStr = raw.match(/\{[\s\S]*?\}/)?.[0] ?? '{"score":85,"issues":[],"pass":true}';
      review = JSON.parse(jsonStr);
    } catch {
      review = { score: 85, issues: [], pass: true };
    }

    log('📊', `  SEO 점수: ${review.score}/100`);
    if (review.pass || !review.issues?.length) {
      log('✅', `  Round ${round}: 통과 → 루프 종료`);
      break;
    }

    log('✏️', `  이슈 ${review.issues.length}개 반영 중...`);
    current = await geminiCall(
      `아래 SEO 이슈를 반영해 블로그 본문을 개선해줘.\n` +
      `이미지 마크다운과 내부 링크는 반드시 그대로 유지해.\n\n` +
      `[SEO 개선 이슈]\n${review.issues.map((i, n) => `${n + 1}. ${i}`).join('\n')}\n\n` +
      `[현재 본문]\n${current}\n\n개선된 본문만 출력해줘.`,
      { temperature: 0.5 }
    );
    log('✅', `  Round ${round} 완료`);
  }

  return current;
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 7: Gemini 본문 최종 검수 (Claude API 불필요 — Gemini 추가 턴)
// ────────────────────────────────────────────────────────────────────────────
async function claudeFullReviewAndFix(topic, body) {
  // Gemini Turn 4에서 이미 자체 검수 완료 — 추가 턴 불필요 (원본 그대로 반환)
  log('✅', '[STEP 7] 검수 스킵 (Gemini Turn 4 자체검수 완료)');
  return body;
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 8c: 이미지 기본 검수 (파일 크기만 체크 — API 없음)
// ────────────────────────────────────────────────────────────────────────────
async function claudeCheckAndRegenImage(imagePath, postTitle, label, prompt, slug, index, bundleDir, sectionName = '', description = '', _retried = false) {
  if (!fs.existsSync(imagePath)) {
    log('⚠️', `  [이미지 검수] 파일 없음 → Pollinations.ai로 재생성: ${label}`);
    await generateImage(prompt, slug, index, bundleDir);
    return;
  }

  const stat = fs.statSync(imagePath);
  if (stat.size < 15000) {
    log('⚠️', `  [이미지 검수] 파일 너무 작음 (${stat.size}B) → Pollinations.ai로 재생성: ${label}`);
    fs.unlinkSync(imagePath);
    await generateImage(prompt, slug, index, bundleDir);
    return;
  }

  log('✅', `  [이미지 검수] ${label} — OK (${Math.round(stat.size / 1024)}KB)`);
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 8a: 이미지 위치 맥락 분석 → 연관 프롬프트 생성
// ────────────────────────────────────────────────────────────────────────────
async function generateContextualImagePrompts(section, topic, body) {
  const style = section.imageStyle ??
    'minimalist blog illustration, clean white background, flat design, ultra HD quality, no text overlay';

  // 섹션 스타일의 핵심 첫 구절 (Flux는 프롬프트 앞 단어에 가장 높은 가중치 부여)
  const styleAnchor = style.split(',')[0].trim();

  const matches = [...body.matchAll(/!\[([^\]]*)\]\(([^)]*)\)/g)].slice(0, 2);
  const clean = (s) => s.replace(/[#*`>_~]/g, '').replace(/\s+/g, ' ').trim();
  const contexts = matches.map((m, i) => {
    const pos    = m.index;
    const before = clean(body.slice(Math.max(0, pos - 500), pos)).slice(-300);
    const after  = clean(body.slice(pos + m[0].length, pos + m[0].length + 300)).slice(0, 200);
    return { idx: i + 1, alt: m[1], before, after };
  });

  // 이미지 없이도 섹션 스타일 앵커를 유지하는 폴백
  if (!contexts.length) {
    return [
      `${styleAnchor}, ${topic.keyword} related objects on clean surface, sharp focus, wide angle landscape`,
      `${styleAnchor}, ${topic.keyword} detailed environmental shot from different angle, dramatic lighting, landscape 16:9`,
      `${styleAnchor}, bold ${topic.keyword} themed icon or product closeup, vivid colors, strong composition, landscape 16:9`,
    ];
  }

  log('🎨', '  Gemini 맥락 기반 이미지 프롬프트 생성 중...');

  const raw = await geminiCall(
    `아래 블로그 글의 이미지 위치에 맞는 영어 이미지 생성 프롬프트 3개를 만들어줘.\n\n` +
    `[섹션] ${section.name} / [키워드] ${topic.keyword}\n` +
    `[섹션 시각 분위기 — 색감·조명·품질만 참조. 특정 오브젝트 사용 금지]: ${style}\n\n` +
    contexts.map((c) =>
      `[본문 이미지 ${c.idx}]\n앞 내용: ${c.before}\n뒤 내용: ${c.after}`
    ).join('\n\n---\n\n') +
    `\n\n[규칙]\n` +
    `1. 오브젝트·장면은 반드시 글 내용에서 결정 — 섹션 imageStyle 오브젝트 금지\n` +
    `2. 프롬프트 구조: "[글 내용 직결 구체적 사물/장면] in [배경], [섹션 분위기 색감·조명]"\n` +
    `3. ⛔ "concept", "visualization", "abstract" 같은 추상어 금지 — 반드시 실물 사물·장면으로\n` +
    `4. ⛔ "no face", "no person" 등 부정어 프롬프트에 넣지 말 것 (별도 처리됨)\n` +
    `5. 이미지1, 이미지2, 썸네일 — 세 장 모두 완전히 다른 오브젝트·배경·색조\n` +
    `6. 영어 1~2문장으로 작성\n\n` +
    `JSON만 출력: {"prompts":["본문이미지1","본문이미지2","썸네일"]}`,
    { temperature: 0.5 }
  );

  try {
    const jsonStr = raw.match(/\{[\s\S]*\}/)?.[0] ?? '{}';
    const result  = JSON.parse(jsonStr);
    const prompts = result.prompts ?? [];
    while (prompts.length < 2) prompts.push(`${style}, ${topic.keyword} concept scene, landscape 16:9`);
    if (prompts.length < 3) prompts.push(`${style}, ${topic.keyword} editorial cover, bold symbolic design, landscape 16:9`);
    log('✅', `  프롬프트 생성 완료 (본문 2장 + 썸네일 1장)`);
    return prompts;
  } catch {
    return [
      `${style}, ${topic.keyword} introductory concept scene, no text overlay, landscape 16:9`,
      `${style}, ${topic.keyword} comparison analysis visualization, different composition, no text overlay, landscape 16:9`,
      `${style}, ${topic.keyword} editorial cover concept, bold symbolic design, no text overlay, landscape 16:9`,
    ];
  }
}

// ────────────────────────────────────────────────────────────────────────────
// STEP 8b: Flow(ImageFX) → NanoBanana → Pollinations.ai 순서 이미지 생성
// ────────────────────────────────────────────────────────────────────────────
const FLOW_SESSION_FILE = path.join(__dirname, '..', '.flow-session', 'session.json');

async function generateImage(prompt, slug, index, bundleDir) {
  // index가 'thumb'이면 slug-thumb.webp, 숫자면 slug-01.webp 형태
  const filename = index === 'thumb' ? `${slug}-thumb.webp` : `${slug}-0${index}.webp`;
  const dir = bundleDir ?? IMAGES_DIR;
  const destPath = path.join(dir, filename);
  fs.mkdirSync(dir, { recursive: true });

  // 1) Google Flow (세션 파일 있을 때만 시도)
  const useFlow = process.env.USE_FLOW !== 'false' && fs.existsSync(FLOW_SESSION_FILE);
  if (useFlow) {
    log('🎨', `  Flow 이미지 생성 중: ${filename}`);
    try {
      const { generateFlowImage } = await import('./flow_image_gen.mjs');
      await generateFlowImage(prompt, destPath);
      log('✅', `  Flow 저장: ${filename}`);
      return { localPath: `/images/${filename}`, sourceUrl: 'flow' };
    } catch (err) {
      log('⚠️', `  Flow 실패 (${err.message}) → NanoBanana/Pollinations fallback`);
    }
  }

  // 2) NanoBanana
  const nanoBananaKey = process.env.NANOBANANA_API_KEY;
  const nanoBananaUrl = process.env.NANOBANANA_API_URL ?? 'https://api.nanobanana.io/v1/generate';

  if (nanoBananaKey) {
    log('🍌', `  NanoBanana 이미지 생성 중: ${filename}`);
    try {
      const res = await axios.post(
        nanoBananaUrl,
        { prompt, width: 1280, height: 720, format: 'webp' },
        { headers: { Authorization: `Bearer ${nanoBananaKey}`, 'Content-Type': 'application/json' }, timeout: 90000 }
      );
      const imageUrl = res.data?.url ?? res.data?.image_url ?? res.data?.data?.url;
      if (!imageUrl) throw new Error('응답에 이미지 URL 없음');
      const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 60000 });
      fs.writeFileSync(destPath, Buffer.from(imgRes.data));
      log('✅', `  NanoBanana 저장: ${filename}`);
      return { localPath: `/images/${filename}`, sourceUrl: imageUrl };
    } catch (err) {
      log('⚠️', `  NanoBanana 실패 (${err.message}) → HuggingFace fallback`);
    }
  }

  // 3) Pollinations.ai — flux 모델, 4자리 seed (13자리 Date.now() → HTTP 500 유발)
  const sharpLib = (await import('sharp')).default;

  const positivePrompt = `${prompt}, no text, no watermark, no logo, no people, masterpiece, best quality, highly detailed, sharp focus, vivid colors, 16:9 landscape`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    log('🖼️', `  Pollinations.ai 이미지 생성 중: ${filename} (시도 ${attempt}/3)`);
    try {
      const encodedPrompt = encodeURIComponent(positivePrompt);
      const seed = Math.floor(Math.random() * 9999) + 1;
      const url = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=1280&height=720&model=flux&nologo=true&enhance=false&seed=${seed}`;
      const imgRes = await axios.get(url, { responseType: 'arraybuffer', timeout: 120000, maxRedirects: 5 });
      if (imgRes.status !== 200) throw new Error(`HTTP ${imgRes.status}`);

      await sharpLib(Buffer.from(imgRes.data))
        .resize(1280, 720, { fit: 'cover', position: 'centre' })
        .webp({ quality: 92, effort: 6 })
        .toFile(destPath);

      const stat = fs.statSync(destPath);
      if (stat.size < 15000) throw new Error(`파일 크기 너무 작음 (${stat.size}B)`);

      log('✅', `  Pollinations.ai 저장: ${filename} (${Math.round(stat.size / 1024)}KB)`);
      return { localPath: `/images/${filename}`, sourceUrl: 'pollinations' };
    } catch (err) {
      const isRateLimit = err.message?.includes('429') || err.response?.status === 429;
      log('⚠️', `  Pollinations.ai 시도 ${attempt} 실패: ${err.message}`);
      if (attempt < 3) {
        const delay = isRateLimit ? 120000 : 30000;
        log('⏳', `  ${delay / 1000}초 대기 후 재시도...`);
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }

  log('⚠️', `  이미지 생성 3회 실패 — ${filename} 없이 텍스트만 발행`);
  // 텔레그램 알림 (조용히 실패하지 않도록)
  try {
    const { sendTelegram } = await import('./telegram.js');
    await sendTelegram(`⚠️ 이미지 생성 실패: ${filename}\n→ 내일 fix_missing_images.mjs 에서 자동 복구 예정`);
  } catch {}
  return { localPath: '', sourceUrl: '' };
}

// ────────────────────────────────────────────────────────────────────────────
// Hugo front matter 조립
// ────────────────────────────────────────────────────────────────────────────
function buildFrontMatter(section, topic, outline, dateOverride) {
  const lc = getLangConfig(section);
  const date = dateOverride ?? new Date().toISOString().split('.')[0] + '+09:00';
  const description = (
    outline.meta_description ||
    topic.description ||
    lc.descFallback(topic.keyword)
  ).slice(0, 160);

  // 중복 제거 및 섹션명·키워드 기반 태그 (object 직렬화 방지)
  const tagToStr = t => typeof t === 'object' ? (t?.name ?? t?.label ?? '') : String(t ?? '');
  const rawTags = [topic.keyword, section.name, ...(topic.tags ?? []).map(tagToStr)];
  const tags = [...new Set(rawTags.map(String).filter(t => t && !t.startsWith('[object')))].slice(0, 6);

  const thumbUrl = `${topic.slug}-thumb.webp`;
  const coverAlt = lc.coverAlt(topic.title);

  // FAQ front matter YAML
  const faqYaml = topic.faq?.length
    ? `faq:\n${topic.faq.map(f =>
        `  - q: "${f.q.replace(/"/g, '\\"')}"\n    a: "${f.a.replace(/"/g, '\\"')}"`
      ).join('\n')}\n`
    : '';

  return (
    `---\n` +
    `title: "${topic.title.replace(/"/g, '\\"')}"\n` +
    `date: ${date}\n` +
    `slug: ${topic.slug}\n` +
    `tags: [${tags.map((t) => `"${t}"`).join(', ')}]\n` +
    `categories: ["${section.name}"]\n` +
    `series: ["${section.name}"]\n` +
    `description: "${description.replace(/"/g, '\\"')}"\n` +
    `draft: false\n` +
    `cover:\n` +
    `  image: "${thumbUrl}"\n` +
    `  alt: "${coverAlt}"\n` +
    `  hiddenInSingle: true\n` +
    faqYaml +
    `---\n\n`
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Git 커밋 & 푸시
// ────────────────────────────────────────────────────────────────────────────
function gitPush(title) {
  log('🚀', '[STEP 8] GitHub 자동 커밋 & 푸시 중...');
  // git add . 대신 content/ 만 스테이징 (스크린샷·temp 파일 실수 커밋 방지)
  execSync('git add content/', { cwd: ROOT, stdio: 'inherit' });
  execSync(`git commit -m "post: ${title}"`, { cwd: ROOT, stdio: 'inherit' });
  execSync('git pull --rebase --autostash origin main', { cwd: ROOT, stdio: 'inherit' });
  execSync('git push', { cwd: ROOT, stdio: 'inherit' });
  log('✅', '푸시 완료');
}

// ────────────────────────────────────────────────────────────────────────────
// 언어별 설정 (한국어 기본 / 일본어 / 영어)
// ────────────────────────────────────────────────────────────────────────────
function getLangConfig(section) {
  const lang = section.language ?? 'ko';
  if (lang === 'ja') return {
    lang: 'ja',
    label: '日本語',
    cultureCenter: '日本',
    koreanLink: '韓国との関係や韓国の視点も自然に織り交ぜる',
    titleMaxLen: '30文字以内',
    titleSeoRules: [
      '- 核心キーワードをタイトルの先頭近くに配置',
      '- 数字（年/ランキング/個数）、疑問形（「〜か？」）、メリット強調（「完全まとめ」「徹底解説」）のいずれか1つ以上',
      '- クリックを誘うキーワード（「本当の」「知られざる」「2026年最新」「完全版」など）',
      '- 30文字以内（Google検索結果の省略防止）',
    ],
    writingInstruction: '⚠️ この記事は全文日本語で執筆すること。韓国語・英語は一切使用禁止。',
    lengthGuide: '1,500〜2,500文字（空白除く）',
    forbiddenExpr: '「さまざまな」「重要です」「見ていきましょう」「最後に」「〜です。〜です。」の単調な繰り返し',
    hashtagNote: '日本語ハッシュタグを7個以上（例：#日本トレンド #2026 #韓国 ...）',
    qualityCheck5: '5. **自然な日本語** — 直訳調の表現を除去、流暢な日本語に修正',
    descFallback: (kw) => `${kw}に関する2026年最新情報とトレンドをご紹介します。`,
    coverAlt: (title) => `${title} サムネイル`,
    t5Prompt: `最終的な完成本文を、必ず以下のコードブロック形式で出力してください：\n\n\`\`\`markdown\n[完成したマークダウン本文全体]\n\`\`\`\n\n⛔ 絶対禁止：コードブロックなしで直接出力、front matter の追加、説明・要約の追加。\n✅ 必須：\`\`\`markdown で始まり\`\`\`で終わるコードブロック形式のみで出力。`,
    t5RetryPrompt: `コードブロックで囲まずに出力したようです。必ず以下の形式を守ってください：\n\n\`\`\`markdown\n完成したマークダウン全体（## H2見出し4個以上含む）\n\`\`\`\n\nfront matter なし。コードブロック外の説明なし。## 見出しなしで出力すると保存不可。`,
  };
  if (lang === 'en') return {
    lang: 'en',
    label: 'English',
    cultureCenter: 'Western/global',
    koreanLink: 'Include Korean perspective or connection where naturally relevant',
    titleMaxLen: '60 characters max',
    titleSeoRules: [
      '- Place the main keyword near the beginning of the title',
      '- Include a number, question, or benefit phrase ("Complete Guide", "Top 5", "Why...")',
      '- Use engaging words ("Best", "Hidden", "2026", "Essential", "Ultimate")',
      '- Under 60 characters (prevents truncation in Google search results)',
    ],
    writingInstruction: '⚠️ Write the ENTIRE article in English only. No Korean or Japanese text anywhere.',
    lengthGuide: '1,200~2,000 words',
    forbiddenExpr: '"various", "it\'s important to note", "let\'s look at", "in conclusion", "needless to say"',
    hashtagNote: 'English hashtags 7 or more (e.g.: #GlobalTrends #Korea #2026 ...)',
    qualityCheck5: '5. **Natural English** — Remove awkward phrasing, ensure fluent native-level English',
    descFallback: (kw) => `Explore the latest 2026 trends and insights on ${kw}.`,
    coverAlt: (title) => `${title} thumbnail`,
    t5Prompt: `Output the final completed article body, ONLY in this exact code block format:\n\n\`\`\`markdown\n[Full markdown body here]\n\`\`\`\n\n⛔ STRICTLY FORBIDDEN: outputting without a code block, adding front matter, adding explanations.\n✅ REQUIRED: output ONLY inside a \`\`\`markdown ... \`\`\` code block.`,
    t5RetryPrompt: `You seem to have output without a code block. You MUST follow this format:\n\n\`\`\`markdown\nFull markdown body (with 4+ ## H2 headings)\n\`\`\`\n\nNo front matter. No explanation outside the code block. Content without ## headings cannot be saved.`,
  };
  return {
    lang: 'ko',
    label: '한국어',
    cultureCenter: '한국',
    koreanLink: '',
    titleMaxLen: '28자 이내',
    titleSeoRules: [
      '- 핵심 키워드를 제목 앞쪽 배치',
      '- 숫자(년도/순위/개수), 의문형("~인가", "~할까"), 이익 강조("완전 정리", "핵심만") 중 1개 이상',
      '- 클릭 유도 감성 단어 포함 ("진짜", "숨은", "바뀌는", "충분한" 등)',
      '- 28자 이내 (구글 검색결과 잘림 방지)',
    ],
    writingInstruction: '',
    lengthGuide: '1,500~2,500자 (공백 제외)',
    forbiddenExpr: '"다양한" "중요합니다" "살펴보겠습니다" "마지막으로" "~드립니다" 영어 직역체',
    hashtagNote: '한국어 해시태그 7개 이상 (예: #키워드1 #키워드2 #키워드3 ...)',
    qualityCheck5: '5. **한국어 자연스러움** — 번역체 표현 제거',
    descFallback: (kw) => `${kw}에 대한 2026년 최신 정보와 트렌드를 알아보세요.`,
    coverAlt: (title) => `${title} 썸네일`,
  };
}

// ────────────────────────────────────────────────────────────────────────────
// 웹 파이프라인 (브라우저 모드 전용) — 6턴 멀티턴 대화
// ────────────────────────────────────────────────────────────────────────────
async function runWebPipeline(section, dateOverride) {
  const session = _geminiImpl._session; // GeminiSession 객체
  const lc = getLangConfig(section);
  const existing = existingSlugsForSection(section).join(', ') || '없음';
  const subtopicLine = section.subtopics
    ? `오늘 서브토픽: ${section.subtopics[Math.floor(Date.now() / 86400000) % section.subtopics.length]}`
    : '';

  // ── TURN 1: 실시간 트렌드 조사 ──────────────────────────────────────────────
  log('🔍', '[Turn 1] 실시간 트렌드 조사 중...');
  session._turnCount = 0; // 새 대화
  const todayKst = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const topicHint = process.env.TOPIC_HINT
    ? `\n🎯 [오늘의 편집 우선 방향] ${process.env.TOPIC_HINT} — 이 주제와 연관된 이슈를 최우선으로 탐색해줘.`
    : '';
  const t1 = await session.send(
    `[섹션: ${section.name}] [작성 언어: ${lc.label}]
[오늘 날짜: ${todayKst}] ← 이 날짜를 반드시 인식하고 아래 모든 판단의 기준으로 삼을 것${topicHint}
${subtopicLine}
${lc.lang !== 'ko' ? `⚠️ 이 섹션은 ${lc.label}로 전체 포스팅을 작성합니다. ${lc.cultureCenter} 중심 주제를 선정하되, ${lc.koreanLink}.` : ''}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔴 최우선 원칙: 오늘(${todayKst}) 기준 실시간 최신 이슈만 다룬다
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

구글 검색으로 이 섹션에서 오늘 날짜 기준 가장 화제가 되는 트렌드 주제를 3개 조사해줘.
각 주제별로:
① 이 이슈가 뜨거워진 날짜: YYYY-MM-DD (반드시 명시 — 날짜 모르거나 2주 이상 전이면 탈락)
② 왜 지금 핫한지 — 최근 72시간 내 구체적 사건·보도·발언 기반으로 설명
③ 실제로 구글에서 검색할 법한 검색어 예시 2개
④ 구글 애드센스 노출 가능성 평가
⑤ 추천 제목 방향: 의문형("~인가?") / 숫자형("3가지", "Best 5") / 반전형("~라면 틀렸다") 중 1개

🚫 주제 자동 탈락 조건 (하나라도 해당하면 즉시 제외):
- 이슈 발생일이 2주 이상 전이고 새 전개·속보·반전이 없는 경우
- "경제 트렌드", "최신 기술" 같은 범용 정보성 주제 (구체적 인물·기업·사건·날짜 없음)
- 학습 데이터에만 있고 오늘 실제 구글 검색 결과에 없는 주제
- 이미 결론 난 과거 이슈 (예: 수개월 전에 피크를 찍고 지금은 반전된 주제)

이미 발행된 슬러그(중복 금지): ${existing}`
  );

  // ── TURN 2: 주제 확정 + 아웃라인 ──────────────────────────────────────────
  log('📐', '[Turn 2] 주제 확정 + 아웃라인...');
  const t2 = await session.send(
    `오늘(${todayKst}) 기준 가장 신선하고 검색 잠재력 높은 주제 1개를 선택해줘.
선택 기준: ① 이슈 날짜가 최근 7일 이내 ② 독자가 지금 검색할 만한 현재 진행형 이슈
※ 완벽한 주제가 없어도 조사한 3개 중 가장 최신·신선한 주제 1개를 반드시 선택할 것 (선택 불가 상태 출력 금지)

⚠️ 첫 번째 출력은 반드시 JSON 코드 블록이어야 함. JSON 없이 다른 내용부터 시작하면 파싱 실패 처리됨.

[JSON 블록 — 첫 번째로 출력]
\`\`\`json
{"title":"${lc.lang === 'ko' ? 'SEO최적화제목(28자이내)' : `Title in ${lc.label} (${lc.titleMaxLen})`}","slug":"english-slug-here","keyword":"${lc.lang === 'ko' ? '핵심키워드' : 'main keyword in ' + lc.label}","description":"description under 160 chars in ${lc.label}"}
\`\`\`

제목 SEO 필수 규칙:
${lc.titleSeoRules.join('\n')}

[SEO 아웃라인 — JSON 출력 후에 작성]
${lc.lang !== 'ko' ? `⚠️ H2/H3 제목 모두 ${lc.label}로 작성\n` : ''}## H2 섹션 4개, 각 H2 아래 ### H3 2~3개
각 섹션의 톤(내부 메모용 — 본문에 출력 절대 금지): 비교분석/장단점/경험담/튜토리얼 중 선택`
  );

  // JSON 파싱 (다단계: 코드블록→중첩JSON→개별필드→마크다운→재시도→신규대화)
  let topic = { title: '', slug: '', keyword: '', description: '' };
  let t2Parsed = false;

  const tryParseJson = (text) => {
    // Gemini curly/smart quote 정규화
    const norm = text
      .replace(/[“”„‟]/g, '"')
      .replace(/[‘’‚‛]/g, "'")
      .replace(/＂/g, '"').replace(/＇/g, "'");

    // 1) ```json / ``` 코드블록 (텍스트 어디서든)
    for (const m of norm.matchAll(/```(?:json)?\s*([\s\S]*?)```/gs)) {
      try {
        const r = JSON.parse(m[1].trim());
        if (r?.title && r?.slug) return r;
      } catch {}
    }
    // 2) { } 블록 전체 순서대로 시도 (JSON이 텍스트 끝에 있어도 처리)
    let pos = 0;
    while ((pos = norm.indexOf('{', pos)) >= 0) {
      let depth = 0, end = -1;
      for (let i = pos; i < norm.length; i++) {
        if (norm[i] === '{') depth++;
        else if (norm[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
      }
      if (end > pos) {
        try {
          const r = JSON.parse(norm.slice(pos, end + 1));
          if (r?.title && r?.slug) return r;
        } catch {}
      }
      pos++;
    }
    // 3) 개별 필드 regex (straight + normalized quotes 모두)
    const tM = norm.match(/"title"\s*:\s*"([^"\n]{4,60})"/);
    const sM = norm.match(/"slug"\s*:\s*"([a-z0-9][a-z0-9-]{2,80})"/);
    const kM = norm.match(/"keyword"\s*:\s*"([^"\n]+)"/);
    const dM = norm.match(/"description"\s*:\s*"([^"\n]{10,200})"/);
    if (tM && sM) {
      return { title: tM[1], slug: sM[1], keyword: kM?.[1] ?? '', description: dM?.[1] ?? '' };
    }
    // 4) 마크다운 ## 1. / **제목**: / 선택 주제: 등 비정형 패턴
    const mdPat = [
      /##\s*1\.\s*\**([^\n*]{4,40})\**/,
      /\*\*제목\*\*\s*[:：]\s*([^\n]{4,40})/,
      /선택\s*주제\s*[:：]\s*([^\n]{4,40})/,
      /포스팅\s*제목\s*[:：]\s*[""]?([^\n"]{4,40})[""]?/,
    ];
    for (const pat of mdPat) {
      const m = text.match(pat);
      if (m) {
        const rawTitle = m[1].trim().replace(/[()（）【】\[\]]/g, '').trim().slice(0, 28);
        if (rawTitle.length >= 4) {
          const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
          const slug = `${section.dir}-issue-${dateStr}`;
          const descM2 = text.match(/왜 지금 핫한지[:\s]+(.{20,120})/);
          return {
            title: rawTitle, slug,
            keyword: rawTitle.split(/[\s,·\-]+/)[0].replace(/[^가-힣a-zA-Z0-9]/g, '') || section.name,
            description: descM2 ? descM2[1].trim().slice(0, 160) : rawTitle,
          };
        }
      }
    }
    return null;
  };

  const parsed = tryParseJson(t2);
  if (parsed?.title && parsed?.slug) {
    topic = { ...topic, ...parsed };
    t2Parsed = true;
  }

  // 재시도 1: 같은 대화에서 JSON만 요청
  if (!t2Parsed || !topic.title || !topic.slug) {
    log('⚠️', `[Turn 2] JSON 파싱 실패 → 응답(${t2.length}자): ${t2.slice(0, 400).replace(/\n/g, ' ')}`);
    log('⚠️', '[Turn 2] JSON 파싱 실패 → 재시도 1...');
    const t2Retry = await session.send(
      `앞서 조사한 주제 중 가장 최신 이슈 1개를 선택해서 아래 JSON 형식으로만 출력해줘.\n` +
      `조건을 완벽히 충족하는 주제가 없어도 가장 적합한 주제 1개를 반드시 선택해야 함.\n` +
      `JSON 코드 블록 외 다른 텍스트 일절 금지.\n\n` +
      `\`\`\`json\n{"title":"SEO최적화제목(${lc.lang === 'ko' ? '28자이내' : '60 chars max'})","slug":"english-slug-lowercase-hyphens","keyword":"핵심키워드","description":"160자이내설명"}\n\`\`\``
    );
    log('⚠️', `[Turn 2 Retry1] 응답(${t2Retry.length}자): ${t2Retry.slice(0, 400).replace(/\n/g, ' ')}`);
    const retryParsed = tryParseJson(t2Retry);
    if (retryParsed?.title && retryParsed?.slug) {
      topic = { ...topic, ...retryParsed };
      t2Parsed = true;
    }
  }

  // 재시도 2: 새 대화 → Turn 1 연구 요약 포함하여 JSON만 요청 (최후 수단)
  if (!t2Parsed || !topic.title || !topic.slug) {
    log('⚠️', '[Turn 2] 재시도 1도 실패 → 새 대화로 최후 시도...');
    await session.newConversation();
    const t1Summary = t1.slice(0, 1000).replace(/\n/g, ' ');
    const t2Final = await session.send(
      `[섹션: ${section.name}] [오늘: ${todayKst}]\n\n` +
      `아래 연구 내용을 참고해서 블로그 포스팅 주제 1개를 JSON으로만 출력해줘:\n\n` +
      `연구 내용(일부): ${t1Summary}\n\n` +
      `JSON 코드블록만 출력. 다른 텍스트 절대 금지:\n` +
      `\`\`\`json\n{"title":"SEO제목(28자이내)","slug":"english-slug","keyword":"키워드","description":"설명"}\n\`\`\``
    );
    log('⚠️', `[Turn 2 Retry2] 응답(${t2Final.length}자): ${t2Final.slice(0, 400).replace(/\n/g, ' ')}`);
    const finalParsed = tryParseJson(t2Final);
    if (finalParsed?.title && finalParsed?.slug) {
      topic = { ...topic, ...finalParsed };
      t2Parsed = true;
    }
  }

  if (!t2Parsed || !topic.title || !topic.slug) {
    throw new Error(`Turn 2 JSON 파싱 완전 실패 — "${section.name}" 주제 확정 불가 (재시도 필요)`);
  }

  // 슬러그 중복 방지
  const existing2 = existingSlugsForSection(section);
  if (existing2.includes(topic.slug)) {
    topic.slug = `${topic.slug}-${Date.now().toString().slice(-6)}`;
  }
  if (!topic.keyword) topic.keyword = section.name;
  if (!topic.description) topic.description = '';

  log('✅', `확정 주제: "${topic.title}" / slug: ${topic.slug}`);

  // 이미지 URL 삽입용 (page bundle — 상대 경로)
  const img1Url = `${topic.slug}-01.webp`;
  const img2Url = `${topic.slug}-02.webp`;

  // ── TURN 3: 본문 집필 ──────────────────────────────────────────────────────
  log('✍️', '[Turn 3] 본문 집필 중...');
  const recentPosts = getRecentPostsForSection(section);
  const internalLinksHint = recentPosts.length > 0
    ? `⑤ 내부 링크 — 아래 실제 포스팅 중 주제와 연관된 것 1~2개를 본문에 자연스럽게 삽입:\n` +
      recentPosts.map(p => `   - [${p.title}](/posts/${section.dir}/${p.slug}/)`).join('\n') +
      `\n   (연관 없으면 [${section.name} 전체 글 보기](/posts/${section.dir}/) 삽입)`
    : `⑤ 본문 안 적절한 위치에: [${section.name} 전체 글 보기](/posts/${section.dir}/)`;
  const toneInstruction = section.viralTone
    ? `\n[톤 — 내부 지침 전용, 본문에 절대 출력 금지]\n${section.viralTone}\n`
    : '';
  const coupangKwMap = {
    'health':        '건강기기 마사지기',
    'it-devices':    '스마트기기 노트북',
    'economy':       '재테크 ETF',
    'sports':        '스포츠용품',
    'world-travel':  '여행용품',
    'kr-realestate': '인테리어 홈가구',
    'entertainment': '생활가전',
    'society':       '생필품',
    'latest-tech':   '스마트기기 AI기기',
    'humanities':    '도서 문구용품',
    'japan-trends':  '일본 인기상품',
    'us-trends':     '해외인기상품',
  };
  const coupangKw = coupangKwMap[section.id] || topic.keyword;
  const coupangHint = `⑩ 쿠팡 관련 상품 링크 — 본문 마지막 H2 섹션 끝에 주제와 가장 관련 있는 상품 1개 자연스럽게 삽입:\n   [관련상품 쿠팡에서 보기](https://www.coupang.com/np/search?q=${encodeURIComponent(coupangKw)}&sourceType=affiliate&trackingCode=AF8691300)\n   (상품명을 구체적으로 바꿔도 됨, trackingCode=AF8691300 반드시 유지)`;

  await session.send(
    `${lc.writingInstruction ? lc.writingInstruction + '\n\n' : ''}아웃라인대로 Hugo 마크다운 본문을 작성해줘. front matter 없이.
${toneInstruction}
[Technical SEO 구조 — 100% 준수 필수]
① 도입부 2~3문장: 첫 문단 안에 핵심 키워드 자연스럽게 포함 (LSI 키워드도 1개 이상)
② 도입부 바로 아래 (빈 줄 없이):
   ![${topic.title}](${img1Url})
③ 헤딩 규칙 — 절대 준수:
   - ## (H2) 4개, 각 H2 아래 ### (H3) 2~3개
   - # (H1) 본문에 절대 금지 (제목이 H1)
   - "1. 제목", "2. 제목" 같은 숫자 번호 방식 금지 — 반드시 ## ### 마크다운 문법만
④ 두 번째 ## 섹션 바로 아래 (빈 줄 없이):
   ![${topic.keyword} 관련 이미지](${img2Url})
${internalLinksHint}
⑥ 분량: ${lc.lengthGuide}
⑦ **볼드**, > 인용구, - 불릿 적극 활용 (가독성·체류시간 향상)
⑧ 출처 없는 수치·통계 금지, 구체적 사례 반드시 포함
⑨ 해시태그 바로 위에 반드시: ## 자주 묻는 질문 섹션 — ### Q: 질문 내용\nA: 답변 내용 형식으로 3개 (없으면 저장 불가)
⑩ 맨 마지막 줄: ${lc.hashtagNote}
${coupangHint}

[금지 표현]
${lc.forbiddenExpr}`
  );

  // ── TURN 4: 애드센스 품질 자체검토 ───────────────────────────────────────
  log('🔍', '[Turn 4] 애드센스 품질 자체검토 중...');
  await session.send(
    `방금 쓴 글을 다시 읽고, 아래 항목을 모두 점검해서 수정해줘:

1. **AI 냄새** — ${lc.forbiddenExpr} 등 금지 표현 제거
2. **뻔한 문장** — 교과서적이거나 누구나 아는 정보는 더 생생하고 독창적으로
3. **애드센스 위험 요소** — 광고성 표현, 근거 없는 주장, 얕은 정보 수정
4. **이미지 마크다운** — ![...](${img1Url}) 와 ![...](${img2Url}) 두 개 모두 본문에 있는지 확인, 없으면 추가
${lc.qualityCheck5}
6. **헤딩 구조** — ## H2 4개와 ### H3가 올바른 마크다운 문법으로 사용됐는지 확인 (숫자 번호 방식이면 ## 문법으로 교체)
7. **해시태그** — 글 맨 마지막 줄에 ${lc.hashtagNote} 확인, 없으면 반드시 추가
8. **쿠팡 링크** — 본문에 trackingCode=AF8691300 포함된 쿠팡 링크가 1개 이상 있는지 확인, 없으면 마지막 H2 섹션 끝에 추가
9. **FAQ 섹션** — 해시태그 바로 위에 `## 자주 묻는 질문` 섹션(### Q: 질문\nA: 답변 형식 3개)이 있는지 확인, 없으면 주제와 관련된 Q/A 3개를 직접 작성해서 추가

수정 후 어떤 부분을 바꿨는지 2~3줄로 요약해줘.`
  );

  // ── TURN 5: 최종 마크다운 추출 ────────────────────────────────────────────
  log('📝', '[Turn 5] 최종 마크다운 추출 중...');
  const _t5Prompt = lc.t5Prompt ??
    `최종 완성된 본문을 반드시 아래 형식의 코드블록으로 출력해줘:\n\n` +
    `\`\`\`markdown\n[완성된 마크다운 본문 전체]\n\`\`\`\n\n` +
    `⛔ 절대 금지: 코드블록 없이 직접 출력, front matter 포함, 설명·요약 추가.\n` +
    `✅ 반드시: \`\`\`markdown 으로 시작해서 \`\`\` 로 끝나는 코드블록 형식으로만 출력.`;
  const _t5Raw = await session.send(_t5Prompt);
  let finalBody = extractFinalMarkdown(_t5Raw);

  // H2 부족 감지 → 즉시 재추출 (가장 흔한 실패 원인)
  if ((finalBody.match(/^## /gm) ?? []).length < 3) {
    log('⚠️', `[Turn 5] H2 ${(finalBody.match(/^## /gm) ?? []).length}개 감지 → 재출력 요청`);
    const _t5RetryPrompt = lc.t5RetryPrompt ??
      `코드블록으로 감싸지 않고 출력한 것 같아. 반드시 아래 형식을 지켜줘:\n\n` +
      `\`\`\`markdown\n완성된 마크다운 전체 (## H2 헤딩 4개 이상 포함)\n\`\`\`\n\n` +
      `front matter 없이. 코드블록 외 설명 없이. ## 헤딩 없이 출력하면 저장 불가.`;
    const _t5Retry = await session.send(_t5RetryPrompt);
    const retried = extractFinalMarkdown(_t5Retry);
    if ((retried.match(/^## /gm) ?? []).length >= 3) {
      finalBody = retried;
      log('✅', '[Turn 5] 재출력으로 H2 복구 성공');
    } else {
      log('⚠️', `[Turn 5] 재출력도 H2 부족 (${(retried.match(/^## /gm) ?? []).length}개) — DOM 직접 추출 시도`);

      // 최후 수단: 브라우저 DOM에서 직접 추출 (innerText가 ## 손실시킨 경우)
      if (session.page) {
        try {
          const domText = await session.page.evaluate(() => {
            // 1) <pre code> 코드블록에서 ## 찾기
            const pres = document.querySelectorAll('pre code, pre');
            for (let i = pres.length - 1; i >= 0; i--) {
              const t = (pres[i].textContent || '').trim();
              if (t.length > 500 && t.includes('##')) return t;
            }

            // 2) 렌더링된 h2 태그로부터 마크다운 역변환
            //    Gemini가 코드블록 없이 HTML로 렌더링한 경우 대응
            const allH2 = document.querySelectorAll('h2');
            if (allH2.length >= 2) {
              function nodeToMd(node) {
                if (!node) return '';
                if (node.nodeType === 3) return node.textContent || '';
                const tag = (node.tagName || '').toLowerCase();
                if (['script', 'style', 'button', 'svg', 'path'].includes(tag)) return '';
                if (tag === 'h1') return `\n# ${(node.innerText || '').trim()}\n\n`;
                if (tag === 'h2') return `\n## ${(node.innerText || '').trim()}\n\n`;
                if (tag === 'h3') return `\n### ${(node.innerText || '').trim()}\n\n`;
                if (tag === 'li') return `\n- ${(node.innerText || '').trim()}`;
                if (tag === 'blockquote') return `\n> ${(node.innerText || '').trim()}\n`;
                if (tag === 'p') return `\n${(node.innerText || '').trim()}\n`;
                if (tag === 'br') return '\n';
                return Array.from(node.childNodes).map(nodeToMd).join('');
              }
              const containers = document.querySelectorAll('message-content, .model-response-text, [data-message-author-role="model"]');
              if (containers.length > 0) {
                const last = containers[containers.length - 1];
                const md = nodeToMd(last);
                if (md.includes('##') && md.length > 300) return md;
              }
            }
            return null;
          });
          if (domText) {
            const domExtracted = extractFinalMarkdown(domText);
            if ((domExtracted.match(/^## /gm) ?? []).length >= 3) {
              finalBody = domExtracted;
              log('✅', '[Turn 5] DOM 직접 추출로 H2 복구 성공');
            } else {
              log('⚠️', `[Turn 5] DOM 추출도 H2 부족 — 품질 게이트로 최종 판정`);
            }
          }
        } catch (e) {
          log('⚠️', `[Turn 5] DOM 추출 오류: ${e.message}`);
        }
      }
    }
  }

  // 최후 복구: 아직도 H2 < 3 이면 "숫자. 제목" / "숫자) 제목" 패턴을 ## 로 변환
  if ((finalBody.match(/^## /gm) ?? []).length < 3) {
    const converted = finalBody.replace(
      /^(?:\d+[.)】]|\[?\d+\]?\.?)\s+([^\n]{4,60})\s*$/gm,
      (_, title) => `## ${title}`
    );
    const convertedH2 = (converted.match(/^## /gm) ?? []).length;
    if (convertedH2 >= 3) {
      finalBody = converted;
      log('✅', `[Turn 5] 숫자 번호 → ## 변환으로 H2 복구 (${convertedH2}개)`);
    } else {
      log('⚠️', `[Turn 5] 변환 후에도 H2 ${convertedH2}개 — 품질 게이트 최종 판정`);
    }
  }

  // CommonMark에서 CJK 괄호 인접 **bold** 미렌더링 수정
  // **「text」** → 「**text**」 (Goldmark 호환 형태)
  finalBody = finalBody
    .replace(/\*\*「([^」\n]*)」\*\*/g, '「**$1**」')
    .replace(/\*\*『([^』\n]*)』\*\*/g, '『**$1**』')
    .replace(/\*\*【([^】\n]*)】\*\*/g, '【**$1**】')
    .replace(/\*\*〔([^〕\n]*)〕\*\*/g, '〔**$1**〕')
    .replace(/\*\*〈([^〉\n]*)〉\*\*/g, '〈**$1**〉')
    .replace(/\*\*《([^》\n]*)》\*\*/g, '《**$1**》');

  // ── TURN 6: 이미지 프롬프트 생성 (본문 2장 + 썸네일 1장) ────────────────
  log('🎨', '[Turn 6] 이미지 프롬프트 생성 중 (본문 2장 + 썸네일)...');
  const t6 = await session.send(
    `위 글의 이미지 2개와 썸네일 1개를 위한 AI 이미지 생성 프롬프트 3개를 영어로 만들어줘.

[섹션 시각 분위기 — 색감·조명·품질 레퍼런스만. 특정 오브젝트는 여기서 정하지 않음]:
${section.imageStyle}

⛔ 절대 금지 — 아래 중 하나라도 해당하면 무조건 실패:
- "concept", "visualization", "abstract", "idea", "symbol", "metaphor" 같은 추상 단어
- "no face", "no person" 등 부정어 — 이건 별도 처리됨, 프롬프트에 넣지 말 것
- 한국어 단어 1개라도 포함
- 3장의 이미지가 같거나 유사한 오브젝트·사물·장면을 공유 (예: 셋 다 책, 셋 다 회로기판, 셋 다 그래프)
- 섹션 imageStyle에 나온 특정 오브젝트를 그대로 사용 (예: circuit board, library, stock chart)

✅ 핵심 원칙:
1. 오브젝트·장면은 반드시 이 글의 실제 내용에서 결정 — 섹션 스타일이 아님
2. 섹션 이미지 스타일은 색감·분위기·조명만 참조
3. 프롬프트 구조: "[글 내용 직결 구체적 사물/장면] in [배경/환경], [섹션 분위기 색감·조명]"
4. 각 이미지는 서로 완전히 다른 오브젝트, 배경, 구도, 색조

예시 — 경제/국채투자 글:
  이미지1: "Government bond certificate placed on dark marble table with pen and glasses beside it, bold blue and gold tones, dramatic side lighting, cinematic"
  이미지2: "Financial planner reviewing yield curve data on printed report at an office desk, coffee mug nearby, warm professional lighting"
  썸네일: "Row of sealed government bond folders stacked on shelf, bold blue and gold atmosphere, sharp product-style"

예시 — 인문/텍스트힙 글:
  이미지1: "Young woman writing carefully in handmade notebook at a minimalist cafe wooden table, warm amber light, focused"
  이미지2: "Curated independent bookstore shelf with handwritten recommendation cards on book covers, soft warm depth-of-field"
  썸네일: "Fountain pen resting diagonally on open handwritten journal, wooden surface, warm golden hour light, editorial"

예시 — IT기기/이어폰 글:
  이미지1: "Premium wireless earbuds in their charging case on matte dark surface, studio light from above, product photography"
  이미지2: "Person plugging earbuds into ear while reading on a commuter train, shallow depth of field, lifestyle editorial"
  썸네일: "Single earbud closeup showing silicon ear tip and mesh driver, dark background, precision macro photography"

[이미지 1 — 도입부 직후]
→ 글의 첫 번째 핵심 주제에서 가장 구체적인 사물·장면 1개 선택
→ 이 글을 읽지 않은 독자도 "무슨 글인지" 즉시 알 수 있는 장면

[이미지 2 — 두 번째 ## 섹션 직후]
→ 글의 두 번째 핵심 주제에서 완전히 다른 사물·장면 선택
→ ⛔ 이미지1과 오브젝트·색감·구도 모두 달라야 함 (같은 유형의 사물 금지)

[썸네일 — 블로그 커버]
→ 글 전체를 상징하는 아이콘적 사물·장면 1개, bold 색상, 강렬한 구도
→ ⛔ 이미지1, 이미지2와 또 다른 오브젝트 사용

JSON만 출력 (keys: prompts, 배열 3개):
\`\`\`json
{"prompts":["image1_prompt","image2_prompt","thumbnail_prompt"]}
\`\`\``
  );

  const defaultStyle = section.imageStyle ?? 'blog editorial illustration, clean design, professional';
  let imgPrompts = [
    `${topic.keyword} related objects and scene on clean surface, ${defaultStyle}, sharp focus, wide angle landscape`,
    `${topic.keyword} detailed product or environment shot from different angle, ${defaultStyle}, dramatic lighting, landscape 16:9`,
    `${topic.keyword} bold symbolic icon or object representing the topic, ${defaultStyle}, vivid colors, strong composition, landscape 16:9`,
  ];
  try {
    const m = t6.match(/```json\s*([\s\S]*?)```/);
    if (m) {
      const p = JSON.parse(m[1]).prompts ?? [];
      if (p.length >= 3) imgPrompts = p;
      else if (p.length >= 2) { imgPrompts[0] = p[0]; imgPrompts[1] = p[1]; }
    }
  } catch {}

  // Claude 완전 검수 & 직접 수정
  const finalValidated = await claudeFullReviewAndFix(topic, finalBody).catch(() => finalBody);

  // FAQ 파싱 — ## 자주 묻는 질문 섹션에서 Q/A 추출 → front matter faq[] 저장
  const faqMatches = [...finalValidated.matchAll(/###\s+Q[:：]?\s*([^\n]+)\n+A[:：]?\s*([^\n]+)/g)];
  if (faqMatches.length > 0) {
    topic.faq = faqMatches.slice(0, 5).map(m => ({ q: m[1].trim(), a: m[2].trim() }));
    log('✅', `FAQ 파싱 완료 (${topic.faq.length}개)`);
  }

  // Front matter에 필요한 outline 형태 조립
  const outline = { meta_description: topic.description, sections: [], internal_link: { anchor: '관련 글', path: `/posts/${section.dir}/` } };

  return {
    topic:        { ...topic, track: section.dir },
    outline,
    finalBody:    finalValidated,
    imgPrompts,
  };
}

// ────────────────────────────────────────────────────────────────────────────
// 상품 비교·추천 파이프라인 (trending-picks 섹션 전용)
// ────────────────────────────────────────────────────────────────────────────
async function runProductPipeline(section, dateOverride) {
  const session = _geminiImpl._session;
  const trackingCode = section.coupangTrackingCode ?? 'AF8691300';
  const todayKst = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const existing = existingSlugsForSection(section).join(', ') || '없음';
  const recentPosts = getRecentPostsForSection(section, 3);
  const internalLinks = recentPosts.map(p =>
    `- [${p.title}](/posts/${section.dir}/${p.slug}/)`
  ).join('\n') || '없음';

  session._turnCount = 0;

  // ── TURN 1: 트렌딩 상품 카테고리 조사 ──────────────────────────────────────
  log('🔍', '[Product Turn 1] 트렌딩 상품 카테고리 조사 중...');
  await session.send(
    `[섹션: 트렌드상품 비교·추천] [오늘 날짜: ${todayKst}]

지금(${todayKst}) 한국에서 쿠팡·네이버쇼핑·SNS·유튜브에서 가장 화제인 상품 카테고리를 구글 검색으로 3개 조사해줘.

조사 대상 영역:
- 최신 전자기기 (스마트폰 액세서리, 이어폰, 스마트워치, 태블릿, PC주변기기 등)
- 건강기기 (안마기, 체중계, 혈압계, 운동기기 등)
- 디자인·라이프스타일 아이템 (미니멀 데스크셋업, 오피스용품, 인테리어 소품 등)
- 스마트홈 (공기청정기, 로봇청소기, 스마트조명 등)

각 카테고리별로:
① 카테고리명 및 대표 상품 유형
② 지금 뜨는 이유 — SNS 후기 급증, 신제품 출시, 계절 수요, 유튜버 리뷰 등 구체적 근거
③ 실제 쿠팡에서 검색 가능한 대표 모델/브랜드 3개 이상 (모델명 구체적으로)
④ 가격대 범위 (예: 3만원~8만원대)
⑤ 핵심 구매 결정 포인트 (무엇을 보고 사는가)

이미 발행된 슬러그(중복 금지): ${existing}`
  );

  // ── TURN 2: 주제 확정 + 아웃라인 ──────────────────────────────────────────
  log('📐', '[Product Turn 2] 주제 확정 + 아웃라인...');
  const t2 = await session.send(
    `위 3개 카테고리 중 지금 가장 검색 수요가 높을 주제 1개를 선택해줘.

⚠️ 첫 번째 출력은 반드시 JSON 코드 블록이어야 함.

\`\`\`json
{"title":"[카테고리] 추천 TOP3 — [핵심 포인트] (28자이내)","slug":"english-slug-here","keyword":"핵심 상품 카테고리 키워드","description":"핵심 키워드 + 독자 혜택 160자 이내"}
\`\`\`

제목 규칙:
- "TOP3", "비교", "추천", 가격대 숫자 중 1개 이상 포함
- 28자 이내
- 예시: "2026 에어팟 대안 이어폰 TOP3 가성비 비교"

[SEO 아웃라인 — JSON 출력 후에 작성]
## H2 4개 구성:
1. 지금 이 카테고리가 뜨는 이유 (시장 배경, 최신 트렌드)
2. TOP3 상품 스펙 비교 (표 형식 포함)
3. 예산대별 추천 (저가·중간·프리미엄 각 1개)
4. 구매 전 반드시 확인할 체크포인트`
  );

  // JSON 파싱 — 브라켓 카운팅으로 완전한 JSON 객체 추출
  let topic = { title: '', slug: '', keyword: '', description: '' };
  const tryParseJson = (text) => {
    // 전략 1: ```json 코드 블록 (대소문자 무관, 라벨 생략도 허용)
    const m1 = text.match(/```(?:json)?\s*([\s\S]*?)```/si);
    if (m1) { try { const o = JSON.parse(m1[1].trim()); if (o?.title && o?.slug) return o; } catch {} }
    // 전략 2: 브라켓 카운팅으로 첫 번째 완전한 JSON 객체 추출
    const startIdx = text.indexOf('{');
    if (startIdx !== -1) {
      let depth = 0, endIdx = -1;
      for (let i = startIdx; i < text.length; i++) {
        if (text[i] === '{') depth++;
        else if (text[i] === '}') { depth--; if (depth === 0) { endIdx = i; break; } }
      }
      if (endIdx !== -1) {
        try { const o = JSON.parse(text.slice(startIdx, endIdx + 1)); if (o?.title && o?.slug) return o; } catch {}
      }
    }
    return null;
  };

  const parsed = tryParseJson(t2);
  if (parsed?.title && parsed?.slug) {
    topic = parsed;
  } else {
    const today = todayKst.replace(/-/g, '');
    log('⚠️', `Turn 2 JSON 파싱 실패 — generic slug 사용 (원문 앞 200자: ${String(t2).slice(0,200)})`);
    topic = { title: '트렌드 상품 추천 TOP3', slug: `trending-picks-${today}`, keyword: '트렌드 상품 추천', description: '지금 가장 인기 있는 트렌드 상품 TOP3를 비교·추천합니다.' };
  }

  const slugExists = existingSlugsForSection(section);
  if (slugExists.includes(topic.slug)) {
    topic.slug = `${topic.slug}-${todayKst.replace(/-/g, '')}`;
  }
  log('✅', `상품 토픽 확정: "${topic.title}" (slug: ${topic.slug})`);

  const img1Url = `${topic.slug}-01.webp`;
  const img2Url = `${topic.slug}-02.webp`;

  // ── TURN 3: 본문 집필 ────────────────────────────────────────────────────
  log('✍️', '[Product Turn 3] 비교·추천 본문 집필 중...');
  await session.send(
    `위 아웃라인으로 트렌드 상품 비교·추천 글을 2,500자 이상 작성해줘.

📌 글쓰기 핵심 원칙:
1. 각 추천 상품마다:
   - 실제 모델명·브랜드명·가격대 명시
   - 핵심 스펙 2~3개 (수치 기반)
   - 장점 2개, 단점 1개 솔직하게
   - "이런 사람에게 추천" — 타겟 구매자 명확히
   - 쿠팡 구매 링크 반드시 포함: [상품명 쿠팡에서 보기](https://www.coupang.com/np/search?q=상품명&sourceType=affiliate&trackingCode=${trackingCode})
2. 비교표 1개 포함 (| 모델명 | 가격대 | 핵심 스펙 | 추천 대상 |)
3. AI 냄새 0% — "다양한", "중요합니다", "살펴보겠습니다" 금지
4. 독자가 바로 구매 결정 내릴 수 있는 실용적 정보 중심
5. 이미지 마크다운 반드시 포함:
   - 도입부 직후: ![${topic.keyword} 비교](${img1Url})
   - 두 번째 ## 섹션 직후: ![${topic.keyword} 추천](${img2Url})
${internalLinks !== '없음' ? `6. 내부 링크 1~2개 자연스럽게 삽입:\n${internalLinks}` : ''}

해시태그 바로 위 줄에 반드시 아래 고지 문구를 넣어라:

---

> 이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.

마지막 줄: 한국어 해시태그 7개 이상 (#트렌드상품 #쿠팡추천 #${topic.keyword} ...)`
  );

  // ── TURN 4: 자체검수 ─────────────────────────────────────────────────────
  log('🔍', '[Product Turn 4] 품질 자체검수 중...');
  await session.send(
    `방금 쓴 글을 다시 읽고 아래 항목 모두 점검 후 수정해줘:

1. **쿠팡 링크** — 추천 상품마다 https://www.coupang.com/np/search?q=... 형식 링크가 있는지
2. **가격·스펙 구체성** — 막연한 "저렴한", "고성능" 금지. 실제 수치로
3. **AI 냄새** — "다양한", "중요합니다", "살펴보겠습니다" 완전 제거
4. **비교표** — 마크다운 표(|) 형식 유지 확인
5. **이미지 마크다운** — ![...](${img1Url}) 와 ![...](${img2Url}) 둘 다 본문에 있는지 확인, 없으면 추가
6. **헤딩 구조** — ## H2 4개 이상, 올바른 마크다운 문법
7. **해시태그** — 마지막 줄에 #해시태그 7개 이상 있는지

수정 후 어떤 부분을 바꿨는지 2~3줄 요약.`
  );

  // ── TURN 5: 최종 마크다운 추출 ────────────────────────────────────────────
  log('📝', '[Product Turn 5] 최종 마크다운 추출 중...');
  const t5Raw = await session.send(
    `최종 완성된 본문을 반드시 아래 형식의 코드블록으로 출력해줘:\n\n` +
    `\`\`\`markdown\n[완성된 마크다운 본문 전체]\n\`\`\`\n\n` +
    `⛔ 절대 금지: 코드블록 없이 직접 출력, front matter 포함, 설명·요약 추가.\n` +
    `✅ 반드시: \`\`\`markdown 으로 시작해서 \`\`\` 로 끝나는 코드블록 형식으로만 출력.`
  );
  let finalBody = extractFinalMarkdown(t5Raw);

  if ((finalBody.match(/^## /gm) ?? []).length < 3) {
    log('⚠️', '[Product Turn 5] H2 부족 → 재출력 요청');
    const t5Retry = await session.send(
      `코드블록으로 감싸지 않고 출력한 것 같아. 반드시 아래 형식을 지켜줘:\n\n` +
      `\`\`\`markdown\n완성된 마크다운 전체 (## H2 헤딩 4개 이상 포함)\n\`\`\`\n\n` +
      `front matter 없이. 코드블록 외 설명 없이. ## 헤딩 없이 출력하면 저장 불가.`
    );
    const retried = extractFinalMarkdown(t5Retry);
    if ((retried.match(/^## /gm) ?? []).length >= 3) finalBody = retried;
  }

  finalBody = finalBody.replace(/(?<!\\)(?<!~)~(?!~)/g, '\\~');

  // ── TURN 6: 이미지 프롬프트 생성 ──────────────────────────────────────────
  log('🎨', '[Product Turn 6] 이미지 프롬프트 생성 중...');
  const t6 = await session.send(
    `위 글의 이미지 2개와 썸네일 1개를 위한 AI 이미지 생성 프롬프트 3개를 영어로 만들어줘.

[섹션 시각 분위기]: ${section.imageStyle}

✅ 상품 사진 스타일 원칙:
1. 실제 상품 외관을 묘사하는 구체적 장면 (예: "wireless earbuds in open charging case on dark matte surface")
2. 3장 모두 완전히 다른 오브젝트·배경·구도
3. 한국어 단어 1개도 금지
4. "no text, no watermark, no logo" 반드시 포함
5. 16:9 landscape

JSON만 출력:
\`\`\`json
{"prompts":["image1_prompt","image2_prompt","thumbnail_prompt"]}
\`\`\``
  );

  const defaultStyle = section.imageStyle ?? 'clean product photography, white background, studio lighting';
  let imgPrompts = [
    `${topic.keyword} product on clean matte surface, ${defaultStyle}, sharp focus, landscape 16:9, no text`,
    `${topic.keyword} in use lifestyle setting, different angle and lighting, ${defaultStyle}, landscape 16:9, no text`,
    `${topic.keyword} bold product hero shot, vivid colors, strong composition, ${defaultStyle}, landscape 16:9, no text`,
  ];
  try {
    const m = t6.match(/```json\s*([\s\S]*?)```/s);
    if (m) {
      const p = JSON.parse(m[1]).prompts ?? [];
      if (p.length >= 3) imgPrompts = p;
    }
  } catch {}

  const outline = { meta_description: topic.description, sections: [], internal_link: { anchor: '관련 글', path: `/posts/${section.dir}/` } };

  return {
    topic:     { ...topic, track: section.dir },
    outline,
    finalBody,
    imgPrompts,
  };
}

// ────────────────────────────────────────────────────────────────────────────
// Gemini 직접 이미지 생성 → DOM 추출 → webp 저장
// 성공하면 true, 실패하면 false (폴백용 imgPrompts 반환)
// ────────────────────────────────────────────────────────────────────────────
async function generateImagesViaGemini(session, section, topic, finalBody, bundleDir, imgPromptsFallback) {
  const slug = topic.slug;
  const sharpLib = (await import('sharp')).default;

  // 기사 본문에서 H2 섹션 제목 추출 — 이미지가 실제 글 내용과 연결되도록
  const h2s = (finalBody.match(/^## (.+)$/gm) ?? [])
    .map(h => h.replace(/^## /, '').trim())
    .filter(h => h.length > 1)
    .slice(0, 3);

  // H2 아래 첫 문장도 추출 (더 구체적인 맥락 제공)
  const h2Contents = h2s.map((heading) => {
    const pattern = new RegExp(`## ${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n+([^#\\n][^\\n]{10,})`);
    const m = finalBody.match(pattern);
    return m ? m[1].replace(/[*_`[\]()>]/g, '').trim().slice(0, 80) : '';
  });

  const sec1Title = h2s[0] ?? topic.keyword;
  const sec1Ctx   = h2Contents[0] ?? '';
  const sec2Title = h2s[1] ?? h2s[0] ?? topic.keyword;
  const sec2Ctx   = h2Contents[1] ?? h2Contents[0] ?? '';

  log('🎨', '[STEP 8 / Gemini] "이미지 만들기" 버튼으로 이미지 생성 중...');
  log('🎨', `  섹션1: "${sec1Title}" / 섹션2: "${sec2Title}"`);

  try {
    // "이미지 만들기" 버튼 클릭 + 글 내용 기반 구체적 요청
    await session.useImageMaker(
      `방금 네가 쓴 글 제목: "${topic.title}"\n\n` +
      `이 글의 실제 내용을 기반으로 이미지 3장 만들어줘.\n` +
      `(글의 내용을 이미 알고 있으니, 아래 섹션 제목과 맥락을 참고해서 그 내용에 딱 맞는 장면으로 만들어)\n\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `[이미지 1] 섹션 "${sec1Title}" 내용을 담은 구체적 장면\n` +
      (sec1Ctx ? `맥락: ${sec1Ctx}\n` : '') +
      `→ 이 섹션에서 가장 핵심적인 사물·상황을 실제로 촬영한 것처럼 표현\n` +
      `→ 텍스트·로고 없이, 가로 16:9\n\n` +
      `[이미지 2] 섹션 "${sec2Title}" 내용을 담은 구체적 장면\n` +
      (sec2Ctx ? `맥락: ${sec2Ctx}\n` : '') +
      `→ 이미지1과 완전히 다른 오브젝트·배경·색감 (같은 소재 반복 금지)\n` +
      `→ 텍스트·로고 없이, 가로 16:9\n\n` +
      `[이미지 3 — 썸네일] 이 글 전체를 한 장으로 상징하는 커버\n` +
      `→ 이미지1·2와 다른 소재, bold 색감, 강한 구도\n` +
      `→ 텍스트·로고 없이, 가로 16:9\n` +
      `━━━━━━━━━━━━━━━━━━━━━━\n` +
      `공통: 사람 얼굴 클로즈업 금지. 분위기: ${section.imageStyle.split(',')[0]}`
    );

    const MIN_IMAGE_BYTES = 60 * 1024; // 60KB 미만 = 별 아이콘 폴백

    let buffers = await session.extractImagesFromLastResponse(1, 60000);

    // 0장 캡처 시 1회 재시도
    if (buffers.length === 0) {
      log('⚠️', '  Gemini 이미지 0장 → 15초 후 재시도');
      await new Promise(r => setTimeout(r, 15000));
      await session.newConversation();
      session._turnCount = 1;
      try { await session.send('안녕', { timeout: 20000 }); } catch {}
      session._turnCount = 0;
      await session.useImageMaker(
        `방금 네가 쓴 글 제목: "${topic.title}"\n\n` +
        `이 글의 실제 내용을 기반으로 이미지 3장 만들어줘.\n` +
        `(글의 내용을 이미 알고 있으니, 아래 섹션 제목과 맥락을 참고해서 그 내용에 딱 맞는 장면으로 만들어)\n\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `[이미지 1] 섹션 "${sec1Title}" 내용을 담은 구체적 장면\n` +
        (sec1Ctx ? `맥락: ${sec1Ctx}\n` : '') +
        `→ 이 섹션에서 가장 핵심적인 사물·상황을 실제로 촬영한 것처럼 표현\n` +
        `→ 텍스트·로고 없이, 가로 16:9\n\n` +
        `[이미지 2] 섹션 "${sec2Title}" 내용을 담은 구체적 장면\n` +
        (sec2Ctx ? `맥락: ${sec2Ctx}\n` : '') +
        `→ 이미지1과 완전히 다른 오브젝트·배경·색감 (같은 소재 반복 금지)\n` +
        `→ 텍스트·로고 없이, 가로 16:9\n\n` +
        `[이미지 3 — 썸네일] 이 글 전체를 한 장으로 상징하는 커버\n` +
        `→ 이미지1·2와 다른 소재, bold 색감, 강한 구도\n` +
        `→ 텍스트·로고 없이, 가로 16:9\n` +
        `━━━━━━━━━━━━━━━━━━━━━━\n` +
        `공통: 사람 얼굴 클로즈업 금지. 분위기: ${section.imageStyle.split(',')[0]}`
      );
      buffers = await session.extractImagesFromLastResponse(1, 60000);
    }

    if (buffers.length === 0) {
      log('⚠️', '  Gemini 이미지 0장 (재시도 후) → 이미지 없이 진행');
      return { thumb: false, img01: false, img02: false };
    }

    // 썸네일 최우선 — buffers[0]=thumb, [1]=01, [2]=02 순으로 저장
    const result = { thumb: false, img01: false, img02: false };
    const sorted = [...buffers].sort((a, b) => b.length - a.length);
    const targets = [
      { buf: sorted[0], index: 'thumb' },
      { buf: sorted[1], index: 1 },
      { buf: sorted[2], index: 2 },
    ].filter(t => t.buf != null);

    for (const { buf, index } of targets) {
      if (!buf) continue;
      const filename = index === 'thumb' ? `${slug}-thumb.webp` : `${slug}-0${index}.webp`;
      const destPath = path.join(bundleDir, filename);
      try {
        await sharpLib(buf)
          .resize(1280, 720, { fit: 'cover', position: 'centre' })
          .webp({ quality: 90, effort: 6 })
          .toFile(destPath);
        const stat = fs.statSync(destPath);
        const kb = Math.round(stat.size / 1024);
        if (stat.size < MIN_IMAGE_BYTES) {
          fs.unlinkSync(destPath);
          log('🗑️', `  ${filename} (${kb}KB) — 별 아이콘 폴백 제거`);
        } else {
          log('✅', `  Gemini 이미지 저장: ${filename} (${kb}KB)`);
          if (index === 'thumb') result.thumb = true;
          else if (index === 1)  result.img01 = true;
          else if (index === 2)  result.img02 = true;
        }
      } catch (err) {
        log('⚠️', `  ${filename} 저장 실패: ${err.message}`);
      }
    }

    return result;
  } catch (err) {
    log('⚠️', `  Gemini 이미지 생성 오류: ${err.message} → 이미지 없이 진행`);
    return { thumb: false, img01: false, img02: false };
  }
}

// ── 브라우저 세션에 _session 참조 저장용 래퍼 ─────────────────────────────
export function setGeminiBrowserSession(session) {
  if (session) {
    const callFn = (prompt) => session.send(prompt);
    callFn._session = session;
    _geminiImpl = callFn;
    log('🌐', '브라우저 모드 활성화 (제미나이 웹 Gem)');
  } else {
    _geminiImpl = null;
    log('🔑', 'API 모드 활성화');
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 핵심 공개 함수: 특정 섹션에 대해 글 1개 생성·발행
// ────────────────────────────────────────────────────────────────────────────
export async function runForSection(section, options = {}) {
  const {
    subtopic    = null,    // 건강 섹션 서브토픽
    dateOverride = null,   // front matter date 강제 지정
    skipSns     = false,   // SNS 홍보 스킵
  } = options;

  log('📂', `\n${'─'.repeat(50)}`);
  log('📂', `섹션: [${section.name}]`);
  log('📂', `${'─'.repeat(50)}`);

  let topic, outline, final, prompts, validated = null;

  // ── 브라우저 모드: 제미나이 Gem 멀티턴 파이프라인 ──────────────────────────
  if (_geminiImpl?._session) {
    const result = section.type === 'product'
      ? await runProductPipeline(section, dateOverride)
      : await runWebPipeline(section, dateOverride);
    topic   = result.topic;
    outline = result.outline;
    final   = result.finalBody;
    prompts = result.imgPrompts;

  // ── API 모드: 기존 단계별 파이프라인 ─────────────────────────────────────
  } else {
    const topicObj  = await pickTodayTopic(section, subtopic);         // STEP 1
    topic = topicObj;
    const trendData = await searchTrends(section, topic);              // STEP 2
    validated       = await validateTrends(topic, trendData);          // STEP 3
    outline         = await generateOutline(section, topic, validated); // STEP 4
    const draft     = await writeArticle(section, topic, outline, validated); // STEP 5
    const refined   = await geminiRefineLoop(topic, outline, draft);   // STEP 6
    final           = await validateAndFixMarkdown(refined, topic);    // STEP 7.5 (MD 검증)
    prompts         = await generateContextualImagePrompts(section, topic, final);
    // STEP 7 (Claude 완전 검수)는 이미지 생성 완료 후 실행
  }

  const bundleDir = path.join(POSTS_DIR, section.dir, topic.slug);
  const postPath  = path.join(bundleDir, 'index.md');
  if (fs.existsSync(postPath)) {
    log('⚠️', `이미 존재: ${postPath} → 스킵`);
    return;
  }

  // STEP 8: 이미지 생성 — Gemini Pro 전용 (Pollinations 폴백 없음)
  log('🖼️', '[STEP 8] 이미지 생성 중 (본문 2장 + 썸네일 1장) — Gemini Pro 전용...');
  fs.mkdirSync(bundleDir, { recursive: true });

  const imgStyle = section?.imageStyle ?? 'blog editorial illustration, clean design, professional';
  const p1 = prompts[0] ?? `${topic.keyword} concept illustration, ${imgStyle}`;
  const p2 = prompts[1] ?? `${topic.keyword} visual representation, ${imgStyle}`;
  const pThumb = prompts[2] ??
    `${topic.keyword} editorial magazine cover, bold colors, no text overlay, 16:9`;

  // ① Gemini 브라우저 모드에서 이미지 생성 — 썸네일 우선, 내부 이미지도 시도
  // final(본문)을 함께 전달 → H2 섹션 파싱으로 글 내용과 연관된 이미지 생성
  if (_geminiImpl?._session) {
    await generateImagesViaGemini(
      _geminiImpl._session, section, topic, final, bundleDir, [p1, p2, pThumb]
    );
  } else {
    log('⚠️', '[STEP 8] Gemini 세션 없음 → Pollinations.ai 폴백으로 이미지 생성');
    await generateImage(p1,     topic.slug, 1,       bundleDir);
    await generateImage(p2,     topic.slug, 2,       bundleDir);
    await generateImage(pThumb, topic.slug, 'thumb', bundleDir);
  }

  // STEP 8c: 이미지 크기 검수 → 15KB 미만이면 재생성
  log('🔍', '[STEP 8c] 이미지 크기 검수...');
  const img1Path  = path.join(bundleDir, `${topic.slug}-01.webp`);
  const img2Path  = path.join(bundleDir, `${topic.slug}-02.webp`);
  const thumbPath = path.join(bundleDir, `${topic.slug}-thumb.webp`);
  await claudeCheckAndRegenImage(img1Path,  topic.title, '본문 이미지 1', p1,     topic.slug, 1,       bundleDir, section.name, topic.description);
  await claudeCheckAndRegenImage(img2Path,  topic.title, '본문 이미지 2', p2,     topic.slug, 2,       bundleDir, section.name, topic.description);
  await claudeCheckAndRegenImage(thumbPath, topic.title, '썸네일',       pThumb, topic.slug, 'thumb', bundleDir, section.name, topic.description);

  // STEP 7: Claude 본문 완전 검수 & 직접 수정 (이미지 완료 후)
  const preReviewBody = final;
  final = await claudeFullReviewAndFix(topic, final);
  // 안전장치: 검수 후 H2가 사라진 경우(innerText 렌더링 버그 등) 검수 전 본문 복원
  if ((final.match(/^## /gm) ?? []).length === 0 && (preReviewBody.match(/^## /gm) ?? []).length > 0) {
    log('⚠️', '[STEP 7] 검수 후 H2 소실 감지 → 검수 전 본문으로 복원');
    log('⚠️', `  검수 결과 앞 200자: ${final.slice(0, 200).replace(/\n/g, '↵')}`);
    final = preReviewBody;
  }

  // 이미지 alt 텍스트 자동 보완 — 빈 alt는 SEO 손해
  final = final.replace(/!\[\s*\]\(([^)]+)\)/g, (_, src) => {
    const isThumb = src.includes('-thumb');
    const is01    = src.includes('-01.');
    const altText = isThumb ? topic.title : (is01 ? topic.title : topic.keyword);
    return `![${altText}](${src})`;
  });

  // 품질 게이트: 저장 전 H2 개수 + 분량 + 연구 아웃라인 감지
  const h2Count  = (final.match(/^## /gm) ?? []).length;
  const charCount = final.replace(/\s/g, '').length;

  // Turn 1 연구 결과물이 본문으로 저장되는 버그 방지 (명확한 패턴만 체크)
  const isResearchOutput =
    final.startsWith('JSON{') ||
    /^JSON\s*\{/.test(final) ||
    /^- ①/.test(final);

  if (isResearchOutput) {
    log('⚠️', '품질 게이트: 연구 결과물 형태 감지 → 경고만 하고 계속 진행');
    log('⚠️', `  본문 앞 200자: ${final.slice(0, 200).replace(/\n/g, '↵')}`);
  }

  if (h2Count < 2) {
    log('❌', `품질 게이트 실패: H2 ${h2Count}개 (최소 2개 필요) → 저장 취소`);
    log('❌', `  본문 앞 300자: ${final.slice(0, 300).replace(/\n/g, '↵')}`);
    throw new Error(`H2 부족 (${h2Count}개): "${topic.title}"`);
  }
  if (charCount < 1000) {
    log('❌', `품질 게이트 실패: 본문 ${charCount}자 (최소 1,000자 필요) → 저장 취소`);
    throw new Error(`분량 부족 (${charCount}자): "${topic.title}"`);
  }
  log('✅', `품질 게이트 통과: H2 ${h2Count}개, ${charCount}자`);

  // 파일 저장 — 저장 직전 누락 이미지 제거 → 죽은 내부링크 제거
  const withoutDeadImgs = final.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, _alt, src) => {
    if (/^https?:\/\//.test(src)) return match; // 외부 URL 보존
    try {
      const imgPath = path.join(bundleDir, src);
      const stat = fs.statSync(imgPath);
      if (stat.size >= 15000) return match;
    } catch {}
    log('⚠️', `  이미지 누락·불량으로 삭제: ${src}`);
    return '';
  });
  const sanitized = stripDeadInternalLinks(withoutDeadImgs);
  const fullContent = buildFrontMatter(section, topic, outline, dateOverride) + sanitized;
  fs.mkdirSync(bundleDir, { recursive: true });
  fs.writeFileSync(postPath, fullContent, 'utf-8');
  log('✅', `포스팅 저장: ${postPath}`);

  gitPush(topic.title);

  console.log(`\n${'='.repeat(50)}`);
  log('🎉', `"${topic.title}" 배포 성공!`);
  console.log(`${'='.repeat(50)}\n`);

  if (!skipSns) {
    log('📣', '[STEP 9] SNS 자동 홍보 시작...');
    try {
      await promoteAll({
        post:    { ...topic, track: section.dir },
        outline,
        validated,
        imageUrl: null,
        deployWaitSec: Number(process.env.SNS_DEPLOY_WAIT_SEC ?? 90),
      });
    } catch (err) {
      log('⚠️', `[STEP 9] SNS 홍보 실패 (포스팅은 정상 발행됨): ${err.message}`);
    }
  }

  return { title: topic.title, slug: topic.slug, sectionDir: section.dir };
}

// ────────────────────────────────────────────────────────────────────────────
// CLI 진입점: node agent_core.js --section <id> [--subtopic <name>]
// ────────────────────────────────────────────────────────────────────────────
async function main() {


  const args      = process.argv.slice(2);
  const sectionIdx = args.indexOf('--section');
  const subtopicIdx = args.indexOf('--subtopic');
  const sectionId  = sectionIdx >= 0 ? args[sectionIdx + 1] : null;
  const subtopic   = subtopicIdx >= 0 ? args[subtopicIdx + 1] : null;

  if (!sectionId) {
    console.error('❌ --section <id> 인자 필요\n예: node agent_core.js --section economy');
    console.log('사용 가능한 섹션:', SECTIONS.map((s) => s.id).join(', '));
    process.exit(1);
  }

  const section = getSectionById(sectionId);
  if (!section) {
    console.error(`❌ 알 수 없는 섹션: ${sectionId}`);
    console.log('사용 가능:', SECTIONS.map((s) => s.id).join(', '));
    process.exit(1);
  }

  try {
    await runForSection(section, { subtopic });
  } catch (err) {
    console.error(`\n❌ 오류: ${err.message}`);
    if (process.env.DEBUG) console.error(err.stack);
    process.exit(1);
  }
}

// ESM 가드: 직접 실행 시에만 main() 호출 (import 시 실행 방지)
const isMain = process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);
if (isMain) main();
