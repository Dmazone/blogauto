#!/usr/bin/env python3
"""그냥멍 002~020 Zzeii Plant 채널 전체 업로드 (yt_token_zzeii.json)"""
import sys, os
sys.stdout.reconfigure(encoding='utf-8')
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

TOKEN_FILE = r'C:\Users\Paydma\.config\gws\yt_token_zzeii.json'
VIDEO_DIR  = r'C:\Users\Paydma\AppData\Local\Temp\granja_videos'
SCOPES = [
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/youtube.force-ssl',
]

creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
if creds.expired and creds.refresh_token:
    creds.refresh(Request())
    with open(TOKEN_FILE, 'w') as f: f.write(creds.to_json())
yt = build('youtube', 'v3', credentials=creds)

VIDEOS = [
    {'file': 'granja_002.mp4', 'title': '아이스 아메리카노 #그냥멍 #공감 #shorts', 'publishAt': '2026-11-30T23:00:00+09:00'},
    {'file': 'granja_003.mp4', 'title': '카톡 읽씹 #그냥멍 #공감 #shorts',         'publishAt': '2026-12-01T07:00:00+09:00'},
    {'file': 'granja_004.mp4', 'title': '자기 전 유튜브 #그냥멍 #공감 #shorts',    'publishAt': '2026-12-01T15:00:00+09:00'},
    {'file': 'granja_005.mp4', 'title': '내일부터 운동 #그냥멍 #공감 #shorts',     'publishAt': '2026-12-01T23:00:00+09:00'},
    {'file': 'granja_006.mp4', 'title': '배달 앱 고민 #그냥멍 #공감 #shorts',      'publishAt': '2026-12-02T07:00:00+09:00'},
    {'file': 'granja_007.mp4', 'title': '쇼핑몰 장바구니 #그냥멍 #공감 #shorts',   'publishAt': '2026-12-02T15:00:00+09:00'},
    {'file': 'granja_008.mp4', 'title': '퇴근 카운트다운 #그냥멍 #공감 #shorts',   'publishAt': '2026-12-02T23:00:00+09:00'},
    {'file': 'granja_009.mp4', 'title': '점심 메뉴 고민 #그냥멍 #공감 #shorts',    'publishAt': '2026-12-03T07:00:00+09:00'},
    {'file': 'granja_010.mp4', 'title': '냉장고 습관 #그냥멍 #공감 #shorts',       'publishAt': '2026-12-03T15:00:00+09:00'},
    {'file': 'granja_011.mp4', 'title': '주말 계획 #그냥멍 #공감 #shorts',         'publishAt': '2026-12-03T23:00:00+09:00'},
    {'file': 'granja_012.mp4', 'title': '카페 자리 #그냥멍 #공감 #shorts',         'publishAt': '2026-12-04T07:00:00+09:00'},
    {'file': 'granja_013.mp4', 'title': '월세 날짜 #그냥멍 #공감 #shorts',         'publishAt': '2026-12-04T15:00:00+09:00'},
    {'file': 'granja_014.mp4', 'title': '이어폰 한쪽 #그냥멍 #공감 #shorts',       'publishAt': '2026-12-04T23:00:00+09:00'},
    {'file': 'granja_015.mp4', 'title': 'SNS 비교 #그냥멍 #공감 #shorts',          'publishAt': '2026-12-05T07:00:00+09:00'},
    {'file': 'granja_016.mp4', 'title': '저녁 뭐먹지 #그냥멍 #공감 #shorts',       'publishAt': '2026-12-05T15:00:00+09:00'},
    {'file': 'granja_017.mp4', 'title': '청소 시작 #그냥멍 #공감 #shorts',         'publishAt': '2026-12-05T23:00:00+09:00'},
    {'file': 'granja_018.mp4', 'title': '오늘 하루 #그냥멍 #공감 #shorts',         'publishAt': '2026-12-06T07:00:00+09:00'},
    {'file': 'granja_019.mp4', 'title': '운동복 준비 #그냥멍 #공감 #shorts',       'publishAt': '2026-12-06T15:00:00+09:00'},
    {'file': 'granja_020.mp4', 'title': '그냥 괜찮아 #그냥멍 #공감 #shorts',       'publishAt': '2026-12-06T23:00:00+09:00'},
]

print(f"=== 그냥멍 002~020 Zzeii Plant 업로드 ({len(VIDEOS)}개) ===\n")
ok = 0; fail = 0

for i, v in enumerate(VIDEOS, 1):
    path = os.path.join(VIDEO_DIR, v['file'])
    if not os.path.exists(path):
        print(f"[{i:02d}/{len(VIDEOS)}] ❌ 파일 없음: {v['file']}")
        fail += 1
        continue

    size_kb = os.path.getsize(path) // 1024
    print(f"[{i:02d}/{len(VIDEOS)}] {v['title']} ({size_kb}KB)")
    print(f"         예약: {v['publishAt'][:16]} KST")

    try:
        media = MediaFileUpload(path, chunksize=4*1024*1024, resumable=True, mimetype='video/mp4')
        req = yt.videos().insert(
            part='snippet,status',
            body={
                'snippet': {
                    'title': v['title'],
                    'description': '',
                    'tags': ['그냥멍', '공감', 'shorts', '일상', '공감영상'],
                    'categoryId': '22',
                    'defaultLanguage': 'ko',
                },
                'status': {
                    'privacyStatus': 'private',
                    'publishAt': v['publishAt'],
                    'selfDeclaredMadeForKids': False,
                }
            },
            media_body=media
        )
        resp = None
        while resp is None:
            status, resp = req.next_chunk()
            if status:
                print(f"  {int(status.progress()*100)}%...", end='\r', flush=True)
        vid_id = resp['id']
        print(f"  ✅ {vid_id} → {v['publishAt'][:16]} KST")
        ok += 1
    except Exception as e:
        print(f"  ❌ 오류: {e}")
        fail += 1
    print()

print(f"\n완료: 성공 {ok}/{len(VIDEOS)}, 실패 {fail}/{len(VIDEOS)}")
