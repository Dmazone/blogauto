#!/usr/bin/env python3
"""Zzeii Plant(그냥멍) 채널 YouTube API 토큰 발급
브라우저에서 Zzeii Plant 채널 선택 후 허용 클릭하면 완료.
"""
from google_auth_oauthlib.flow import InstalledAppFlow
import json

CLIENT_SECRET = r"C:\Users\Paydma\.config\gws\client_secret_showa.json"
TOKEN_OUT     = r"C:\Users\Paydma\.config\gws\yt_token_zzeii.json"
SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.force-ssl",
]

print("=== Zzeii Plant(그냥멍) 채널 토큰 발급 ===")
print("브라우저가 열리면:")
print("  1. ekaledma@gmail.com 확인")
print("  2. 채널 선택 화면에서 'Zzeii Plant' 또는 '그냥멍' 선택")
print("  3. '허용' 클릭")
print()

flow = InstalledAppFlow.from_client_secrets_file(CLIENT_SECRET, SCOPES)
creds = flow.run_local_server(port=8080, open_browser=True)

with open(TOKEN_OUT, 'w') as f:
    f.write(creds.to_json())

print(f"\n토큰 저장 완료: {TOKEN_OUT}")

# 채널 확인
from googleapiclient.discovery import build
yt = build("youtube", "v3", credentials=creds)
ch = yt.channels().list(part="snippet,statistics", mine=True).execute()
for c in ch.get("items", []):
    print(f"채널: {c['snippet']['title']} | {c['id']} | 영상수: {c['statistics'].get('videoCount')}")
