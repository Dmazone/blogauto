#!/usr/bin/env python3
"""그냥멍 비공개 영상 삭제 + 예약 수정"""
import sys
sys.stdout.reconfigure(encoding='utf-8')
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from googleapiclient.discovery import build

TOKEN_FILE = r'C:\Users\Paydma\.config\gws\yt_token_zzeii.json'
SCOPES = ['https://www.googleapis.com/auth/youtube.upload','https://www.googleapis.com/auth/youtube.force-ssl']
creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
if creds.expired and creds.refresh_token:
    creds.refresh(Request())
yt = build('youtube','v3',credentials=creds)

# 삭제할 영상
DELETE = [
    'S158CTRz3ao',  # 짤플랜트 - 잘못 올라간 영상
    'frnQ3j9IPaY',  # 카톡 읽씹 중복
]

# 예약 설정할 영상 (publishAt = KST 기준, +09:00)
SCHEDULE = [
    {'id': '1-gq_6JkILY', 'publishAt': '2026-11-30T23:00:00+09:00'},  # 아이스 아메리카노
    {'id': 'FO_l4wDeNdQ', 'publishAt': '2026-12-01T07:00:00+09:00'},  # 카톡 읽씹
    {'id': 'ClDt6Av45b4', 'publishAt': '2026-12-01T15:00:00+09:00'},  # 자기 전 유튜브
    {'id': 'vpQAaeP9sGs', 'publishAt': '2026-12-01T23:00:00+09:00'},  # 내일부터 운동
    {'id': 'AfGDSOtJkfc', 'publishAt': '2026-12-02T07:00:00+09:00'},  # 배달 앱 고민
    {'id': 'u4PxPemxpBs', 'publishAt': '2026-12-02T15:00:00+09:00'},  # 쇼핑몰 장바구니
    {'id': 'iTXsdYbmH6c', 'publishAt': '2026-12-02T23:00:00+09:00'},  # 퇴근 카운트다운
]

print("=== 삭제 ===")
for vid in DELETE:
    try:
        yt.videos().delete(id=vid).execute()
        print(f"  ✅ 삭제: {vid}")
    except Exception as e:
        print(f"  ❌ 삭제 실패 {vid}: {e}")

print("\n=== 예약 설정 ===")
for s in SCHEDULE:
    try:
        yt.videos().update(
            part='status',
            body={
                'id': s['id'],
                'status': {
                    'privacyStatus': 'private',
                    'publishAt': s['publishAt'],
                    'selfDeclaredMadeForKids': False,
                }
            }
        ).execute()
        print(f"  ✅ {s['publishAt'][:16]} KST | {s['id']}")
    except Exception as e:
        print(f"  ❌ {s['id']}: {e}")

print("\n완료")
