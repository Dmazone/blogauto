#!/usr/bin/env python3
"""granja_schedule.py — granja_upload_results.json 읽어 publishAt 예약 설정
Usage: python granja_schedule.py
"""
import json, sys, datetime
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

RESULTS_FILE = r"C:\Users\Paydma\AppData\Local\Temp\granja_upload_results.json"
TOKEN_FILE   = r"C:\Users\Paydma\.config\gws\yt_token_ekaledma.json"
SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.force-ssl",
]

def get_credentials():
    creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
    if not creds.valid:
        if creds.expired and creds.refresh_token:
            creds.refresh(Request())
            with open(TOKEN_FILE, 'w') as f:
                f.write(creds.to_json())
            print("  토큰 갱신 완료")
    return creds

def make_publish_at(date_str, hour):
    # date_str: "2026-12-01", hour: 7 (KST)
    # returns "2026-12-01T07:00:00+09:00"
    return f"{date_str}T{hour:02d}:00:00+09:00"

def main():
    if not Path(RESULTS_FILE).exists():
        print(f"[ERROR] 결과 파일 없음: {RESULTS_FILE}")
        print("  → granja_yt_upload.mjs 먼저 실행하세요")
        sys.exit(1)

    with open(RESULTS_FILE, encoding='utf-8') as f:
        data = json.load(f)

    results = data.get('results', [])
    if not results:
        print("[ERROR] 업로드 결과 없음 (results 배열 비어있음)")
        sys.exit(1)

    print(f"=== 그냥멍 예약 설정 ({len(results)}개) ===")
    creds = get_credentials()
    youtube = build("youtube", "v3", credentials=creds)
    print("인증 완료\n")

    ok = 0
    failed = []
    for r in results:
        video_id = r['videoId']
        date     = r['date']
        hour     = r['hour']
        title    = r.get('title', '')
        publish_at = make_publish_at(date, hour)
        print(f"  {date} {hour:02d}:00 KST | {video_id} | {title[:30]}")
        try:
            youtube.videos().update(
                part="status",
                body={
                    "id": video_id,
                    "status": {
                        "privacyStatus": "private",
                        "publishAt": publish_at,
                        "selfDeclaredMadeForKids": False,
                    }
                }
            ).execute()
            print(f"    ✅ 예약 완료")
            ok += 1
        except Exception as e:
            print(f"    ❌ 오류: {e}")
            failed.append(video_id)

    print(f"\n완료: {ok}개 성공, {len(failed)}개 실패")
    if failed:
        print(f"실패 ID: {', '.join(failed)}")

if __name__ == "__main__":
    main()
