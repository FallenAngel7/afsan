"""Integration checks against a disposable API process and isolated test accounts.
Uses local SQL Server for fixtures and cleanup. Defaults to Windows authentication.
"""
import json,urllib.request,urllib.error,uuid,concurrent.futures,subprocess,os
base=os.environ.get('AFSAN_TEST_URL','http://localhost:5090')
database=os.environ.get('AFSAN_TEST_DB','AfsanFantasy')
users=[]
def sql(query):
 auth=['-U','sa'] if os.environ.get('SQLCMDPASSWORD') else ['-E']
 result=subprocess.run(['sqlcmd','-I','-S','.',*auth,'-d',database,'-C','-b','-Q',query],capture_output=True,text=True)
 if result.returncode: raise RuntimeError('SQL test fixture failed: '+result.stdout+result.stderr)
 return result.stdout

def call(method,path,body=None,token=None,headers=None):
 data=None if body is None else json.dumps(body).encode()
 req=urllib.request.Request(base+'/api'+path,data=data,method=method,headers={'Content-Type':'application/json',**({'Authorization':'Bearer '+token} if token else {}),**(headers or {})})
 try:
  with urllib.request.urlopen(req,timeout=30) as r: raw=r.read();return r.status,json.loads(raw) if raw else None
 except urllib.error.HTTPError as e:
  raw=e.read()
  try: response=json.loads(raw)
  except: response=None
  return e.code,response

def expect(status,result):
 assert result[0]==status, f'Expected {status}, got {result[0]}: {result[1]}'
 return result[1]
try:
 expect(401,call('GET','/maps'))
 password='Test-only-'+str(uuid.uuid4())
 email='integration-'+str(uuid.uuid4())+'@example.invalid'
 a=expect(200,call('POST','/auth/register',{'email':email,'displayName':'Integration fixture','password':password}));users.append(a['user']['id']);token=a['accessToken']
 expect(409,call('POST','/auth/register',{'email':email.upper(),'displayName':'Duplicate','password':password}))
 expect(401,call('POST','/auth/login',{'email':email,'password':'incorrect-password'}))
 expect(200,call('POST','/auth/login',{'email':email.upper(),'password':password}))
 b=expect(200,call('POST','/auth/register',{'email':'integration-'+str(uuid.uuid4())+'@example.invalid','displayName':'Other owner','password':password}));users.append(b['user']['id'])
 me=expect(200,call('GET','/me',token=token));assert me['plan']['maxMaps']==3 and me['plan']['watermark']
 template=expect(200,call('GET','/templates'))[0];scene=json.loads(template['mapJson'])
 write={'title':'Integration test map','width':scene['width'],'height':scene['height'],'mapJson':template['mapJson']}
 first=expect(201,call('POST','/maps',write,token));mid=first['id']
 expect(404,call('GET','/maps/'+mid,token=b['accessToken']))
 expect(400,call('POST','/maps',{**write,'mapJson':'{}'},token))
 with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
  results=list(pool.map(lambda _:call('POST','/maps',write,token),range(5)))
 assert sum(r[0]==201 for r in results)==2, [r[0] for r in results]
 assert all(r[0] in (201,403) for r in results),results
 assert len(expect(200,call('GET','/maps',token=token)))==3
 saved=expect(200,call('PUT','/maps/'+mid,{**write,'title':'Updated map','version':first['version']},token))
 expect(409,call('PUT','/maps/'+mid,{**write,'version':first['version']},token))
 expect(404,call('PUT','/maps/'+mid,{**write,'version':saved['version']},b['accessToken']))
 expect(403,call('POST','/maps/'+mid+'/exports/authorize',{'format':'PNG','resolution':4096,'grid':'none'},token))
 expect(403,call('POST','/maps/'+mid+'/exports/authorize',{'format':'PNG','resolution':2048,'grid':'hex'},token))
 granted=expect(200,call('POST','/maps/'+mid+'/exports/authorize',{'format':'PDF','resolution':2048,'grid':'none'},token));assert granted['watermark']
 uid=str(uuid.UUID(a['user']['id']))
 sql(f"INSERT INTO UserSubscriptions (Id,UserId,PlanId,StartsAt,EndsAt,Status) VALUES (NEWID(),'{uid}','10000000-0000-0000-0000-000000000002',DATEADD(day,-1,SYSDATETIMEOFFSET()),DATEADD(day,1,SYSDATETIMEOFFSET()),'Active')")
 paid=expect(200,call('POST','/maps/'+mid+'/exports/authorize',{'format':'PNG','resolution':4096,'grid':'hex'},token));assert not paid['watermark'] and paid['allowGrid']
 sql(f"UPDATE UserSubscriptions SET EndsAt=DATEADD(hour,-1,SYSDATETIMEOFFSET()) WHERE UserId='{uid}'")
 expect(403,call('POST','/maps/'+mid+'/exports/authorize',{'format':'PNG','resolution':4096,'grid':'none'},token))
 expect(401,call('GET','/maps',token=token[:-8]+'badtoken'))
 expect(409,call('DELETE','/maps/'+mid,token=token,headers={'If-Match':first['version']}))
 expect(204,call('DELETE','/maps/'+mid,token=token,headers={'If-Match':saved['version']}))
 expect(404,call('GET','/maps/'+mid,token=token))

 # The two maps were created before assigning a world or creating any place data.
 left,right=expect(200,call('GET','/maps',token=token))
 assert left['worldId'] is None and right['worldId'] is None
 worlds='/worlds'
 world=expect(201,call('POST',worlds,{'name':'جهان نخست'},token))
 other=expect(201,call('POST',worlds,{'name':'جهان دوم'},token))
 world_path=worlds+'/'+world['id']
 world=expect(200,call('PUT',world_path,{'name':'جهان آزمایشی','version':world['version']},token))
 assert world['name']=='جهان آزمایشی'
 expect(404,call('GET',world_path+'/places',token=b['accessToken']))
 expect(404,call('PUT','/maps/'+left['id']+'/world',{'worldId':world['id'],'version':left['version']},b['accessToken']))
 assign=lambda m,w: call('PUT','/maps/'+m['id']+'/world',{'worldId':w,'version':m['version']},token)
 left=expect(200,assign(left,world['id']))
 right=expect(200,assign(right,other['id']))
 places=world_path+'/places'
 label=scene['labels'][0]
 left_feature={'mapId':left['id'],'kind':'labels','id':label['id']}
 right_feature={**left_feature,'mapId':right['id']}
 place_write={'name':'بندر سپید','aliases':['كيان'],'kind':'settlement','notes':'چراغ خاموش است.'}
 expect(409,call('POST',places,{**place_write,'feature':right_feature},token))
 expect(409,call('POST',places,{**place_write,'feature':{**left_feature,'id':'missing'}},token))
 assert expect(200,call('GET',places,token=token))==[]
 entry=expect(201,call('POST',places,{**place_write,'feature':left_feature},token))
 place=places+'/'+entry['id']
 links=place+'/links'
 assert expect(200,call('GET',places,token=token))[0]['aliases']==['كيان']
 expect(404,call('POST',links,left_feature,b['accessToken']))
 expect(409,call('POST',links,right_feature,token))
 right=expect(200,assign(right,world['id']))
 expect(204,call('POST',links,right_feature,token))
 expect(204,call('POST',links,right_feature,token))
 expect(409,call('POST',places,{**place_write,'feature':right_feature},token))
 expect(409,assign(right,other['id']))
 details=expect(200,call('GET',place,token=token))
 assert len(details['links'])==2 and all(link['available'] for link in details['links'])
 expect(200,call('PUT',place,{**place_write,'notes':'یادداشت تازه','version':details['version']},token))
 expect(409,call('PUT',place,{**place_write,'version':details['version']},token))
 renamed={**scene,'labels':[{**label,'text':'نام تازه','x':label['x']+1},*scene['labels'][1:]]}
 left_path='/maps/'+left['id']
 left=expect(200,call('PUT',left_path,{**write,'mapJson':json.dumps(renamed),'version':left['version']},token))
 removed={**scene,'labels':scene['labels'][1:]}
 left=expect(200,call('PUT',left_path,{**write,'mapJson':json.dumps(removed),'version':left['version']},token))
 details=expect(200,call('GET',place,token=token))
 assert next(link for link in details['links'] if link['mapId']==left['id'])['available'] is False
 left=expect(200,call('PUT',left_path,{**write,'mapJson':json.dumps(renamed),'version':left['version']},token))
 details=expect(200,call('GET',place,token=token))
 assert all(link['available'] for link in details['links'])
 copied=expect(201,call('POST','/maps',{**write,'copyFromMapId':left['id']},token))
 assert copied['worldId']==world['id']
 assert expect(200,call('GET','/maps/'+copied['id']+'/place-links',token=token))==[]
 expect(204,call('DELETE',left_path,token=token,headers={'If-Match':left['version']}))
 details=expect(200,call('GET',place,token=token))
 assert details['notes']=='یادداشت تازه' and len(details['links'])==1
 expect(204,call('DELETE',links+'/'+details['links'][0]['id'],token=token))
 expect(200,assign(right,other['id']))
 expect(404,call('POST','/maps',{**write,'worldId':world['id']},b['accessToken']))
 new_map=expect(201,call('POST','/maps',{**write,'worldId':world['id']},token))
 assert new_map['worldId']==world['id']
 marker_path=place+'/markers'
 marker={'mapId':new_map['id'],'id':str(uuid.uuid4()),'x':180,'y':200,'version':new_map['version']}
 expect(404,call('POST',marker_path,marker,b['accessToken']))
 expect(404,call('POST',marker_path,{**marker,'mapId':right['id']},token))
 expect(400,call('POST',marker_path,{**marker,'x':-1},token))
 expect(409,call('POST',marker_path,{**marker,'version':first['version']},token))
 marked=expect(200,call('POST',marker_path,marker,token))
 label=next(item for item in json.loads(marked['mapJson'])['labels'] if item['id']==marker['id'])
 assert label['text']==place_write['name'] and (label['x'],label['y'])==(180,200)
 assert expect(200,call('POST',marker_path,marker,token))['version']==marked['version']
 details=expect(200,call('GET',place,token=token))
 assert len(details['links'])==1 and details['links'][0]['featureId']==marker['id']

 characters=world_path+'/characters'
 factions=world_path+'/factions'
 place_id=entry['id']
 faction_write={'name':'نگهبانان سپید','aliases':['پاسبانان'],'summary':'نگهبانی بندر',
                'notes':'سازمان بندر','locationId':place_id}
 expect(401,call('GET',characters))
 expect(404,call('GET',factions,token=b['accessToken']))
 faction=expect(201,call('POST',factions,faction_write,token))
 guild=expect(201,call('POST',factions,{'name':'انجمن دریانوردان'},token))
 outsider=expect(201,call('POST',worlds+'/'+other['id']+'/factions',{'name':'گروه دیگر'},token))
 foreign_place=expect(201,call('POST',worlds+'/'+other['id']+'/places',{'name':'شهر دیگر','kind':'settlement'},token))
 group_path=factions+'/'+faction['id']
 guild_path=factions+'/'+guild['id']
 memberships=[{'factionId':faction['id'],'role':'دیده‌بان'},{'factionId':guild['id'],'role':'ناخدا'}]
 character_write={'name':'آذر','aliases':['كيان'],'summary':'دریانورد','notes':'زادهٔ بندر',
                  'locationId':place_id,'memberships':memberships}
 expect(400,call('POST',characters,{**character_write,'locationId':foreign_place['id']},token))
 expect(400,call('POST',characters,{**character_write,'memberships':[{'factionId':outsider['id']}]},token))
 expect(400,call('POST',characters,{**character_write,'memberships':memberships+[memberships[0]]},token))
 expect(400,call('POST',characters,{**character_write,'memberships':[None]},token))
 assert expect(200,call('GET',characters,token=token))==[]
 character_id=expect(201,call('POST',characters,character_write,token))['id']
 character_path=characters+'/'+character_id
 expect(404,call('GET',character_path,token=b['accessToken']))
 expect(404,call('GET',worlds+'/'+other['id']+'/characters/'+character_id,token=token))
 profile=expect(200,call('GET',character_path,token=token))
 assert profile['location']['id']==place_id and profile['aliases']==['كيان']
 assert {item['role'] for item in profile['memberships']}=={'دیده‌بان','ناخدا'}
 dashboard_path=world_path+'/dashboard'
 expect(401,call('GET',dashboard_path))
 expect(404,call('GET',dashboard_path,token=b['accessToken']))
 dashboard=expect(200,call('GET',dashboard_path,token=token))
 assert dashboard['counts']=={'maps':2,'places':1,'characters':1,'factions':2}
 assert dashboard['connections']=={'mappedPlaces':1,'charactersWithHome':1,'factionsWithBase':1,'memberships':2,'relations':0}
 assert {m['id'] for m in dashboard['maps']}=={new_map['id'],copied['id']}
 assert dashboard['places'][0]['id']==place_id and dashboard['characters'][0]['id']==character_id
 assert next(w for w in expect(200,call('GET','/worlds',token=token)) if w['id']==world['id'])['counts']==dashboard['counts']
 guard=expect(200,call('GET',group_path,token=token))
 assert guard['location']['id']==place_id and guard['members']==[{'id':character_id,'name':'آذر','role':'دیده‌بان'}]
 expect(204,call('PUT',group_path,{**faction_write,'name':'نگهبانان بندر','version':guard['version']},token))
 expect(409,call('PUT',group_path,{**faction_write,'version':guard['version']},token))
 place_lore=expect(200,call('GET',place,token=token))
 assert place_lore['characters']==[{'id':character_id,'name':'آذر'}]
 assert place_lore['factions']==[{'id':faction['id'],'name':'نگهبانان بندر'}]
 updated_memberships=[{**memberships[0],'role':'فرمانده'},memberships[1]]
 expect(204,call('PUT',character_path,{**character_write,'memberships':updated_memberships,'version':profile['version']},token))
 expect(409,call('PUT',character_path,{**character_write,'version':profile['version']},token))
 profile=expect(200,call('GET',character_path,token=token))
 assert next(item for item in profile['memberships'] if item['id']==faction['id'])['role']=='فرمانده'
 guild_details=expect(200,call('GET',guild_path,token=token))
 expect(404,call('DELETE',guild_path,token=b['accessToken'],headers={'If-Match':guild_details['version']}))
 expect(204,call('DELETE',guild_path,token=token,headers={'If-Match':guild_details['version']}))
 expect(409,call('PUT',character_path,{**character_write,'version':profile['version']},token))
 profile=expect(200,call('GET',character_path,token=token))
 assert [item['id'] for item in profile['memberships']]==[faction['id']]

 expect(204,call('DELETE',place,token=token,headers={'If-Match':details['version']}))
 expect(404,call('GET',place,token=token))
 expect(409,call('DELETE',character_path,token=token,headers={'If-Match':profile['version']}))
 profile=expect(200,call('GET',character_path,token=token))
 guard=expect(200,call('GET',group_path,token=token))
 assert profile['location'] is None and guard['location'] is None
 assert guard['members'][0]['id']==character_id
 expect(204,call('DELETE',character_path,token=token,headers={'If-Match':profile['version']}))
 assert expect(200,call('GET',group_path,token=token))['members']==[]
 print('PASS: authentication, ownership isolation, concurrent map quota, CRUD, stale writes, export limits, active/expired plans, deletion.')
 print('PASS: world assignment and map creation, place CRUD, existing links and markers, ownership, stale edits, missing/restored features, map copy and deletion.')
 print('PASS: character and faction CRUD, bidirectional links, ownership, cross-world rejection, stale writes, and relationship cleanup.')
finally:
 for raw_id in users:
  uid=str(uuid.UUID(raw_id))
  sql(f"""DELETE FROM ExportLogs WHERE UserId='{uid}';
DELETE FROM Maps WHERE UserId='{uid}';
DELETE FROM Characters WHERE WorldId IN (SELECT Id FROM Worlds WHERE UserId='{uid}');
DELETE FROM Factions WHERE WorldId IN (SELECT Id FROM Worlds WHERE UserId='{uid}');
DELETE FROM Places WHERE WorldId IN (SELECT Id FROM Worlds WHERE UserId='{uid}');
DELETE FROM Worlds WHERE UserId='{uid}';
DELETE FROM UserSubscriptions WHERE UserId='{uid}';
DELETE FROM Users WHERE Id='{uid}';""")
 print('Isolated integration fixtures removed.')
