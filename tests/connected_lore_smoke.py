"""Connected Lore integration checks. Run against an isolated development API."""
import base64
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor

base = os.environ.get('AFSAN_TEST_URL', 'http://127.0.0.1:15236') + '/api'


def call(status, method, path, body=None, token=None, headers=None):
    data = json.dumps(body).encode() if body is not None and not isinstance(body, bytes) else body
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


def register():
    return call(200, 'POST', '/auth/register', {
        'email': str(uuid.uuid4()) + '@example.invalid', 'displayName': 'Lore fixture', 'password': 'test-only-' + str(uuid.uuid4())
    })['accessToken']


owner, outsider = register(), register()
world = call(201, 'POST', '/worlds', {'name': 'جهان ارجاع'}, owner)
prefix = '/worlds/' + world['id']
place = call(201, 'POST', prefix + '/places', {'name': 'کیان', 'kind': 'settlement', 'summary': 'بندر شمالی'}, owner)
faction = call(201, 'POST', prefix + '/factions', {'name': 'دیده‌بانان', 'locationId': place['id']}, owner)
mention = {'type': 'entityMention', 'attrs': {'id': place['id'], 'type': 1, 'label': 'کیان'}}
doc = {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [
    {'type': 'text', 'text': 'سپیده وارد شد به '}, mention, {'type': 'text', 'text': ' و بازگشت به '}, mention
]}]}
fields = {'name': 'سپیده', 'locationId': place['id'], 'summary': 'س' * 500, 'subtitle': 'نقشه‌کش', 'contentJson': doc,
          'attributesJson': [{'key': 'پیشه', 'value': 'نقشه‌کش'}],
          'memberships': [{'factionId': faction['id'], 'role': 'دیده‌بان'}]}
character = call(201, 'POST', prefix + '/characters', fields, owner)
source = prefix + '/characters/' + character['id']
target = prefix + '/places/' + place['id']
links = prefix + '/entities/2/' + character['id'] + '/relations'
query = prefix + '/entities/search?' + urllib.parse.urlencode({'q': 'كيان', 'types': 'Place'})
assert [item['id'] for item in call(200, 'GET', query, token=owner)] == [place['id']]
call(404, 'GET', query, token=outsider)
source_detail = call(200, 'GET', source, token=owner)
assert source_detail['contentJson'] == doc and source_detail['attributesJson'] == fields['attributesJson']
assert source_detail['memberships'][0]['id'] == faction['id'] and source_detail['location']['id'] == place['id']
backlinks = call(200, 'GET', target, token=owner)['mentionedIn']
assert len(backlinks) == 1 and backlinks[0]['source']['id'] == character['id'] and 'وارد' in backlinks[0]['snippet']
summary_path = prefix + '/entities/2/' + character['id'] + '/summary'
summary_headers = {'If-Match': source_detail['version']}
call(404, 'PATCH', summary_path, {'summary': 'خلاصه'}, outsider, summary_headers)
call(400, 'PATCH', summary_path, {'summary': 'س' * 501}, owner, summary_headers)
updated = call(200, 'PATCH', summary_path, {'summary': ' خلاصهٔ تازه '}, owner, summary_headers)
assert updated['summary'] == 'خلاصهٔ تازه' and updated['version'] != source_detail['version']
call(409, 'PATCH', summary_path, {'summary': ''}, owner, summary_headers)
for entity_type, collection, record in [(1, 'places', place), (3, 'factions', faction)]:
    detail = call(200, 'GET', prefix + f'/{collection}/' + record['id'], token=owner)
    path = prefix + f'/entities/{entity_type}/' + record['id'] + '/summary'
    result = call(200, 'PATCH', path, {'summary': 'خلاصه'}, owner, {'If-Match': detail['version']})
    assert result['summary'] == 'خلاصه'
    assert call(200, 'PATCH', path, {'summary': ''}, owner, {'If-Match': result['version']})['summary'] is None
source_detail = call(200, 'GET', source, token=owner)
assert source_detail['subtitle'] == fields['subtitle'] and source_detail['summary'] == updated['summary']
assert source_detail['memberships'][0]['id'] == faction['id'] and source_detail['location']['id'] == place['id']
assert source_detail['contentJson'] == doc and source_detail['attributesJson'] == fields['attributesJson']
assert call(200, 'GET', target, token=owner)['mentionedIn'] == backlinks
character_query = prefix + '/entities/search?' + urllib.parse.urlencode({'q': 'سپیده', 'types': 'Character'})
assert call(200, 'GET', character_query, token=owner)[0]['subtitle'] == fields['subtitle']
relation = call(201, 'POST', links, {'targetType': 1, 'targetId': place['id'], 'relationType': 'related',
                                    'label': 'نقشه‌کش بندر', 'isBidirectional': True}, owner)
relation_path = links + '/' + relation['id']
assert call(200, 'GET', target, token=owner)['relations'][0]['source']['id'] == character['id']
call(204, 'PUT', relation_path, {'targetType': 1, 'targetId': place['id'], 'relationType': 'custom',
                                 'label': 'راهنما', 'isBidirectional': False}, owner)
assert call(200, 'GET', links, token=owner)[0]['label'] == 'راهنما'
call(404, 'DELETE', relation_path, token=outsider)
call(204, 'DELETE', relation_path, token=owner)
assert call(200, 'GET', target, token=owner)['relations'] == []
bad_doc = {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [
    {**mention, 'attrs': {**mention['attrs'], 'id': str(uuid.uuid4())}}
]}]}
call(400, 'PUT', source, {**fields, 'contentJson': bad_doc, 'version': source_detail['version']}, owner)
assert len(call(200, 'GET', target, token=owner)['mentionedIn']) == 1
call(204, 'PUT', source, {**fields, 'contentJson': {'type': 'doc'}, 'version': source_detail['version']}, owner)
assert call(200, 'GET', target, token=owner)['mentionedIn'] == []
png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3S8AAAAASUVORK5CYII=')
boundary = 'lore-avatar-' + str(uuid.uuid4())
multipart = (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="avatar.png"\r\n'
             'Content-Type: image/png\r\n\r\n').encode() + png + f'\r\n--{boundary}--\r\n'.encode()
avatar_path = prefix + '/entities/2/' + character['id'] + '/avatar'
version = call(200, 'GET', source, token=owner)['version']
headers = {'Content-Type': 'multipart/form-data; boundary=' + boundary, 'If-Match': version}
call(404, 'POST', avatar_path, multipart, outsider, headers)
uploaded = call(200, 'POST', avatar_path, multipart, owner, headers)
assert uploaded['avatarUrl'].startswith('/api' + avatar_path)
call(404, 'GET', avatar_path, token=outsider)
assert call(200, 'GET', avatar_path, token=owner) == png
assert call(200, 'GET', source, token=owner)['avatarUrl'] == uploaded['avatarUrl']
print('PASS: authenticated search, subtitles, versioned summaries, rich content, existing links, backlinks, relation CRUD, and private avatar upload.')

boards_path = prefix + '/boards'
with ThreadPoolExecutor(max_workers=2) as workers:
    first, second = workers.map(lambda _: call(200, 'GET', boards_path, token=owner), range(2))
assert first == second and len(first) == 1 and first[0]['isDefault'] and first[0]['title'] == 'نقشه روابط اصلی'
call(404, 'GET', boards_path, token=outsider)
board_path = boards_path + '/' + first[0]['id']
other = call(201, 'POST', boards_path, {'title': 'تخته دوم', 'description': 'سیاست'}, owner)
other_path = boards_path + '/' + other['id']
assert call(200, 'PUT', other_path, {'title': 'خانواده'}, owner)['title'] == 'خانواده'
assert call(200, 'GET', board_path, token=owner)['nodes'] == []
call(404, 'GET', board_path, token=outsider)
call(404, 'PUT', board_path + '/layout', {'nodes': []}, outsider)
node_input = {'nodeKind': 1, 'entityType': 2, 'entityId': character['id'], 'x': 60, 'y': 120}
left = call(201, 'POST', board_path + '/nodes', node_input, owner)
assert call(200, 'POST', board_path + '/nodes', node_input, owner)['id'] == left['id']
call(204, 'PUT', board_path + '/nodes/' + left['id'], {'x': 90, 'y': 100}, owner)
call(400, 'POST', board_path + '/nodes', {**node_input, 'entityId': str(uuid.uuid4())}, owner)
call(400, 'POST', board_path + '/nodes', {**node_input, 'nodeKind': 2}, owner)
note = call(201, 'POST', board_path + '/nodes', {
    'nodeKind': 2, 'x': 0, 'y': 0, 'text': 'یادداشت', 'color': 'amber', 'width': 220, 'height': 140,
}, owner)
call(204, 'PUT', board_path + '/nodes/' + note['id'], {'text': 'روایت تازه', 'color': 'violet'}, owner)
frame = call(201, 'POST', other_path + '/nodes', {'nodeKind': 3, 'x': 0, 'y': 0, 'text': 'سیاست', 'color': 'sky'}, owner)
viewport = {'x': -90, 'y': 115, 'zoom': 1.25}
shift = {'id': note['id'], 'x': 350, 'y': 70, 'width': 260, 'height': 180}
call(400, 'PUT', board_path + '/layout', {'nodes': [shift, {**shift, 'id': frame['id']}], 'viewportJson': viewport}, owner)
assert call(200, 'GET', board_path, token=owner)['viewportJson'] is None
call(204, 'PUT', board_path + '/layout', {'nodes': [shift], 'viewportJson': viewport}, owner)
edge_input = {'targetType': 1, 'targetId': place['id'], 'relationType': 'ally', 'label': 'هم‌پیمان', 'isBidirectional': True}
edge = call(201, 'POST', links, edge_input, owner)
assert call(200, 'GET', board_path, token=owner)['edges'] == []
right = call(201, 'POST', board_path + '/nodes', {**node_input, 'entityId': place['id'], 'entityType': 1, 'x': 420}, owner)
detail = call(200, 'GET', board_path, token=owner)
assert detail['viewportJson'] == viewport and [item['id'] for item in detail['edges']] == [edge['id']]
cards = {item['id']: item for item in detail['nodes']}
assert (cards[left['id']]['x'], cards[left['id']]['y']) == (90, 100)
assert cards[left['id']]['entity']['subtitle'] == fields['subtitle'] and cards[left['id']]['entity']['summary'] == fields['summary']
assert cards[note['id']]['text'] == 'روایت تازه' and all(cards[note['id']][key] == value for key, value in shift.items())
call(204, 'PUT', links + '/' + edge['id'], {**edge_input, 'isBidirectional': False, 'reverseDirection': True}, owner)
assert call(200, 'GET', board_path, token=owner)['edges'][0]['source']['id'] == place['id']
call(204, 'DELETE', board_path + '/nodes/' + right['id'], token=owner)
assert call(200, 'GET', board_path, token=owner)['edges'] == []
assert call(200, 'GET', target, token=owner)['relations'][0]['id'] == edge['id']
call(204, 'DELETE', links + '/' + edge['id'], token=owner)
call(204, 'DELETE', board_path, token=owner)
assert call(200, 'GET', boards_path, token=owner)[0]['isDefault']
call(404, 'GET', board_path, token=owner)
call(404, 'POST', board_path + '/nodes', node_input, owner)
print('PASS: default board concurrency, ownership, board and node CRUD, layout atomicity, entity hydration, and shared relationship edges.')
