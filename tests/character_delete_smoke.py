"""Regression: deleting a character that is a chapter POV / cast member must succeed. Run against an isolated development API."""
import json
import os
import urllib.error
import urllib.request
import uuid

base = os.environ.get('AFSAN_TEST_URL', 'http://127.0.0.1:15236') + '/api'


def call(status, method, path, body=None, token=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method, headers={
        'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + token} if token else {}), **(headers or {})
    })
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            code, raw = response.status, response.read()
    except urllib.error.HTTPError as error:
        code, raw = error.code, error.read()
    assert code == status, (method, path, status, code, raw[:800])
    return json.loads(raw) if raw.startswith((b'{', b'[')) else raw


owner = call(200, 'POST', '/auth/register', {
    'email': str(uuid.uuid4()) + '@example.invalid', 'displayName': 'Delete fixture',
    'password': 'test-only-' + str(uuid.uuid4())})['accessToken']
world = call(201, 'POST', '/worlds', {'name': 'جهان حذف'}, owner)
prefix = '/worlds/' + world['id']
story = call(201, 'POST', prefix + '/stories', {'title': 'داستان'}, owner)
hero = call(201, 'POST', prefix + '/characters', {'name': 'سپیده'}, owner)
other = call(201, 'POST', prefix + '/characters', {'name': 'کیان'}, owner)
chapters = prefix + '/stories/' + story['id'] + '/chapters'
chapter = call(201, 'POST', chapters, {'title': 'فصل یک', 'povCharacterId': hero['id']}, owner)
cast_path = prefix + '/chapters/' + chapter['id'] + '/cast'
call(200, 'PUT', cast_path + '/' + other['id'], {'role': 'present'}, owner)

ids = lambda: {m['characterId'] for m in call(200, 'GET', cast_path, token=owner)['cast']}
assert ids() == {hero['id'], other['id']}, ids()

# POV + cast member: used to throw an FK error (500).
detail = call(200, 'GET', prefix + '/characters/' + hero['id'], token=owner)
call(204, 'DELETE', prefix + '/characters/' + hero['id'], headers={'If-Match': detail['version']}, token=owner)
call(404, 'GET', prefix + '/characters/' + hero['id'], token=owner)
assert ids() == {other['id']}, ids()
assert call(200, 'GET', chapters + '/' + chapter['id'], token=owner).get('povCharacterId') is None

# Non-POV cast member (including previously deactivated rows) deletes cleanly too.
call(204, 'DELETE', cast_path + '/' + other['id'], token=owner)
call(200, 'PUT', cast_path + '/' + other['id'], {'role': 'present'}, owner)
detail = call(200, 'GET', prefix + '/characters/' + other['id'], token=owner)
call(204, 'DELETE', prefix + '/characters/' + other['id'], headers={'If-Match': detail['version']}, token=owner)
assert ids() == set(), ids()
print('PASS: deleting POV and cast characters removes their cast rows and clears chapter POV.')
