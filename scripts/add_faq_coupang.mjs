/**
 * add_faq_coupang.mjs
 * bimil.site 전체 포스트에 FAQ + 쿠팡 링크 일괄 추가
 * 사용: node scripts/add_faq_coupang.mjs
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, basename } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = join(__dirname, '..', 'content', 'posts');
const TRACK = 'AF8691300';

// 카테고리별 FAQ (3 Q&A)
const FAQ = {
  society: `
## 자주 묻는 질문 (FAQ)

**Q. 이 뉴스의 공식 출처와 최신 업데이트는 어디서 확인하나요?**
A. 정부 발표는 정부24(gov.kr), 행정안전부, 보건복지부 등 각 담당 부처 공식 사이트에서 확인할 수 있습니다. 주요 언론사 앱 알림을 설정해 두면 속보를 빠르게 받아볼 수 있습니다.

**Q. 비슷한 사회 이슈는 어디서 더 볼 수 있나요?**
A. 트렌드줌 [사회 카테고리](/posts/society/)에서 최신 사회 이슈를 모아 볼 수 있습니다. 관련 키워드로 검색하면 연관 글도 함께 확인할 수 있습니다.

**Q. 일상생활에 직결되는 생활용품·안전용품은 어디서 구매하나요?**
A. 가성비 좋은 생활용품은 쿠팡 로켓배송을 통해 빠르게 받아볼 수 있습니다.

[생활용품 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EC%83%9D%ED%99%9C%EC%9A%A9%ED%92%88&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  economy: `
## 자주 묻는 질문 (FAQ)

**Q. 경제 지표·환율·주가는 어디서 실시간으로 확인하나요?**
A. 네이버 금융(finance.naver.com), 한국은행 경제통계시스템(ecos.bok.or.kr), 통계청 KOSIS에서 실시간 경제 지표를 확인할 수 있습니다.

**Q. 경제 흐름을 더 깊이 이해하려면 어떤 공부가 필요한가요?**
A. 거시경제, 금융 기초, 주식·채권 원리 순서로 공부하면 경제 뉴스를 읽는 눈이 빠르게 트입니다. 입문 도서부터 시작하는 것을 추천합니다.

**Q. 재테크·투자 도서는 어디서 구매하면 좋나요?**
A. 쿠팡에서 로켓배송으로 빠르게 받아볼 수 있습니다.

[재테크 도서 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EC%9E%AC%ED%85%8C%ED%81%AC+%EB%8F%84%EC%84%9C&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  health: `
## 자주 묻는 질문 (FAQ)

**Q. 건강 정보를 신뢰할 수 있는 공식 출처는 어디인가요?**
A. 질병관리청(kdca.go.kr), 대한의학회, 국민건강정보포털(health.kdca.go.kr)에서 근거 기반 건강 정보를 확인할 수 있습니다. 증상이 있다면 반드시 의료기관을 방문하세요.

**Q. 건강기능식품 선택 시 무엇을 확인해야 하나요?**
A. 식품의약품안전처 인증 여부, 주요 성분 함량, GMP 인증 여부를 확인하세요. 복용 중인 약이 있다면 반드시 의사·약사와 상담 후 복용하는 것이 안전합니다.

**Q. 겨울철 건강 관리에 도움이 되는 용품은 어디서 구매하나요?**
A. 건강기능식품, 의료기기, 위생용품 등을 쿠팡 로켓배송으로 빠르게 받아볼 수 있습니다.

[건강식품·의료용품 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EA%B1%B4%EA%B0%95%EA%B8%B0%EB%8A%A5%EC%8B%9D%ED%92%88&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  humanities: `
## 자주 묻는 질문 (FAQ)

**Q. 한국 문학·인문학 관련 최신 소식은 어디서 확인하나요?**
A. 한국문학번역원, 대한민국역사박물관, 국립중앙박물관 공식 홈페이지에서 최신 전시·공모·수상 소식을 확인할 수 있습니다.

**Q. 인문학 입문 도서를 추천받을 수 있나요?**
A. 철학, 역사, 문학 순으로 접근하면 좋습니다. 각 분야 베스트셀러부터 시작해 관심 분야를 넓혀가는 방법을 추천합니다.

**Q. 도서·문화 상품권은 어디서 구매하면 좋나요?**
A. 쿠팡에서 도서, 문화상품권을 로켓배송으로 편리하게 구매할 수 있습니다.

[도서·문화상품 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EB%8F%84%EC%84%9C&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  sports: `
## 자주 묻는 질문 (FAQ)

**Q. 스포츠 경기 일정과 중계는 어디서 확인하나요?**
A. 네이버 스포츠, 스포티비나우, 각 연맹 공식 홈페이지에서 경기 일정과 중계 채널을 확인할 수 있습니다. OTT 플랫폼별 스포츠 중계 현황도 미리 확인하세요.

**Q. 선수 성적·순위·이적 정보는 어디서 보나요?**
A. Transfermarkt, 각 리그 공식 홈페이지, Sofascore 등에서 실시간 성적과 선수 데이터를 확인할 수 있습니다.

**Q. 스포츠 관람·운동에 필요한 용품은 어디서 구매하나요?**
A. 스포츠 용품, 직관 굿즈, 운동기구를 쿠팡에서 비교하고 구매할 수 있습니다.

[스포츠용품 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EC%8A%A4%ED%8F%AC%EC%B8%A0%EC%9A%A9%ED%92%88&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  'it-devices': `
## 자주 묻는 질문 (FAQ)

**Q. IT 기기 구매 전 비교 사이트는 어디가 좋나요?**
A. 다나와(danawa.com), 에누리(enuri.com)에서 가격 비교를 하고, 유튜브 리뷰와 커뮤니티 사용기를 함께 참고하면 합리적인 선택을 할 수 있습니다.

**Q. 중고 IT 기기는 어디서 거래하면 안전한가요?**
A. 번개장터, 중고나라에서 직거래 또는 안전결제를 이용하고, 직접 테스트 후 구매하는 것이 좋습니다. AS 여부도 반드시 확인하세요.

**Q. 최신 IT 기기를 가장 빠르게 구매하려면?**
A. 쿠팡 로켓직구·로켓배송으로 최신 전자기기를 빠르게 받아볼 수 있습니다.

[IT기기·전자제품 쿠팡에서 보기](https://www.coupang.com/np/search?q=IT%EA%B8%B0%EA%B8%B0&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  'world-travel': `
## 자주 묻는 질문 (FAQ)

**Q. 해외여행 전 필수로 확인해야 할 정보는?**
A. 외교부 해외안전여행(0404.go.kr)에서 여행경보, 비자 요건, 현지 안전 정보를 반드시 확인하세요. 여행자보험 가입과 현지 긴급연락처 저장도 필수입니다.

**Q. 항공권과 숙박 최저가는 어디서 비교하나요?**
A. 스카이스캐너, 네이버 항공, 카약(kayak.com)에서 항공권을 비교하고, 아고다·부킹닷컴·에어비앤비에서 숙박을 비교할 수 있습니다.

**Q. 여행 준비물과 여행용품은 어디서 구매하면 좋나요?**
A. 캐리어, 여행 파우치, 보조배터리, 압축팩 등 여행 필수품을 쿠팡에서 비교 구매할 수 있습니다.

[여행용품 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EC%97%AC%ED%96%89%EC%9A%A9%ED%92%88&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  'latest-tech': `
## 자주 묻는 질문 (FAQ)

**Q. 최신 기술 트렌드를 가장 빠르게 파악하는 방법은?**
A. MIT Technology Review, TechCrunch, 국내는 테크크런치 한국, IT조선 등을 구독하면 최신 기술 소식을 빠르게 접할 수 있습니다. 각 기업 공식 블로그와 프레스룸도 참고하세요.

**Q. AI·반도체 등 첨단기술 관련 주식 정보는 어디서 보나요?**
A. 네이버 금융, 한국거래소, Yahoo Finance에서 개별 종목 정보를 확인할 수 있습니다. 투자는 반드시 본인 판단과 책임 하에 결정하세요.

**Q. 최신 스마트기기와 AI 관련 제품은 어디서 구매하나요?**
A. 최신 스마트기기, AI 기기, 첨단 가전을 쿠팡에서 비교 구매할 수 있습니다.

[최신 스마트기기 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EC%8A%A4%EB%A7%88%ED%8A%B8%EA%B8%B0%EA%B8%B0&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  entertainment: `
## 자주 묻는 질문 (FAQ)

**Q. 연예 뉴스와 이슈를 빠르게 확인하는 방법은?**
A. 네이버 연예, 한국 연예 전문 매체(스포츠조선, OSEN, 텐아시아 등)를 구독하거나, 각 아티스트 공식 SNS를 팔로우하면 최신 소식을 빠르게 받아볼 수 있습니다.

**Q. 콘서트·팬미팅 티켓 예매는 어디서 하나요?**
A. 인터파크 티켓, 멜론 티켓, 예스24 공연에서 주요 공연 티켓을 예매할 수 있습니다. 오픈 일정을 미리 캘린더에 메모해 두는 것이 좋습니다.

**Q. 아이돌·연예인 관련 굿즈와 앨범은 어디서 구매하나요?**
A. 공식 굿즈샵, 쿠팡, 위버스샵 등에서 구매할 수 있습니다. 쿠팡은 로켓배송으로 빠르게 받아볼 수 있습니다.

[K-POP 앨범·굿즈 쿠팡에서 보기](https://www.coupang.com/np/search?q=kpop+%EC%95%A8%EB%B2%94&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  'trending-picks': `
## 자주 묻는 질문 (FAQ)

**Q. 쿠팡 로켓배송 상품은 얼마나 빨리 받을 수 있나요?**
A. 로켓배송 상품은 주문 다음 날(오후 11:59 이전 주문 시), 일부는 당일 또는 새벽 배송이 가능합니다. 배송 조건은 상품 페이지에서 확인하세요.

**Q. 쿠팡 최저가 비교와 가격 추이는 어디서 확인하나요?**
A. 쿠팡 내 가격 비교 기능과 함께 에누리, 다나와, 네이버쇼핑에서 타 쇼핑몰 가격과 비교할 수 있습니다. 쿠팡의 특가 행사는 로켓와우 회원에게 먼저 오픈되는 경우가 많습니다.

**Q. 이 포스팅의 쿠팡 링크를 클릭하면 추가 비용이 드나요?**
A. 추가 비용은 없습니다. 본 포스팅은 쿠팡 파트너스 활동의 일환으로 일정 수수료를 제공받습니다. 소비자 구매 가격에는 영향을 주지 않습니다.

*이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.*`,

  'kr-realestate': `
## 자주 묻는 질문 (FAQ)

**Q. 부동산 실거래가와 시세는 어디서 확인하나요?**
A. 국토교통부 실거래가 공개시스템(rt.molit.go.kr), 네이버 부동산, 카카오맵 부동산에서 실거래가와 현재 시세를 확인할 수 있습니다.

**Q. 청약 일정과 조건은 어디서 확인하나요?**
A. 청약홈(applyhome.co.kr)에서 아파트 분양 청약 일정, 조건, 당첨자 발표를 모두 확인할 수 있습니다. 청약통장 납입 현황도 함께 관리하세요.

**Q. 이사·인테리어·생활 필수품 준비는 어떻게 하나요?**
A. 이사 준비물과 인테리어 용품, 생활가전을 쿠팡에서 한 번에 비교하고 구매할 수 있습니다.

[이사·인테리어 용품 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EC%9D%B4%EC%82%AC%EC%9A%A9%ED%92%88&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  'us-trends': `
## 자주 묻는 질문 (FAQ)

**Q. 글로벌 트렌드와 미국 소식을 빠르게 파악하는 방법은?**
A. Bloomberg, Reuters, BBC News 등 글로벌 미디어와 함께 구글 트렌드(trends.google.com)를 활용하면 세계적인 관심 트렌드를 실시간으로 파악할 수 있습니다.

**Q. 미국 경제 지표는 어디서 확인하나요?**
A. 미국 연방준비제도(federalreserve.gov), 미국 노동통계국(bls.gov), Yahoo Finance에서 주요 경제 지표를 확인할 수 있습니다.

**Q. 글로벌 트렌드 관련 도서와 정보는 어디서 구매하나요?**
A. 경제·트렌드 분석 도서를 쿠팡에서 로켓배송으로 받아볼 수 있습니다.

[트렌드 도서 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EA%B8%80%EB%A1%9C%EB%B2%8C+%ED%8A%B8%EB%A0%8C%EB%93%9C+%EB%8F%84%EC%84%9C&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,

  'japan-trends': `
## 자주 묻는 질문 (FAQ)

**Q. 일본 트렌드와 문화를 파악하는 좋은 방법은?**
A. NHK World, 일본 관광청 공식 사이트, 국내 일본문화 전문 매체를 통해 최신 일본 트렌드를 파악할 수 있습니다. X(트위터) 일본 트렌드 탭도 유용합니다.

**Q. 일본 여행 준비 시 필수 확인 사항은?**
A. 외교부 해외안전여행(0404.go.kr)에서 여행경보를 확인하고, 비자 면제 여부, 엔화 환전, 현지 교통 패스(JR 패스 등)를 미리 준비하세요.

**Q. 일본 여행용품과 엔화 환전에 필요한 것들은?**
A. 여행 파우치, 플러그 어댑터, 여행 안전 용품을 쿠팡에서 구매할 수 있습니다.

[일본 여행용품 쿠팡에서 보기](https://www.coupang.com/np/search?q=%EC%9D%BC%EB%B3%B8%EC%97%AC%ED%96%89%EC%9A%A9%ED%92%88&sourceType=affiliate&trackingCode=AF8691300)

*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*`,
};

// 카테고리 감지 (frontmatter categories 필드 기반)
function detectCategory(content) {
  const m = content.match(/categories:\s*\["([^"]+)"/);
  if (!m) return null;
  const catMap = {
    '사회': 'society', '경제': 'economy', '건강': 'health',
    '인문': 'humanities', '스포츠': 'sports', 'IT기기': 'it-devices',
    '세계여행': 'world-travel', '최신기술': 'latest-tech', '연예이슈': 'entertainment',
    '트렌드상품': 'trending-picks', '부동산': 'kr-realestate',
    'us-trends': 'us-trends', 'japan-trends': 'japan-trends',
  };
  return catMap[m[1]] || null;
}

// 폴더 카테고리 추측 (파일 경로 기반 fallback)
function guessCategory(dirPath) {
  for (const key of Object.keys(FAQ)) {
    if (dirPath.includes(key)) return key;
  }
  return null;
}

// FAQ 텍스트 블록에서 clean Q/A 배열 추출
function parseFaqMeta(faqText) {
  const qas = [];
  const pattern = /\*\*Q\.\s*([^\*\n]+)\*\*\s*\nA\.\s*([^\n]+)/g;
  let m;
  while ((m = pattern.exec(faqText)) !== null) {
    qas.push({ q: m[1].trim(), a: m[2].trim() });
  }
  return qas;
}

let updated = 0, skipped = 0, noFaq = 0, noCoupang = 0;

function processDir(catDir, catKey) {
  const entries = readdirSync(catDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const indexPath = join(catDir, entry.name, 'index.md');
    if (!existsSync(indexPath)) continue;

    let content = readFileSync(indexPath, 'utf8');
    const hasFaq = /FAQ|자주 묻는|자주묻는/i.test(content);
    const hasCoupang = /coupang/i.test(content);
    const hasFaqMeta = /^faq:/m.test(content);

    // faq: front matter 없으면 추가 (본문 FAQ 유무와 무관하게)
    if (!hasFaqMeta && FAQ[catKey]) {
      const faqMetas = parseFaqMeta(FAQ[catKey]);
      if (faqMetas.length > 0) {
        const faqYaml = `faq:\n${faqMetas.map(f =>
          `  - q: "${f.q.replace(/"/g, '\\"')}"\n    a: "${f.a.replace(/"/g, '\\"')}"`
        ).join('\n')}`;
        content = content.replace(/^(---\n[\s\S]*?)\n---/, (_, fm) => `${fm}\n${faqYaml}\n---`);
        updated++;
        if (updated % 100 === 0) console.log(`  [faq meta] ${updated}개 처리됨...`);
        writeFileSync(indexPath, content, 'utf8');
      }
    }

    if (hasFaq && hasCoupang) { skipped++; continue; }

    let changed = false;
    // 해시태그 줄 찾기 (보통 맨 끝에 #태그 형태)
    const hashtagLine = content.match(/\n(#[^\n]+)(\n|$)/);
    const insertBefore = hashtagLine ? hashtagLine[0] : '\n';

    const faqBlock = FAQ[catKey] || '';

    if (!hasFaq && !hasCoupang && faqBlock) {
      // FAQ에 쿠팡 포함돼 있으니 한 번에 추가
      if (hashtagLine) {
        content = content.replace(hashtagLine[0], '\n' + faqBlock.trim() + '\n' + hashtagLine[0]);
      } else {
        content = content.trimEnd() + '\n' + faqBlock.trim() + '\n';
      }
      noFaq++; noCoupang++; changed = true;
    } else if (!hasFaq && faqBlock) {
      if (hashtagLine) {
        content = content.replace(hashtagLine[0], '\n' + faqBlock.trim() + '\n' + hashtagLine[0]);
      } else {
        content = content.trimEnd() + '\n' + faqBlock.trim() + '\n';
      }
      noFaq++; changed = true;
    } else if (!hasCoupang && faqBlock) {
      // FAQ는 있지만 쿠팡이 없는 경우: 쿠팡 링크만 추가
      const coupangLine = faqBlock.match(/\[.+쿠팡.+\]\(https:\/\/www\.coupang\.com[^\)]+\)/);
      if (coupangLine) {
        const addLine = '\n' + coupangLine[0] + '\n\n*이 링크는 쿠팡 파트너스 활동의 일환으로, 구매 시 일정 수수료를 받을 수 있습니다.*\n';
        if (hashtagLine) {
          content = content.replace(hashtagLine[0], addLine + hashtagLine[0]);
        } else {
          content = content.trimEnd() + addLine;
        }
        noCoupang++; changed = true;
      }
    }

    if (changed) {
      writeFileSync(indexPath, content, 'utf8');
      updated++;
      if (updated % 50 === 0) console.log(`  [진행] ${updated}개 처리됨...`);
    }
  }
}

console.log('=== bimil.site FAQ + 쿠팡 링크 일괄 추가 ===\n');

const catDirs = readdirSync(CONTENT_DIR, { withFileTypes: true })
  .filter(e => e.isDirectory())
  .map(e => e.name);

for (const catName of catDirs) {
  const catPath = join(CONTENT_DIR, catName);
  const catKey = guessCategory(catName) || catName;
  if (!FAQ[catKey]) {
    console.log(`[SKIP-CAT] ${catName}: FAQ 템플릿 없음`);
    continue;
  }
  console.log(`[CAT] ${catName} → ${catKey}`);
  processDir(catPath, catKey);
}

console.log(`\n=== 완료 ===`);
console.log(`  업데이트: ${updated}개`);
console.log(`  스킵(이미 완료): ${skipped}개`);
console.log(`  FAQ 추가: ${noFaq}개`);
console.log(`  쿠팡 추가: ${noCoupang}개`);
