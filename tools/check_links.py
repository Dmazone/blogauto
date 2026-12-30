#!/usr/bin/env python3
"""bimil.site 바깥 링크 검사.

사이트에 실린 링크를 하루 한 번 열어 보고 결과만 적는다.
링크를 지우거나 고치지 않는다. 자료 파일도 건드리지 않는다.

  python3 tools/check_links.py --out 결과폴더 [--prev 지난결과.json]

나누는 기준
  ok       정상
  dead     끊김      : 404, 410, 없는 도메인. 한 번 더 확인하고도 같을 때만.
                       첫 화면이 닫힌 곳은 점검일 수 있어 7일 이어질 때만
  moved    주소 바뀜 : 영구 이동(301, 308)으로 다른 주소에 닿음
  blocked  확인 막힘 : 자동 접속 거부, 응답 없음, 일시 오류. 죽은 링크로 보지 않는다
"""
import argparse, concurrent.futures as cf, datetime as dt, glob, json, os, re, socket, ssl, time
import http.client
from urllib.parse import urljoin, urlsplit, quote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KST = dt.timezone(dt.timedelta(hours=9))
AGENT = "bimil-linkcheck/1.0 (+https://bimil.site/)"
# 자동 접속을 받지 않는 곳. 요청을 보내지 않고 '확인 막힘'으로 적는다.
SKIP = ("naver.com", "reuters.com")
LABEL = {"dead": "끊김", "moved": "주소 바뀜", "blocked": "확인 막힘", "ok": "정상"}


def collect():
    """자료 파일과 화면 틀에 적힌 바깥 주소를 모은다."""
    found = {}
    with open(os.path.join(ROOT, "data/bimil.json"), encoding="utf-8") as f:
        for l in json.load(f)["links"]:
            found[l["url"]] = l["name"]
    files = glob.glob(ROOT + "/data/bimil_*.json") + glob.glob(ROOT + "/content/**/*.md", recursive=True) + glob.glob(ROOT + "/layouts/**/*.html", recursive=True)
    for p in files:
        with open(p, encoding="utf-8") as f:
            text = f.read()
        for u in re.findall(r"""(?:href=\\?["']|\]\()(https?://[^"'\\\s)<>{}]+)""", text):
            u = u.replace("&amp;", "&")
            host = urlsplit(u).hostname or ""
            if host != "bimil.site" and not host.endswith(".bimil.site"):
                found.setdefault(u, os.path.relpath(p, ROOT))
    return found


def skipped(host):
    return any(host == s or host.endswith("." + s) for s in SKIP)


def one(url, timeout):
    """한 번 요청한다. (상태, 이동할 주소, 제목)"""
    p = urlsplit(url)
    path = quote(p.path or "/", safe="/%:@!$&'()*+,;=~-._") + ("?" + quote(p.query, safe="=&%/?:@!$'()*+,;~-._") if p.query else "")
    host = p.hostname.encode("idna").decode()
    if p.scheme == "https":
        c = http.client.HTTPSConnection(host, p.port or 443, timeout=timeout, context=ssl.create_default_context())
    else:
        c = http.client.HTTPConnection(host, p.port or 80, timeout=timeout)
    try:
        c.request("GET", path, headers={"User-Agent": AGENT, "Accept": "text/html,*/*;q=0.5", "Accept-Language": "ko,en;q=0.5"})
        r = c.getresponse()
        loc = r.getheader("Location")
        body = b"" if loc else r.read(60000)
        enc = "euc-kr" if re.search(rb"charset=[\"']?(euc-kr|ks_c)", body[:3000], re.I) else "utf-8"
        m = re.search(r"<title[^>]*>(.*?)</title>", body.decode(enc, "replace"), re.S | re.I)
        return r.status, loc, re.sub(r"\s+", " ", m.group(1)).strip()[:80] if m else ""
    finally:
        c.close()


def same(a, b):
    """www, 끝 빗금, http/https 차이는 같은 주소로 본다."""
    f = lambda u: ((urlsplit(u).hostname or "").removeprefix("www."), urlsplit(u).path.rstrip("/"))
    return f(a) == f(b)


def visit(url, timeout=20):
    """이동을 따라가며 한 주소를 판정한다."""
    if skipped(urlsplit(url).hostname or ""):
        return {"kind": "blocked", "why": "자동 접속을 받지 않는 곳이라 요청하지 않음"}
    cur, fixed, perm = url, url, True
    try:
        for _ in range(8):
            code, loc, title = one(cur, timeout)
            if code in (301, 302, 303, 307, 308) and loc:
                nxt = urljoin(cur, loc)
                if skipped(urlsplit(nxt).hostname or ""):
                    return {"kind": "blocked", "code": code, "why": "자동 접속을 받지 않는 곳으로 이동함", "to": nxt}
                perm = perm and code in (301, 308)  # 처음부터 이어진 영구 이동까지만 새 주소로 친다
                if perm:
                    fixed = nxt
                cur = nxt
                continue
            break
        else:
            return {"kind": "blocked", "why": "이동이 끝없이 이어짐"}
    except socket.gaierror as e:
        gone = e.errno == socket.EAI_NONAME
        return {"kind": "dead" if gone else "blocked", "why": "없는 도메인" if gone else "도메인 조회 일시 실패"}
    except (TimeoutError, socket.timeout):
        return {"kind": "blocked", "why": "응답 없음(시간 초과)"}
    except ssl.SSLError as e:
        return {"kind": "blocked", "why": "보안 연결 실패: " + str(getattr(e, "reason", "") or "")[:40]}
    except (OSError, http.client.HTTPException, ValueError, UnicodeError) as e:
        return {"kind": "blocked", "why": "연결이 끊김: " + type(e).__name__}
    res = {"code": code, "title": title}
    if code in (404, 410) and urlsplit(url).path in ("", "/"):
        # 첫 화면이 없다고 나오는 것은 점검 안내인 때가 많다. 이어지는 날수를 보고 판단한다
        return {**res, "kind": "blocked", "shut": True, "why": f"첫 화면이 닫혀 있음({code}). 점검일 수 있음" + (f": {title}" if title else "")}
    if code in (404, 410):
        return {**res, "kind": "dead", "why": f"페이지 없음({code})", "to": "" if same(cur, url) else cur}
    if code >= 500:
        return {**res, "kind": "blocked", "why": f"상대 서버 오류({code})"}
    if code >= 400:
        return {**res, "kind": "blocked", "why": f"자동 접속 거부({code})"}
    if re.search(r"페이지를 찾을 수 없|존재하지 않는 페이지|page not found|404 not found", title, re.I):
        return {**res, "kind": "dead", "why": "열리지만 '없는 페이지' 안내가 나옴"}
    # 첫 화면이 안쪽 주소로 넘기는 것은 흔한 일이라, 도메인이 바뀔 때만 '주소 바뀜'으로 본다
    host = lambda u: (urlsplit(u).hostname or "").removeprefix("www.")
    root = urlsplit(url).path in ("", "/")
    if not same(fixed, url) and (host(fixed) != host(url) or not root):
        return {**res, "kind": "moved", "why": "새 주소로 영구 이동", "to": fixed}
    return {**res, "kind": "ok", "why": ""}


def check(url):
    r = visit(url)
    if r["kind"] == "ok" or "요청하지 않음" in r["why"]:
        return r
    time.sleep(8)  # 잠깐의 장애를 끊김으로 적지 않게 다시 본다
    again = visit(url, 30)
    if again["kind"] == "ok" or r["kind"] == again["kind"]:
        return again
    return again if r["kind"] == "blocked" and again["kind"] != "dead" else {**again, "kind": "blocked", "why": "두 번 확인한 결과가 다름: " + again["why"]}


def cell(s):
    return re.sub(r"\s+", " ", str(s or "")).replace("|", "/")


def report(rows, now):
    n = {k: sum(r["kind"] == k for r in rows) for k in LABEL}
    o = [f"# bimil.site 링크 검사", "", f"검사한 때: {now:%Y년 %m월 %d일 %H:%M} (한국시간)", "",
         "| 구분 | 개수 | 할 일 |", "|---|---:|---|",
         f"| 끊김 | {n['dead']} | 눌러서 확인한 뒤 고칠지 정하기 |",
         f"| 주소 바뀜 | {n['moved']} | 새 주소가 공식인지 보고 바꿀지 정하기 |",
         f"| 확인 막힘 | {n['blocked']} | 죽은 링크 아님. 가끔 사람이 눌러 보기 |",
         f"| 정상 | {n['ok']} | 없음 |", f"| 모두 | {len(rows)} | |", "",
         "이 검사는 결과만 적음. 링크를 지우거나 바꾸지 않음.", ""]
    for k, head in (("dead", "끊김"), ("moved", "주소 바뀜"), ("blocked", "확인 막힘")):
        part = sorted((r for r in rows if r["kind"] == k), key=lambda r: (-r["days"], r["name"]))
        o += [f"## {head} {len(part)}개", ""]
        if not part:
            o += ["없음", ""]
            continue
        o += ["| 이름 | 지금 주소 | " + ("새 주소 | " if k == "moved" else "") + "까닭 | 며칠째 |", "|---|---|" + ("---|" if k == "moved" else "") + "---|---:|"]
        for r in part:
            o.append(f"| {cell(r['name'])} | {r['url']} | " + (f"{cell(r.get('to'))} | " if k == "moved" else "") + f"{cell(r['why'])} | {r['days']} |")
        o.append("")
    return "\n".join(o)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--out", required=True)
    a.add_argument("--prev")
    a = a.parse_args()
    now = dt.datetime.now(KST)
    today = now.strftime("%Y-%m-%d")
    prev = {}
    if a.prev and os.path.exists(a.prev):
        with open(a.prev, encoding="utf-8") as f:
            prev = {r["url"]: r for r in json.load(f)["links"]}
    links = collect()
    with cf.ThreadPoolExecutor(8) as ex:
        got = dict(zip(links, ex.map(check, links)))
    rows = []
    for u, name in links.items():
        r, old = got[u], prev.get(u, {})
        since = old.get("since", today) if old.get("kind") == r["kind"] else today
        if r.pop("shut", None):
            first = old.get("shut_since", today)
            r["shut_since"] = first
            if (dt.date.fromisoformat(today) - dt.date.fromisoformat(first)).days >= 7:
                r.update(kind="dead", why=r["why"] + ". 7일 넘게 이어짐")
                since = first
        rows.append({"name": name, "url": u, **r, "since": since, "days": (dt.date.fromisoformat(today) - dt.date.fromisoformat(since)).days + 1})
    os.makedirs(a.out, exist_ok=True)
    text = report(rows, now)
    with open(os.path.join(a.out, "README.md"), "w", encoding="utf-8") as f:
        f.write(text)
    with open(os.path.join(a.out, "links.json"), "w", encoding="utf-8") as f:
        json.dump({"checked": now.isoformat(timespec="minutes"), "links": rows}, f, ensure_ascii=False, indent=1)
    n = {k: sum(r["kind"] == k for r in rows) for k in LABEL}
    hist = os.path.join(a.out, "history.csv")
    lines = open(hist, encoding="utf-8").read().splitlines()[1:] if os.path.exists(hist) else []
    lines = [l for l in lines if not l.startswith(today)] + [f"{today},{n['dead']},{n['moved']},{n['blocked']},{n['ok']},{len(rows)}"]
    with open(hist, "w", encoding="utf-8") as f:
        f.write("날짜,끊김,주소 바뀜,확인 막힘,정상,모두\n" + "\n".join(lines) + "\n")
    print(text)


if __name__ == "__main__":
    main()
