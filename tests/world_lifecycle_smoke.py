"""World lifecycle regression checks. Set AFSAN_TEST_URL to an isolated development API."""
import json
import os
import urllib.error
import urllib.request
import uuid

BASE = os.environ["AFSAN_TEST_URL"].rstrip("/") + "/api"


def call(status, method, path, token=None, body=None, version=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if version:
        headers["If-Match"] = version
    data = json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            actual, payload = response.status, response.read()
    except urllib.error.HTTPError as error:
        actual, payload = error.code, error.read()
    assert actual == status, (method, path, status, actual, payload[:500])
    return json.loads(payload) if payload else None


def register():
    return call(200, "POST", "/auth/register", body={
        "email": str(uuid.uuid4()) + "@example.invalid",
        "displayName": "World lifecycle fixture",
        "password": "test-only-" + str(uuid.uuid4()),
    })["accessToken"]


def listed(world_id):
    return next((world for world in call(200, "GET", "/worlds", owner) if world["id"] == world_id), None)


owner = register()
other = register()
empty = call(201, "POST", "/worlds", owner, {"name": "Empty world"})
empty_path = "/worlds/" + empty["id"]
assert listed(empty["id"])["canDelete"]
call(404, "DELETE", empty_path, other, version=empty["version"])
call(404, "PUT", empty_path + "/archive", other, {"version": empty["version"], "isArchived": True})

occupied = call(201, "POST", "/worlds", owner, {"name": "World with a story"})
occupied_path = "/worlds/" + occupied["id"]
# A story is not represented in the four counts on the card.
call(201, "POST", occupied_path + "/stories", owner, {"title": "A story"})
assert not listed(occupied["id"])["canDelete"]
call(409, "DELETE", occupied_path, owner, version=occupied["version"])

archived = call(200, "PUT", occupied_path + "/archive", owner, {"version": occupied["version"], "isArchived": True})
assert listed(occupied["id"])["isArchived"]
assert call(200, "GET", occupied_path + "/stories", owner)
call(409, "PUT", occupied_path + "/archive", owner, {"version": occupied["version"], "isArchived": False})
call(200, "PUT", occupied_path + "/archive", owner, {"version": archived["version"], "isArchived": False})
assert not listed(occupied["id"])["isArchived"]

call(409, "DELETE", empty_path, owner, version="stale")
call(204, "DELETE", empty_path, owner, version=empty["version"])
assert listed(empty["id"]) is None
call(404, "GET", empty_path + "/dashboard", owner)
print("PASS: world archive/restore, owner isolation, stale versions, and empty-only deletion.")
