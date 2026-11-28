"""Character roster enrichment, completeness score, depth fields, and soft-archive. Run against an isolated development API."""
import json
import os
import urllib.error
import urllib.request
import uuid

base = os.environ.get('AFSAN_TEST_URL', 'http://127.0.0.1:15236') + '/api'


def call(status, method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(base + path, data=data, method=method, headers={
        'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + token} if token else {})
    })
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            code, raw = response.status, response.read()
    except urllib.error.HTTPError as error:
        code, raw = error.code, error.read()
    assert code == status, (method, path, status, code, raw[:800])
    return json.loads(raw) if raw.startswith((b'{', b'[')) else raw


def register():
    return call(200, 'POST', '/auth/register', {
        'email': str(uuid.uuid4()) + '@example.invalid', 'displayName': 'Roster fixture', 'password': 'test-only-' + str(uuid.uuid4())
    })['accessToken']


def doc(text):
    return {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': text}]}]}


def roster():
    return {row['id']: row for row in call(200, 'GET', prefix + '/characters', token=owner)}


owner, outsider = register(), register()
world = call(201, 'POST', '/worlds', {'name': 'جهان فهرست'}, owner)
prefix = '/worlds/' + world['id']
call(404, 'GET', prefix + '/characters', token=outsider)

# A bare character is a sketch with defaults and everything missing.
sparse = call(201, 'POST', prefix + '/characters', {'name': 'سایه'}, owner)['id']
row = roster()[sparse]
assert row['status'] == 'Alive' and row['tier'] == 'Supporting' and row['isArchived'] is False, row
assert row['completenessScore'] == 0 and row['completenessTier'] == 'Sketch', row
assert set(row['completenessMissing']) == {'avatar', 'subtitle', 'summary', 'story', 'home', 'faction', 'attributes',
                                          'voice', 'traits', 'arc', 'mask', 'appearance'}, row
assert row['factions'] == [] and row['appearanceCount'] == 0 and row['homePlaceName'] is None

# Invalid depth fields are rejected.
for bad in [{'status': 'Dead'}, {'tier': 'Hero'}, {'traits': {'warmth': 101}}, {'traits': {'charisma': 50}},
            {'voice': {'tone': 'x' * 201}}, {'voice': {'catchphrases': ['a'] * 11}}, {'hiddenTruth': 'x' * 2001}]:
    call(400, 'POST', prefix + '/characters', {'name': 'نامعتبر', **bad}, owner)

# A rich character scores high and exposes home and factions.
place = call(201, 'POST', prefix + '/places', {'name': 'دژ سپید', 'kind': 'settlement'}, owner)['id']
faction = call(201, 'POST', prefix + '/factions', {'name': 'نگهبانان'}, owner)['id']
rich_body = {
    'name': 'آرشا', 'subtitle': 'فرماندهٔ دژ', 'summary': 'زنی سخت‌گیر با گذشته‌ای پنهان', 'locationId': place,
    'memberships': [{'factionId': faction, 'role': 'فرمانده'}],
    'contentJson': doc(' '.join(['واژه'] * 35)),
    'attributesJson': [{'key': 'سن', 'value': '۴۰'}, {'key': 'قد', 'value': 'بلند'}, {'key': 'سلاح', 'value': 'نیزه'},
                       {'key': 'رنگ چشم', 'value': ''}],
    'status': 'Missing', 'tier': 'Main',
    'voice': {'tone': 'خشک و کوتاه', 'catchphrases': ['دروازه بسته می‌ماند', ' '], 'mannerisms': ['دست به قبضه']},
    'traits': {'introversion': 20, 'caution': 80, 'warmth': 30},
    'publicMask': 'فرماندهٔ وفادار', 'hiddenTruth': 'جاسوس دشمن',
    'characterArc': {'arcType': 'Negative', 'ghost': 'شکست', 'lie': 'وفاداری ضعف است', 'want': 'قدرت'},
}
rich = call(201, 'POST', prefix + '/characters', rich_body, owner)['id']
row = roster()[rich]
assert row['status'] == 'Missing' and row['tier'] == 'Main' and row['arcType'] == 'Negative', row
assert row['homePlaceName'] == 'دژ سپید' and row['homePlaceId'] == place, row
assert row['factions'] == [{'id': faction, 'name': 'نگهبانان', 'role': 'فرمانده'}], row
assert set(row['completenessMissing']) == {'avatar', 'appearance'}, row
assert row['completenessScore'] == 85 and row['completenessTier'] == 'Living', row

detail = call(200, 'GET', prefix + '/characters/' + rich, token=owner)
assert detail['voice'] == {'tone': 'خشک و کوتاه', 'catchphrases': ['دروازه بسته می‌ماند'], 'mannerisms': ['دست به قبضه']}, detail['voice']
assert {k: v for k, v in detail['traits'].items() if v is not None} == {'introversion': 20, 'caution': 80, 'warmth': 30}, detail['traits']
assert detail['publicMask'] == 'فرماندهٔ وفادار' and detail['hiddenTruth'] == 'جاسوس دشمن'

# A PUT that omits depth fields keeps them; explicit null / empty clears them.
update = {k: rich_body[k] for k in ['name', 'subtitle', 'summary', 'locationId', 'memberships', 'attributesJson']}
call(204, 'PUT', prefix + '/characters/' + rich, {**update, 'version': detail['version']}, owner)
detail = call(200, 'GET', prefix + '/characters/' + rich, token=owner)
assert detail['status'] == 'Missing' and detail['voice'] and detail['traits'] and detail['hiddenTruth'], detail
call(204, 'PUT', prefix + '/characters/' + rich, {**update, 'version': detail['version'], 'voice': None, 'traits': None,
                                                   'publicMask': '', 'status': 'Deceased'}, owner)
detail = call(200, 'GET', prefix + '/characters/' + rich, token=owner)
assert detail['voice'] is None and detail['traits'] is None and detail['publicMask'] is None, detail
assert detail['hiddenTruth'] == 'جاسوس دشمن' and detail['status'] == 'Deceased', detail

# A POV chapter counts as one appearance, even when the character is also @-mentioned or in the cast.
story = call(201, 'POST', prefix + '/stories', {'title': 'دژ'}, owner)['id']
call(201, 'POST', prefix + '/stories/' + story + '/chapters', {'title': 'یک', 'povCharacterId': sparse,
                                                                'contentJson': doc('سایه در دژ بود.')}, owner)
assert roster()[sparse]['appearanceCount'] == 1

# Soft-archive: stale versions are rejected, the row stays listed and flagged, and it can be restored.
version = call(200, 'GET', prefix + '/characters/' + sparse, token=owner)['version']
call(404, 'PATCH', prefix + '/characters/' + sparse + '/archive', {'version': version, 'isArchived': True}, outsider)
call(409, 'PATCH', prefix + '/characters/' + sparse + '/archive', {'version': 'AAAAAAAAAAA=', 'isArchived': True}, owner)
archived = call(200, 'PATCH', prefix + '/characters/' + sparse + '/archive', {'version': version, 'isArchived': True}, owner)
assert archived['isArchived'] is True and archived['version'] != version, archived
assert roster()[sparse]['isArchived'] is True
assert call(200, 'GET', prefix + '/characters/' + sparse, token=owner)['isArchived'] is True
restored = call(200, 'PATCH', prefix + '/characters/' + sparse + '/archive', {'version': archived['version'], 'isArchived': False}, owner)
assert restored['isArchived'] is False and roster()[sparse]['isArchived'] is False

print('character roster smoke passed')
