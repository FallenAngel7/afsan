"""Verify Phase 7 against a new local SQL Server fixture. Run after a Debug build."""
import http.cookiejar
import io
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import xml.etree.ElementTree as xml
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PASSWORD = "phase7-test-password"


def exercise(base):
    cookies = http.cookiejar.CookieJar()
    browser = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cookies))

    def call(code, method, path, body=None, token=None, client=None, binary=False):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
        request = urllib.request.Request(base + "/api" + path, data=data, headers=headers, method=method)
        try:
            opener = client.open if client else urllib.request.urlopen
            with opener(request, timeout=30) as res:
                status, raw, response_headers = res.status, res.read(), res.headers
        except urllib.error.HTTPError as res:
            status, raw, response_headers = res.code, res.read(), res.headers
        assert status == code, (method, path, code, status, raw[:600])
        if path.startswith("/public/"):
            assert response_headers["Cache-Control"] == "no-store"
        return (raw, response_headers) if binary else json.loads(raw) if raw else None

    def register(email):
        return call(200, "POST", "/auth/register", {
            "email": email, "password": PASSWORD, "displayName": "Phase 7 fixture",
        })["accessToken"]

    def doc(*nodes):
        return {"type": "doc", "content": [{"type": "paragraph", "content": [
            {"type": "text", "text": item} if isinstance(item, str) else item for item in nodes
        ]}]}

    def contains_none(value, *markers):
        encoded = json.dumps(value, ensure_ascii=False)
        for marker in markers:
            assert marker not in encoded, marker

    owner_email = uuid.uuid4().hex + "@example.invalid"
    owner, outsider = register(owner_email), register(uuid.uuid4().hex + "@example.invalid")
    world_id = call(201, "POST", "/worlds", {"name": "جهان سپیده"}, owner)["id"]
    world = "/worlds/" + world_id
    calendar_path = world + "/calendar"
    era_a, era_b = str(uuid.uuid4()), str(uuid.uuid4())
    calendar = {"name": "گاه‌شمار سپیده", "eras": [
        {"id": era_a, "name": "عصر آغاز", "abbreviation": "آغ", "startYearOffset": -2},
        {"id": era_b, "name": "عصر نو", "abbreviation": "نو", "startYearOffset": 0}],
        "months": [{"name": "سپید", "days": 30}, {"name": "زرین", "days": 20}], "daysPerWeek": 7}
    call(204, "GET", calendar_path, token=owner)
    call(404, "PUT", calendar_path, calendar, outsider)
    call(200, "PUT", calendar_path, calendar, owner)
    event_path = world + "/events"
    early = call(201, "POST", event_path, {"title": "رسیدن سپیده", "calendarEraId": era_a, "calendarYear": 2,
        "calendarMonth": 2, "calendarDay": 20, "sortOrder": 987654}, owner)["id"]
    late = call(201, "POST", event_path, {"title": "FUTURE_EVENT", "calendarEraId": era_b,
        "calendarYear": 1, "calendarMonth": 1, "calendarDay": 1, "dateLabel": "WRONG_LABEL"}, owner)["id"]
    legacy = call(201, "POST", event_path, {"title": "گذشتهٔ دور", "dateLabel": "قدیمی", "sortOrder": -500}, owner)["id"]
    rows = call(200, "GET", event_path, token=owner)
    assert [(r["id"], r["sortOrder"]) for r in rows] == [(legacy, -500), (early, -1), (late, 0)]
    assert rows[1]["dateLabel"] == "۲۰ زرین ۲ آغ" and rows[2]["dateLabel"] == "۱ سپید ۱ نو"
    call(400, "POST", event_path, {"title": "مرز عصر", "calendarEraId": era_a,
                                  "calendarYear": 3, "calendarMonth": 1, "calendarDay": 1}, owner)
    call(409, "PUT", calendar_path, {**calendar, "months": [{"name": "سپید", "days": 10}]}, owner)
    assert call(200, "GET", calendar_path, token=owner)["months"] == calendar["months"]
    renamed = {**calendar, "months": [{"name": "سپیده", "days": 35}, calendar["months"][1]]}
    call(200, "PUT", calendar_path, renamed, owner)
    assert call(200, "GET", event_path + "/" + late, token=owner)["dateLabel"] == "۱ سپیده ۱ نو"
    assert call(200, "GET", event_path + "/" + legacy, token=owner)["dateLabel"] == "قدیمی"
    print("PASS: structured timeline ordering, era boundaries, atomic calendar edits and legacy dates.")

    place = call(201, "POST", world + "/places", {
        "name": "بندر کیان", "kind": "settlement", "notes": "PRIVATE_NOTES", "summary": "LORE_SUMMARY"}, owner)["id"]
    map_scene = {"schemaVersion": 1, "width": 600, "height": 400, "layers": [],
        "landmasses": [{"id": "PRIVATE_FEATURE", "points": [20, 20, 575, 25, 500, 350, 50, 365], "kind": "island"}],
        "stamps": [], "paths": [], "labels": [{"id": "PRIVATE_LABEL", "text": "SECRET_LABEL_TEXT", "x": 100, "y": 100}],
        "internal": "EDITOR_METADATA"}
    map_id = call(201, "POST", "/maps", {"title": "نقشهٔ سپیده", "width": 600, "height": 400, "worldId": world_id,
        "mapJson": json.dumps(map_scene)}, owner)["id"]
    call(204, "POST", world + "/places/" + place + "/links", {"mapId": map_id, "kind": "labels", "id": "PRIVATE_LABEL"}, owner)
    call(201, "POST", world + "/entities/1/" + place + "/relations", {
        "targetType": 5, "targetId": late, "relationType": "related", "label": "PRIVATE_RELATION_TO_FUTURE"}, owner)
    stories = world + "/stories"
    story = call(201, "POST", stories, {"title": "سفر سپیده"}, owner)["id"]
    other_story = call(201, "POST", stories, {"title": "OTHER_STORY"}, owner)["id"]
    path = stories + "/" + story + "/chapters"
    first = call(201, "POST", path, {"title": "فصل آغاز", "status": "final", "summary": "PRIVATE_CHAPTER_SUMMARY",
        "timelineEventId": early, "contentJson": doc("سپیده به کنار بندر رسید. ",
        {"type": "entityMention", "attrs": {"type": 1, "id": place, "label": "بندر کیان"}},
        {"type": "entityMention", "attrs": {"type": 5, "id": late, "label": "FUTURE_MENTION_TITLE", "secret": "SECRET_NODE"}})}, owner)["id"]
    second = call(201, "POST", path, {"title": "UNDATED_CHAPTER", "status": "final", "contentJson": doc("متن فصل میانی")}, owner)["id"]
    third = call(201, "POST", path, {"title": "FUTURE_CHAPTER", "status": "final", "timelineEventId": late,
                                    "contentJson": doc("FUTURE_BODY")}, owner)["id"]
    draft = call(201, "POST", path, {"title": "PRIVATE_DRAFT", "status": "draft", "contentJson": doc("PRIVATE_DRAFT_BODY")}, owner)["id"]
    call(201, "POST", stories + "/" + other_story + "/chapters", {"title": "OTHER_CHAPTER", "status": "final"}, owner)

    links = world + "/share-links"
    sections = {"maps": True, "places": True, "events": True, "stories": True}
    settings = {"title": "سفر سپیده برای خوانندگان", "allowedSections": sections, "accessMode": "password",
                "password": PASSWORD, "maxStoryId": story, "maxChapterOrder": 1}
    call(404, "POST", links, settings, outsider)
    link = call(201, "POST", links, settings, owner)
    assert "password" not in link and "passwordHash" not in link
    public = "/public/worlds/" + link["slug"]
    chapter_path = public + "/stories/" + story + "/chapters/"
    call(401, "GET", public + "/overview")
    call(401, "GET", chapter_path + first, token=owner)
    call(401, "POST", public + "/unlock", {"password": "bad-password"}, client=browser)
    _, headers = call(204, "POST", public + "/unlock", {"password": PASSWORD}, client=browser, binary=True)
    assert "httponly" in headers["Set-Cookie"].lower() and ("path=/api" + public).lower() in headers["Set-Cookie"].lower()
    overview = call(200, "GET", public + "/overview", client=browser)
    assert [x["id"] for x in overview["stories"][0]["chapters"]] == [first, second]
    assert [x["id"] for x in overview["timeline"]] == [legacy, early]
    contains_none(overview, "FUTURE_EVENT", "FUTURE_CHAPTER", "PRIVATE_DRAFT", "OTHER_STORY", "LORE_SUMMARY", "PRIVATE_NOTES")
    call(404, "GET", chapter_path + third, client=browser)
    call(404, "GET", chapter_path + draft, client=browser)
    call(404, "GET", public + "/entities/5/" + late, client=browser)
    read_chapter = call(200, "GET", chapter_path + first, client=browser)
    contains_none(read_chapter, late, "FUTURE_MENTION_TITLE", "PRIVATE_CHAPTER_SUMMARY", "SECRET_NODE")
    assert "ارجاع پوشیده" in json.dumps(read_chapter, ensure_ascii=False)
    read_place = call(200, "GET", public + "/entities/1/" + place, client=browser)
    assert read_place["mentionedIn"][0]["id"] == first
    contains_none(read_place, late, "PRIVATE_RELATION_TO_FUTURE", "PRIVATE_NOTES", "LORE_SUMMARY", "snippet")
    read_map = call(200, "GET", public + "/entities/4/" + map_id, client=browser)
    assert read_map["landmasses"][0]["points"]
    assert read_map["markers"] == [{"placeId": place, "name": "بندر کیان", "x": 100, "y": 100}]
    contains_none(read_map, "EDITOR_METADATA", "PRIVATE_FEATURE", "PRIVATE_LABEL", "SECRET_LABEL_TEXT", "mapJson")
    before = "?readerStoryId=" + story + "&readerMaxChapter=-1"
    assert call(200, "GET", public + "/overview" + before, client=browser)["timeline"] == []
    call(404, "GET", chapter_path + first + before, client=browser)
    call(404, "GET", public + "/overview?readerStoryId=" + other_story, client=browser)
    call(200, "PUT", links + "/" + link["id"], {**settings, "password": PASSWORD + "-changed"}, owner)
    call(401, "GET", public + "/overview", client=browser)
    call(204, "DELETE", links + "/" + link["id"], token=owner)
    call(404, "GET", public + "/overview", client=browser)
    public_link = call(201, "POST", links, {"title": "نمای عمومی سپیده", "accessMode": "public", "allowedSections": {
        "maps": True, "places": True, "stories": True, "events": True},
        "maxStoryId": story, "maxChapterOrder": 1}, owner)
    limited = call(201, "POST", links, {"title": "فقط نقشه", "accessMode": "public", "allowedSections": {"maps": True}}, owner)
    call(404, "GET", "/public/worlds/" + limited["slug"] + "/entities/1/" + place)
    print("PASS: password rotation, revocation, chapter and timeline cutoffs, filtered mentions, map projection and section permissions.")

    export = stories + "/" + story + "/export"
    request = {"includeSummaries": True, "includeToc": True, "chapterIds": [second, first]}
    call(404, "POST", export, {**request, "format": "markdown"}, outsider)
    md = call(200, "POST", export, {**request, "format": "markdown"}, owner, binary=True)[0].decode()
    assert md.index("## فصل آغاز") < md.index("## UNDATED\\_CHAPTER")
    assert "PRIVATE\\_CHAPTER\\_SUMMARY" in md and "FUTURE_BODY" not in md
    raw, _ = call(200, "POST", export, {**request, "format": "docx"}, owner, binary=True)
    with zipfile.ZipFile(io.BytesIO(raw)) as docx:
        root = xml.fromstring(docx.read("word/document.xml"))
        ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        assert root.find(".//w:bidi", ns) is not None and root.find(".//w:rtl", ns) is not None
        assert "فصل آغاز" in "".join(root.itertext())
    raw, _ = call(200, "POST", world + "/export-bible", {"format": "markdown_zip", "includeTypes": ["places"]}, owner, binary=True)
    with zipfile.ZipFile(io.BytesIO(raw)) as bible:
        assert len(bible.namelist()) == 2 and "بندر کیان" in bible.read("index.md").decode()
    pdf, headers = call(200, "POST", export, {**request, "format": "pdf"}, owner, binary=True)
    assert headers.get_content_type() == "application/pdf" and pdf.startswith(b"%PDF-") and b"/FontFile2" in pdf
    pdf, _ = call(200, "POST", world + "/export-bible", {"format": "pdf", "includeTypes": ["places"]}, owner, binary=True)
    assert pdf.startswith(b"%PDF-")
    print("PASS: owner-only Markdown, DOCX, ZIP and direct PDF exports with a PDF font stream.")
    author = base + world + "?tab=stories&entry=" + first + "&type=" + story
    return base + "/w/" + public_link["slug"], author, owner_email


def main():
    database = "AfsanPhase7Test_" + uuid.uuid4().hex[:12]
    server = os.environ.get("AFSAN_TEST_SQL_SERVER", ".")
    env = {**os.environ, "ConnectionStrings__Afsan": f"Server={server};Database={database};Integrated Security=true;TrustServerCertificate=true;",
           "ASPNETCORE_ENVIRONMENT": "Development", "SeedAdmin__Enabled": "false",
           "Jwt__SigningKey": uuid.uuid4().hex + uuid.uuid4().hex, "ASPNETCORE_WEBROOT": str(ROOT / "frontend/dist")}
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    subprocess.run(["dotnet", "tool", "run", "dotnet-ef", "database", "update", "--project", "src/Afsan.Infrastructure",
                    "--startup-project", "src/Afsan.API", "--no-build"], env=env, cwd=ROOT, check=True, creationflags=flags)
    with socket.socket() as port:
        port.bind(("127.0.0.1", 0))
        base = f"http://127.0.0.1:{port.getsockname()[1]}"
    with tempfile.TemporaryFile() as log:
        app = subprocess.Popen(["dotnet", str(ROOT / "src/Afsan.API/bin/Debug/net9.0/Afsan.API.dll"), "--urls", base],
                               env=env, cwd=ROOT / "src/Afsan.API", stdout=log, stderr=subprocess.STDOUT, creationflags=flags)
        try:
            for _ in range(100):
                try:
                    with urllib.request.urlopen(base + "/health/ready", timeout=1):
                        break
                except OSError:
                    if app.poll() is not None:
                        raise RuntimeError("Fixture API exited early.")
                    time.sleep(.2)
            else:
                raise RuntimeError("Fixture API never became ready.")
            reader, author, email = exercise(base)
            if os.environ.get("AFSAN_READER_FIXTURE_SECONDS"):
                print(f"Reader: {reader}\nAuthor: {author}\nFixture account: {email}", flush=True)
                time.sleep(min(300, int(os.environ["AFSAN_READER_FIXTURE_SECONDS"])))
        except Exception:
            log.seek(0)
            print(log.read().decode(errors="replace")[-10000:])
            raise
        finally:
            app.terminate()
            app.wait(timeout=10)
            print("Isolated fixture database:", database)


if __name__ == "__main__":
    main()
