"""Plain-text cast recognition + Character Codex dossier checks. Run against an isolated development API."""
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
        'email': str(uuid.uuid4()) + '@example.invalid', 'displayName': 'Codex fixture', 'password': 'test-only-' + str(uuid.uuid4())
    })['accessToken']


def doc(text):
    return {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': text}]}]}


def cast_of(chapter_id):
    return {row['characterId']: row for row in call(200, 'GET', prefix + '/chapters/' + chapter_id + '/cast', token=owner)['cast']}


owner, outsider = register(), register()
world = call(201, 'POST', '/worlds', {'name': 'جهان پرونده'}, owner)
prefix = '/worlds/' + world['id']
varka = call(201, 'POST', prefix + '/characters', {
    'name': 'وارکا', 'aliases': ['وارکای پیر'], 'subtitle': 'نگهبان دروازه', 'summary': 'پیرمردی کم‌حرف',
    'attributesJson': [{'key': 'سن', 'value': '۷۰'}]}, owner)
arash = call(201, 'POST', prefix + '/characters', {'name': 'آرش'}, owner)
ashira = call(201, 'POST', prefix + '/characters', {'name': 'آشیرا'}, owner)
call(201, 'POST', prefix + '/entities/2/' + varka['id'] + '/relations', {
    'targetType': 2, 'targetId': ashira['id'], 'relationType': 'rival', 'label': 'بی‌اعتمادی', 'isBidirectional': True}, owner)

stories = prefix + '/stories'
story = call(201, 'POST', stories, {'title': 'دروازه شمالی'}, owner)['id']
chapters = stories + '/' + story + '/chapters'

# Chapter 1: Arabic-keyboard ك and a ZWNJ plural; «آرشیو» must not match «آرش».
first_text = 'واركا‌ها در آرشیو کهنه نشسته بودند.'
first = call(201, 'POST', chapters, {'title': 'آغاز', 'contentJson': doc(first_text)}, owner)
cast = cast_of(first['id'])
assert set(cast) == {varka['id']}, cast
assert cast[varka['id']]['role'] == 'present' and cast[varka['id']]['source'] == 'auto'

# Manual edits survive re-saves; the author's text is stored untouched (no mention nodes injected).
call(200, 'PUT', prefix + '/chapters/' + first['id'] + '/cast/' + varka['id'], {'emotionalState': 'خشمگین', 'arcNote': 'دروازه را بست'}, owner)
detail = call(200, 'GET', chapters + '/' + first['id'], token=owner)
assert detail['contentJson'] == doc(first_text), detail['contentJson']
saved = call(200, 'PUT', chapters + '/' + first['id'], {'title': 'آغاز', 'contentJson': doc(first_text + ' آشیرا رسید.'),
                                                        'version': detail['version']}, owner)
cast = cast_of(first['id'])
assert cast[varka['id']]['source'] == 'manual' and cast[varka['id']]['emotionalState'] == 'خشمگین'
assert cast[ashira['id']]['source'] == 'auto'

# A character the author removed stays removed even though the name is still in the text.
call(204, 'DELETE', prefix + '/chapters/' + first['id'] + '/cast/' + ashira['id'], token=owner)
call(200, 'PUT', chapters + '/' + first['id'], {'title': 'آغاز', 'contentJson': doc(first_text + ' آشیرا رسید و رفت.'),
                                                'version': saved['version']}, owner)
assert ashira['id'] not in cast_of(first['id'])

# Chapter 2 names Varka by his alias.
second = call(201, 'POST', chapters, {'title': 'شب', 'contentJson': doc('وارکای پیر کنار آتش نشست.')}, owner)
assert set(cast_of(second['id'])) == {varka['id']}

# Chapter 3 is written before its only character exists (like a pre-feature chapter),
# so only the lazy scan on GET /cast can populate it.
third = call(201, 'POST', chapters, {'title': 'سحر', 'contentJson': doc('کیان تنها به راه افتاد.')}, owner)
kian = call(201, 'POST', prefix + '/characters', {'name': 'كيان'}, owner)
cast = cast_of(third['id'])
assert set(cast) == {kian['id']} and cast[kian['id']]['source'] == 'auto', cast

# Dossier: identity, relations, current arc, last seen, appearances; and ownership.
path = prefix + '/characters/' + varka['id'] + '/dossier'
call(404, 'GET', path, token=outsider)
dossier = call(200, 'GET', path + '?chapterId=' + second['id'], token=owner)
assert dossier['name'] == 'وارکا' and dossier['roleOrTitle'] == 'نگهبان دروازه' and dossier['aliases'] == ['وارکای پیر']
assert dossier['attributes'] == [{'key': 'سن', 'value': '۷۰'}]
assert [(r['targetId'], r['relationLabel'], r['direction']) for r in dossier['relations']] == [(ashira['id'], 'بی‌اعتمادی', 'both')]
assert dossier['currentChapterArc']['role'] == 'present'
assert dossier['lastSeen']['chapterId'] == first['id'] and dossier['lastSeen']['emotionalState'] == 'خشمگین'
assert [a['chapterId'] for a in dossier['appearances']] == [first['id'], second['id']] and dossier['appearanceCount'] == 2
assert call(200, 'GET', prefix + '/characters/' + ashira['id'] + '/dossier', token=owner)['relations'][0]['targetId'] == varka['id']
call(404, 'GET', prefix + '/characters/' + str(uuid.uuid4()) + '/dossier', token=owner)

# Phase 2: memory fields, version, cast-row version and lastSeen role.
assert dossier['status'] == 'Alive' and dossier['tier'] == 'Supporting' and dossier['version']
assert dossier['continuityNote'] is None and dossier['characterArc'] is None and dossier['voice'] is None
assert dossier['relationToPov'] is None  # chapter 2 has no POV
assert dossier['currentChapterArc']['version'] and dossier['lastSeen']['role'] == 'present'

# relationToPov: only when the chapter's POV is related to this character.
pov_chapter = call(201, 'POST', chapters, {'title': 'راوی', 'povCharacterId': ashira['id'],
                                           'contentJson': doc('وارکا آمد.')}, owner)
related = call(200, 'GET', path + '?chapterId=' + pov_chapter['id'], token=owner)['relationToPov']
assert related['povId'] == ashira['id'] and related['povName'] == 'آشیرا', related
assert related['labels'] == [{'relationLabel': 'بی‌اعتمادی', 'direction': 'both'}], related
unrelated = call(200, 'GET', prefix + '/characters/' + arash['id'] + '/dossier?chapterId=' + pov_chapter['id'], token=owner)
assert unrelated['relationToPov'] is None
own_pov = call(200, 'GET', prefix + '/characters/' + ashira['id'] + '/dossier?chapterId=' + pov_chapter['id'], token=owner)
assert own_pov['relationToPov'] is None

# Quick-note PATCH: continuity note and status, optimistic concurrency, validation, ownership.
quick = path.replace('/dossier', '/quick-note')
call(404, 'PATCH', quick, {'version': dossier['version'], 'continuityNote': 'x'}, outsider)
call(400, 'PATCH', quick, {'version': dossier['version']}, owner)  # nothing to change
call(400, 'PATCH', quick, {'version': dossier['version'], 'status': 'Zombie'}, owner)
call(400, 'PATCH', quick, {'version': dossier['version'], 'continuityNote': 'ا' * 2001}, owner)
saved_note = call(200, 'PATCH', quick, {'version': dossier['version'], 'continuityNote': '  زخم شانه هنوز باز است  ',
                                        'status': 'Missing'}, owner)
assert saved_note['continuityNote'] == 'زخم شانه هنوز باز است' and saved_note['status'] == 'Missing'
assert saved_note['version'] != dossier['version']
call(409, 'PATCH', quick, {'version': dossier['version'], 'continuityNote': 'کهنه'}, owner)
refreshed = call(200, 'GET', path, token=owner)
assert refreshed['continuityNote'] == 'زخم شانه هنوز باز است' and refreshed['status'] == 'Missing'
assert refreshed['version'] == saved_note['version']
# A status-only patch keeps the note; "" clears it.
status_only = call(200, 'PATCH', quick, {'version': saved_note['version'], 'status': 'Alive'}, owner)
assert status_only['continuityNote'] == 'زخم شانه هنوز باز است' and status_only['status'] == 'Alive'
cleared = call(200, 'PATCH', quick, {'version': status_only['version'], 'continuityNote': ''}, owner)
assert cleared['continuityNote'] is None

# Cast row edit with its version (what the Codex sends); a stale cast version conflicts.
cast_path = prefix + '/chapters/' + second['id'] + '/cast/' + varka['id']
row_version = call(200, 'GET', path + '?chapterId=' + second['id'], token=owner)['currentChapterArc']['version']
edited = call(200, 'PUT', cast_path, {'emotionalState': 'آرام', 'arcNote': 'به آتش خیره شد', 'version': row_version}, owner)
assert edited['emotionalState'] == 'آرام' and edited['source'] == 'manual'
call(409, 'PUT', cast_path, {'emotionalState': 'کهنه', 'version': row_version}, owner)
print('character dossier smoke: ok')
