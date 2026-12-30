# 비밀링크 (bimil.site)

아는 사람만 아는 유용한 사이트, 분야별로 한 번에.

Hugo 정적 사이트입니다. 카테고리와 링크 데이터는 `data/categories.json`, `data/links.json`에서 관리합니다.
Cloudflare Pages가 GitHub main 푸시를 자동 배포합니다.

## 광고와 추천 자리 (꺼져 있음)

`data/slots.json`의 `on`이 `false`이면 화면에 아무것도 나오지 않습니다. 빈 칸이나 안내 문구도 남기지 않습니다.

| 자리 | 위치 |
|---|---|
| home-mid | 첫 화면 읽을거리와 내 링크 사이 |
| field-top | 분야 페이지의 읽을 글과 링크 목록 사이 |
| field-partner | 분야마다 1개. 링크 목록 바로 아래. `partners`에 분야 id로 적음 |
| guide-end | 가이드 글 끝 |

켤 때 적는 값: `{"title": "이름", "text": "한 줄 설명", "url": "https://..."}`. 화면에는 늘 '광고'라고 표시되고 링크에는 `sponsored nofollow`가 붙습니다.
