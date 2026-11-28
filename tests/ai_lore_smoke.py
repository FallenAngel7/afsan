"""Run Phase 6 against a fresh, isolated SQL Server database and a local fake provider."""
import contextlib
import http.server
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor


ROOT = Path(__file__).resolve().parents[1]
ISSUE = {
    "severity": "high",
    "category": "location",
    "quote": "کیان در جنوب بود",
    "explanation": "کیان در دفتر جهان بندر شمالی است.",
    "suggestedFix": "جهت را اصلاح کنید.",
}


class Provider(http.server.BaseHTTPRequestHandler):
    place_id = None
    event_id = None
    custom_type_id = None
    invalid = False
    slow = False
    entered = threading.Event()
    release = threading.Event()
    extract_requests = []

    def do_POST(self):
        assert self.path == "/v1/chat/completions"
        assert self.headers.get("Authorization") is None
        request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert request["model"] == "fixture-model" and request["temperature"] == 0.2
        messages = request["messages"]
        instructions, text = messages[0]["content"], messages[-1]["content"]
        if "تناقض مستند" in instructions:
            assert "بندر شمالی" in instructions and self.event_id in instructions
            assert "@کیان" in text
            if self.slow:
                self.entered.set()
                assert self.release.wait(15)
            reply = {} if self.invalid else {"issues": [ISSUE]}
        elif "روابط مشخص" in instructions:
            self.extract_requests.append(text)
            reply = {
                "entities": [
                    {"type": 1, "name": "كيان", "subtitle": "settlement", "summary": "ویرایش پیش‌نویس"},
                    {"type": 2, "name": "هستی", "summary": "نگهبان"},
                    {"type": 1, "name": "بارانداز آبی", "subtitle": "landmark"},
                    {"type": 3, "name": "گروه دیده‌بانان", "summary": "نگهبانان بندر"},
                    {"type": 5, "name": "بازگشت سپیده", "subtitle": "بهار", "attributes": [{"key": "category", "value": "personal"}]},
                    {"type": 8, "name": "مهر بندر", "customEntityTypeId": self.custom_type_id,
                     "attributes": [{"key": "جنس", "value": "برنز"}]},
                ],
                "relations": [
                    {"sourceName": "هستی", "targetName": "کیان", "relationType": "related", "label": "نگهبان بندر", "isBidirectional": False}
                ],
            }
        else:
            assert "بندر شمالی" in instructions and self.place_id in instructions
            reply = {"content": "کیان بندر شمالی است.", "citedEntities": [
                {"type": 1, "id": self.place_id}, {"type": 1, "id": str(uuid.uuid4())}
            ]}
        body = json.dumps({"choices": [{"message": {"content": json.dumps(reply)}, "finish_reason": "stop"}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


def exercise(base):
    def call(expected, method, route, body=None, token=None):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode()
        req = urllib.request.Request(base + "/api" + route, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=35) as response:
                code, raw = response.status, response.read()
        except urllib.error.HTTPError as error:
            code, raw = error.code, error.read()
        assert code == expected, (method, route, code, expected, raw[:500])
        return json.loads(raw) if raw else None

    def register():
        return call(200, "POST", "/auth/register", {
            "email": f"{uuid.uuid4()}@example.invalid", "displayName": "Phase 6 fixture", "password": "test-only-" + uuid.uuid4().hex
        })["accessToken"]

    owner, outsider = register(), register()
    world = "/worlds/" + call(201, "POST", "/worlds", {"name": "جهان آزمایش"}, owner)["id"]
    other = "/worlds/" + call(201, "POST", "/worlds", {"name": "جهان دیگر"}, owner)["id"]
    place = call(201, "POST", world + "/places", {"name": "کیان", "kind": "settlement", "summary": "بندر شمالی"}, owner)
    place_path = world + "/places/" + place["id"]
    Provider.place_id = place["id"]
    Provider.event_id = call(201, "POST", world + "/events", {
        "title": "سیل کیان", "sortOrder": 1, "placeId": place["id"]
    }, owner)["id"]
    Provider.custom_type_id = call(201, "POST", world + "/custom-types", {
        "name": "یادگارها", "singularName": "یادگار"
    }, owner)["id"]
    story = world + "/stories/" + call(201, "POST", world + "/stories", {"title": "داستان آزمایش"}, owner)["id"]
    chapter_body = {"title": "آغاز", "placeId": place["id"], "timelineEventId": Provider.event_id,
                    "contentJson": {"type": "doc", "content": [{"type": "paragraph", "content": [
                        {"type": "text", "text": ISSUE["quote"] + " و به "},
                        {"type": "entityMention", "attrs": {"type": 1, "id": place["id"], "label": "کیان"}}
                    ]}]}}
    chapter = call(201, "POST", story + "/chapters", chapter_body, owner)
    chapter_api = world + "/chapters/" + chapter["id"]
    threads = world + "/ai/threads"
    thread = call(201, "POST", threads, {}, owner)
    thread_path = threads + "/" + thread["id"]
    messages = thread_path + "/messages"
    call(404, "GET", threads, token=outsider)
    call(404, "POST", threads, {}, outsider)
    call(404, "GET", other + "/ai/threads/" + thread["id"] + "/messages", token=owner)
    call(404, "POST", messages, {"content": "کیان"}, outsider)
    reply = call(200, "POST", messages, {"content": "كيان کجاست؟"}, owner)
    assert reply["assistantMessage"]["citedEntities"] == [{"type": 1, "id": place["id"], "name": "کیان", "parentId": None}]
    assert [item["role"] for item in call(200, "GET", messages, token=owner)] == ["user", "assistant"]
    assert call(200, "GET", threads, token=owner)[0]["title"] == "كيان کجاست؟"
    call(404, "DELETE", thread_path, token=outsider)
    call(204, "DELETE", thread_path, token=owner)
    call(404, "GET", messages, token=owner)
    assert call(200, "GET", threads, token=owner) == []
    print("PASS: grounded chat, validated citations, durable history, ownership and soft deletion.")

    check = chapter_api + "/continuity-check"
    issues = chapter_api + "/continuity-issues"
    version = {"version": chapter["version"]}
    call(404, "POST", check, version, outsider)
    call(404, "GET", issues, token=outsider)
    call(409, "POST", check, {"version": "outdated"}, owner)
    found = call(200, "POST", check, version, owner)
    assert len(found) == 1 and found[0]["quote"] == ISSUE["quote"]
    issue_path = issues + "/" + found[0]["id"]
    call(404, "PATCH", issue_path, {"status": "resolved"}, outsider)
    call(404, "PATCH", issues + "/" + str(uuid.uuid4()), {"status": "resolved"}, owner)
    Provider.invalid = True
    call(502, "POST", check, version, owner)
    Provider.invalid = False
    assert call(200, "GET", issues, token=owner) == found
    call(204, "PATCH", issue_path, {"status": "resolved"}, owner)
    assert [item["status"] for item in call(200, "POST", check, version, owner)] == ["resolved"]
    Provider.slow = True
    with ThreadPoolExecutor() as pool:
        pending = pool.submit(call, 409, "POST", check, version, owner)
        try:
            assert Provider.entered.wait(10)
            call(200, "PUT", story + "/chapters/" + chapter["id"], {**chapter_body, **version, "title": "آغاز دوم"}, owner)
        finally:
            Provider.release.set()
        pending.result()
    Provider.slow = False
    print("PASS: continuity history, exact quotes, provider failure and stale chapter protection.")

    extract = world + "/ai/extract-lore"
    text = "هستی نگهبان کیان است. " * 800 + "بازگشت سپیده در بهار بود."
    draft_request = {"text": text, "sourceChapterId": chapter["id"]}
    call(404, "POST", extract, draft_request, outsider)
    call(404, "POST", other + "/ai/extract-lore", draft_request, owner)
    proposals = call(200, "POST", extract, draft_request, owner)
    assert len(Provider.extract_requests) > 1 and "".join(Provider.extract_requests) == text
    assert call(200, "GET", world + "/characters", token=owner) == []
    assert len(proposals["relations"]) == 1
    matched = next(item for item in proposals["entities"] if item["existingMatchId"] == place["id"])
    assert matched["existingMatchId"] == place["id"]
    matched["reuseId"] = place["id"]
    payload = {**proposals, "sourceChapterId": chapter["id"]}
    commit = extract + "/commit"
    call(404, "POST", commit, payload, outsider)
    bad = {**payload, "relations": [{**proposals["relations"][0], "targetDraftId": str(uuid.uuid4())}]}
    call(400, "POST", commit, bad, owner)
    assert call(200, "GET", world + "/characters", token=owner) == []
    assert len(call(200, "GET", world + "/places", token=owner)) == 1
    assert call(200, "GET", world + "/factions", token=owner) == []
    saved = call(200, "POST", commit, payload, owner)
    assert call(200, "POST", commit, payload, owner) == saved
    assert len(call(200, "GET", world + "/characters", token=owner)) == 1
    assert len(call(200, "GET", world + "/places", token=owner)) == 2
    assert len(call(200, "GET", world + "/factions", token=owner)) == 1
    assert len(call(200, "GET", world + "/events", token=owner)) == 2
    custom_id = next(item["id"] for item in saved["entities"] if item["type"] == 8)
    custom = call(200, "GET", world + "/custom-entities/" + custom_id, token=owner)
    assert custom["customEntityTypeId"] == Provider.custom_type_id and custom["attributesJson"][0]["value"] == "برنز"
    detail = call(200, "GET", place_path, token=owner)
    assert detail["summary"] == "بندر شمالی" and len(detail["relations"]) == 1
    print("PASS: full-text extraction, matching, review without writes, validation, atomic commit and retry.")


def main():
    database = "AfsanPhase6Test_" + uuid.uuid4().hex[:12]
    server = os.environ.get("AFSAN_TEST_SQL_SERVER", ".")
    env = {**os.environ, "ConnectionStrings__Afsan": f"Server={server};Database={database};Integrated Security=true;TrustServerCertificate=true;",
           "ASPNETCORE_ENVIRONMENT": "Development", "SeedAdmin__Enabled": "false",
           "Jwt__SigningKey": uuid.uuid4().hex + uuid.uuid4().hex, "Ai__Completion__Model": "fixture-model",
           "Ai__Completion__ApiKey": ""}
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    projects = ["--project", "src/Afsan.Infrastructure", "--startup-project", "src/Afsan.API", "--no-build"]
    subprocess.run(["dotnet", "tool", "run", "dotnet-ef", "database", "update", *projects],
                   env=env, cwd=ROOT, check=True, creationflags=flags)
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Provider) as provider, tempfile.TemporaryFile() as log:
        worker = threading.Thread(target=provider.serve_forever, daemon=True)
        worker.start()
        env["Ai__Completion__BaseUrl"] = f"http://127.0.0.1:{provider.server_port}/v1"
        with contextlib.closing(socket.socket()) as port:
            port.bind(("127.0.0.1", 0))
            api_port = port.getsockname()[1]
        base = f"http://127.0.0.1:{api_port}"
        app = subprocess.Popen(["dotnet", str(ROOT / "src/Afsan.API/bin/Debug/net9.0/Afsan.API.dll"), "--urls", base],
                               env=env, cwd=ROOT / "src/Afsan.API", stdout=log, stderr=subprocess.STDOUT, creationflags=flags)
        try:
            for _ in range(100):
                try:
                    with urllib.request.urlopen(base + "/health/ready", timeout=1):
                        break
                except OSError:
                    if app.poll() is not None:
                        raise RuntimeError("Fixture API exited.")
                    time.sleep(.2)
            else:
                raise RuntimeError("Fixture API never became ready.")
            exercise(base)
        except Exception:
            log.seek(0)
            print(log.read().decode(errors="replace")[-8000:])
            raise
        finally:
            app.terminate()
            app.wait(timeout=10)
            provider.shutdown()
            print(f"Isolated fixture database: {database}")


if __name__ == "__main__":
    main()
