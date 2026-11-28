"""Avatar Studio smoke test: isolated SQL Server database, fake chat provider, no image provider configured.

Real image generation needs a live provider key, so /generate is only checked for validation and the 503 path.
"""
import base64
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

ROOT = Path(__file__).resolve().parents[1]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3S8AAAAASUVORK5CYII=')
CHIPS = {"ageBuild": "میانسال و استوار", "faceHair": "ریش جوگندمی", "clothing": "زره چرمی",
         "moodLighting": "نور غروب", "background": "دژ سنگی"}


class Provider(http.server.BaseHTTPRequestHandler):
    invalid = False
    requests = []

    def do_POST(self):
        request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        messages = request["messages"]
        Provider.requests.append((messages[0]["content"], messages[-1]["content"]))
        reply = {"oops": True} if Provider.invalid else {
            "prompt": "Head-and-shoulders portrait of a weathered middle-aged commander, grey beard, leather armor, sunset light, stone fortress.",
            "chips": CHIPS}
        body = json.dumps({"choices": [{"message": {"content": json.dumps(reply)}, "finish_reason": "stop"}]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


def exercise(base):
    def call(expected, method, route, body=None, token=None, headers=None):
        merged = {"Content-Type": "application/json", **(headers or {})}
        if token:
            merged["Authorization"] = "Bearer " + token
        data = body if isinstance(body, bytes) else None if body is None else json.dumps(body, ensure_ascii=False).encode()
        req = urllib.request.Request(base + "/api" + route, data=data, headers=merged, method=method)
        try:
            with urllib.request.urlopen(req, timeout=35) as response:
                code, raw = response.status, response.read()
        except urllib.error.HTTPError as error:
            code, raw = error.code, error.read()
        assert code == expected, (method, route, code, expected, raw[:500])
        try:
            return json.loads(raw) if raw else None
        except ValueError:
            return raw

    def register():
        return call(200, "POST", "/auth/register", {
            "email": f"{uuid.uuid4()}@example.invalid", "displayName": "Avatar fixture",
            "password": "test-only-" + uuid.uuid4().hex})["accessToken"]

    def upload(route, token, extra=None):
        boundary = "avatar-" + uuid.uuid4().hex
        parts = b"".join(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
                         for k, v in (extra or {}).items())
        parts += (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="p.png"\r\n'
                  'Content-Type: image/png\r\n\r\n').encode() + PNG + f'\r\n--{boundary}--\r\n'.encode()
        return call(200, "POST", route, parts, token, {"Content-Type": "multipart/form-data; boundary=" + boundary})

    owner, outsider = register(), register()
    created = call(201, "POST", "/worlds", {"name": "جهان تصویر"}, owner)
    world = "/worlds/" + created["id"]

    # World default art style: null = unchanged, "" = clear, unknown id rejected, stale version -> 409.
    assert created.get("defaultArtStyle") is None
    call(400, "PUT", world, {"name": "جهان تصویر", "version": created["version"], "defaultArtStyle": "nope"}, owner)
    styled = call(200, "PUT", world, {"name": "جهان تصویر", "version": created["version"],
                                      "defaultArtStyle": "dark_fantasy"}, owner)
    assert styled["defaultArtStyle"] == "dark_fantasy"
    call(409, "PUT", world, {"name": "جهان تصویر", "version": created["version"]}, owner)
    renamed = call(200, "PUT", world, {"name": "جهان تصویر ۲", "version": styled["version"]}, owner)
    assert renamed["defaultArtStyle"] == "dark_fantasy"
    listed = next(item for item in call(200, "GET", "/worlds", token=owner) if item["id"] == created["id"])
    assert listed["defaultArtStyle"] == "dark_fantasy"
    cleared = call(200, "PUT", world, {"name": "جهان تصویر ۲", "version": renamed["version"], "defaultArtStyle": ""}, owner)
    assert cleared["defaultArtStyle"] is None

    character = call(201, "POST", world + "/characters", {
        "name": "کیان", "subtitle": "فرمانده", "summary": "جنگجوی کهنه‌کار"}, owner)["id"]
    avatar = f"{world}/characters/{character}/avatar"

    # Prompt co-pilot.
    call(404, "POST", avatar + "/draft-prompt", {}, outsider)
    draft = call(200, "POST", avatar + "/draft-prompt", {"refinementInstruction": "پیرترش کن و زخم اضافه کن"}, owner)
    assert draft["chips"] == CHIPS and len(draft["prompt"]) > 20
    system, user_text = Provider.requests[-1]
    assert "کیان" in user_text and "پیرترش کن و زخم اضافه کن" in user_text
    call(400, "POST", avatar + "/draft-prompt", {"refinementInstruction": "x" * 301}, owner)
    Provider.invalid = True
    call(502, "POST", avatar + "/draft-prompt", {}, owner)
    Provider.invalid = False

    # Generate: validation and "no provider configured".
    call(400, "POST", avatar + "/generate", {"prompt": "short", "style": "dark_fantasy"}, owner)
    call(400, "POST", avatar + "/generate", {"prompt": "A long enough portrait prompt", "style": "bogus"}, owner)
    call(503, "POST", avatar + "/generate", {"prompt": "A long enough portrait prompt", "style": "dark_fantasy"}, owner)
    call(404, "POST", avatar + "/generate", {"prompt": "A long enough portrait prompt", "style": "dark_fantasy"}, outsider)

    # Lookbook: legacy upload lands in history and is active; cropped uploads can be activated and removed.
    call(404, "GET", avatar + "/history", token=outsider)
    assert call(200, "GET", avatar + "/history", token=owner) == []
    version = call(200, "GET", world + "/characters/" + character, token=owner)["version"]
    boundary = "legacy-" + uuid.uuid4().hex
    body = (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="p.png"\r\n'
            'Content-Type: image/png\r\n\r\n').encode() + PNG + f'\r\n--{boundary}--\r\n'.encode()
    call(200, "POST", f"{world}/entities/2/{character}/avatar", body, owner,
         {"Content-Type": "multipart/form-data; boundary=" + boundary, "If-Match": version})
    history = call(200, "GET", avatar + "/history", token=owner)
    assert len(history) == 1 and history[0]["isActive"] and history[0]["source"] == "uploaded"
    first = history[0]

    cropped = upload(avatar + "/history", owner, {"style": "dark_fantasy", "label": "زرهی"})["avatar"]
    assert cropped["source"] == "cropped" and cropped["style"] == "dark_fantasy" and not cropped["isActive"]
    assert call(200, "GET", cropped["url"].removeprefix("/api"), token=owner) == PNG
    call(404, "GET", cropped["url"].removeprefix("/api"), token=outsider)

    version = call(200, "GET", world + "/characters/" + character, token=owner)["version"]
    call(409, "POST", f"{avatar}/history/{cropped['id']}/activate", {"version": "AAAA"}, owner)
    call(404, "POST", f"{avatar}/history/{cropped['id']}/activate", {"version": version}, outsider)
    activated = call(200, "POST", f"{avatar}/history/{cropped['id']}/activate", {"version": version}, owner)
    assert activated["avatarUrl"].startswith(f"/api{world}/entities/2/{character}/avatar?v=")
    assert call(200, "GET", world + "/characters/" + character, token=owner)["avatarUrl"] == activated["avatarUrl"]
    state = {item["id"]: item["isActive"] for item in call(200, "GET", avatar + "/history", token=owner)}
    assert state == {first["id"]: False, cropped["id"]: True}

    call(409, "DELETE", f"{avatar}/history/{cropped['id']}", token=owner)  # active portrait is protected
    call(404, "DELETE", f"{avatar}/history/{first['id']}", token=outsider)
    call(204, "DELETE", f"{avatar}/history/{first['id']}", token=owner)
    assert len(call(200, "GET", avatar + "/history", token=owner)) == 1

    # Deleting the character removes the lookbook.
    version = call(200, "GET", world + "/characters/" + character, token=owner)["version"]
    call(204, "DELETE", world + "/characters/" + character, token=owner, headers={"If-Match": version})
    call(404, "GET", avatar + "/history", token=owner)
    print("PASS: world art style, prompt co-pilot, generate guards, lookbook upload/activate/delete and character cleanup.")


def main():
    database = "AfsanAvatarTest_" + uuid.uuid4().hex[:12]
    server = os.environ.get("AFSAN_TEST_SQL_SERVER", ".")
    env = {**os.environ, "ConnectionStrings__Afsan": f"Server={server};Database={database};Integrated Security=true;TrustServerCertificate=true;",
           "ASPNETCORE_ENVIRONMENT": "Development", "SeedAdmin__Enabled": "false",
           "Jwt__SigningKey": uuid.uuid4().hex + uuid.uuid4().hex, "Ai__Completion__Model": "fixture-model",
           "Ai__Completion__ApiKey": "", "Ai__OpenAi__ApiKey": "", "Ai__Gemini__ApiKey": "", "Ai__Grok__ApiKey": ""}
    flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    projects = ["--project", "src/Afsan.Infrastructure", "--startup-project", "src/Afsan.API", "--no-build"]
    subprocess.run(["dotnet", "tool", "run", "dotnet-ef", "database", "update", *projects],
                   env=env, cwd=ROOT, check=True, creationflags=flags)
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Provider) as provider, tempfile.TemporaryFile() as log:
        threading.Thread(target=provider.serve_forever, daemon=True).start()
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
