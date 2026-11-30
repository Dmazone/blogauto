#!/usr/bin/env python3
"""DmA_Tube에 잘못 올라간 그냥멍/쇼와 영상 삭제"""
import sys
sys.stdout.reconfigure(encoding='utf-8')
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from googleapiclient.discovery import build

TOKEN_FILE = r'C:\Users\Paydma\.config\gws\yt_token_ekaledma.json'
SCOPES = [
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/youtube.force-ssl',
]

creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
if creds.expired and creds.refresh_token:
    creds.refresh(Request())
    with open(TOKEN_FILE, 'w') as f: f.write(creds.to_json())
yt = build('youtube', 'v3', credentials=creds)

# 채널의 uploads 플레이리스트 ID 가져오기
ch = yt.channels().list(part='contentDetails', mine=True).execute()
uploads_pl = ch['items'][0]['contentDetails']['relatedPlaylists']['uploads']
print(f"채널 업로드 플레이리스트: {uploads_pl}\n")

# 모든 업로드 영상 목록 가져오기
DELETE_KEYWORDS = [
    '그냥멍', '공감', '알람', '아이스 아메리카노', '카톡', '유튜브', '운동',
    '배달', '쇼핑', '퇴근', '점심', '냉장고', '주말', '카페', '월세',
    '이어폰', 'SNS', '저녁', '청소', '오늘', '운동복', '괜찮아',
    '昭和', 'showa', '給食', 'ゲームセンター', '銭湯',
]

to_delete = []
page_token = None
print("DmA_Tube 영상 목록 조회 중...")

while True:
    kwargs = {'part': 'snippet', 'playlistId': uploads_pl, 'maxResults': 50}
    if page_token:
        kwargs['pageToken'] = page_token
    res = yt.playlistItems().list(**kwargs).execute()

    for item in res.get('items', []):
        title = item['snippet']['title']
        vid_id = item['snippet']['resourceId']['videoId']
        pub_at = item['snippet'].get('publishedAt', '')[:10]
        matched = any(kw in title for kw in DELETE_KEYWORDS)
        if matched:
            to_delete.append({'id': vid_id, 'title': title, 'date': pub_at})
            print(f"  [삭제 대상] {pub_at} | {vid_id} | {title[:50]}")

    page_token = res.get('nextPageToken')
    if not page_token:
        break

print(f"\n삭제 대상: {len(to_delete)}개\n")

if not to_delete:
    print("삭제할 영상 없음.")
else:
    print("=== 삭제 시작 ===")
    ok = 0; fail = 0
    for v in to_delete:
        try:
            yt.videos().delete(id=v['id']).execute()
            print(f"  ✅ 삭제: {v['id']} | {v['title'][:40]}")
            ok += 1
        except Exception as e:
            print(f"  ❌ 실패: {v['id']} | {e}")
            fail += 1

    print(f"\n완료: {ok}개 삭제, {fail}개 실패")
