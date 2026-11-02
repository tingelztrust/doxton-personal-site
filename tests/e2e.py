#!/usr/bin/env python3
# Test records are synthetic, explicitly marked, and tracked for cleanup.
import http.cookies
import argparse,datetime,io,json,math,struct,time,urllib.request,urllib.error,uuid,wave
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('action',choices=['seed','assert','cleanup']);p.add_argument('--checkout',default='.');p.add_argument('--manifest');a=p.parse_args();root=Path(a.checkout).resolve();state=root/'.site';cfg=json.loads((state/'settings.json').read_text());origin=cfg['origin'];cms=cfg['admin_url'];manifest=Path(a.manifest) if a.manifest else state/'e2e-manifest.json'
access=dict(x.split('：',1) for x in (state/'access.txt').read_text().splitlines() if '：' in x);token=None;session_cookie=None

def request(path,method='GET',data=None,auth=False,base=None,headers=None):
 h={'Accept':'application/json',**(headers or {})}
 if auth:h['Authorization']='JWT '+token
 if data is not None and not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False).encode();h['Content-Type']='application/json'
 req=urllib.request.Request((base or cms)+path,data=data,headers=h,method=method)
 try:
  with urllib.request.urlopen(req,timeout=45) as r:return r.status,r.read(),r.headers
 except urllib.error.HTTPError as r:return r.code,r.read(),r.headers

def api(path,method='GET',data=None,auth=False):
 code,body,_=request(path,method,data,auth)
 if code not in [200,201]:raise RuntimeError(f'{method} {path} returned {code}: '+body.decode(errors='replace')[:900])
 return json.loads(body)
def login():
 global token,session_cookie
 code,body,headers=request('/api/users/login','POST',{'email':access['邮箱'],'password':access['初始密码']});assert code==200
 d=json.loads(body);token=d['token'];cookies=http.cookies.SimpleCookie();cookies.load(headers.get('Set-Cookie',''));session_cookie=next(k+'='+v.value for k,v in cookies.items() if k.endswith('-token'))
def save(m):manifest.write_text(json.dumps(m,ensure_ascii=False,indent=2));manifest.chmod(0o600)
def wait_text(path,text,present=True):
 deadline=time.monotonic()+240
 while time.monotonic()<deadline:
  code,body,_=request(path,base=origin)
  if code==200 and ((text.encode() in body)==present):return
  time.sleep(3)
 raise RuntimeError(f'Static publication not verified for {path}; present={present}')
def lexical(text):return {'root':{'type':'root','version':1,'format':'','indent':0,'direction':None,'children':[{'type':'paragraph','version':1,'format':'','indent':0,'direction':None,'textFormat':0,'textStyle':'','children':[{'type':'text','version':1,'text':text,'format':0,'detail':0,'mode':'normal','style':''}]}]}}
def create(m,collection,data):
 d=api('/api/'+collection,'POST',data,True)['doc'];m['records'].append([collection,d['id']]);save(m);return d
login()
if a.action=='seed':
 if manifest.exists():raise SystemExit('Tracked test data already exists; clean it or use assert')
 assert api('/api/categories')['totalDocs']==0,'Default categories must be empty'
 for path in ['/','/posts/recent','/posts/featured','/moments','/music','/guestbook']:
  code,body,_=request(path,base=origin);assert code==200,(path,code)
 for path in ['/projects','/features','/me','/albums','/posts/tech','/posts/essays']:
  assert request(path,base=origin)[0]==404,path
 if cfg['mode']=='split':
  for path in ['/admin','/api/users','/api/posts','/api/globals/site-settings']:
   assert request(path,base=origin)[0]==404,path
 settings=api('/api/globals/site-settings')
 code,body,_=request('/api/globals/site-settings','POST',{'brand':settings['brand']},headers={'Cookie':session_cookie,'Origin':cms})
 assert code==200,('Same-origin browser cookie authentication failed',code,body.decode(errors='replace')[:500])
 code,_,_=request('/api/globals/site-settings','POST',{'brand':settings['brand']},headers={'Cookie':session_cookie,'Origin':'https://attacker.invalid'})
 assert code in [401,403],('Cross-origin cookie write accepted',code)
 assert request('/api/users')[0] in [401,403], 'Anonymous administrator collection leaked'
 m={'records':[],'marker':'RC-TEST-'+uuid.uuid4().hex[:8],'navigation':settings.get('navigation',[])};save(m);mark=m['marker']
 post=create(m,'posts',{'title':mark,'slug':'release-test-'+mark.lower(),'content':lexical('这是可清理的部署验收文章。'),'_status':'draft','featured':True});m['post_slug']=post['slug'];save(m)
 assert all(d['id']!=post['id'] for d in api('/api/posts')['docs']),'Draft leaked'
 api('/api/posts/'+str(post['id']),'PATCH',{'_status':'published'},True)
 scheduled=create(m,'posts',{'title':mark+' 预约','slug':'scheduled-'+mark.lower(),'content':lexical('预约发布验收，不使用假时钟。'),'_status':'published','publishedAt':(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(seconds=45)).isoformat()})
 assert all(d['id']!=scheduled['id'] for d in api('/api/posts')['docs']),'Future content leaked before publication time'
 moment=create(m,'moments',{'title':mark+' 动态','content':'这是一条可清理的部署验收动态。','_status':'published'})
 category=create(m,'categories',{'name':'验收分类','slug':'release-category'})
 api('/api/posts/'+str(post['id']),'PATCH',{'categories':[category['id']]},True)
 page=create(m,'pages',{'title':mark+' 独立页','slug':'release-page','content':lexical('无需代码，后台新建独立页面。'),'_status':'published'})
 custom=[{'label':'验收入口','target':'category','category':category['id']},{'label':'验收页面','target':'page','page':page['id']}]
 # Default menus retain their semantic targets, relation fields are generated by Payload.
 api('/api/globals/site-settings','POST',{'navigation':m['navigation']+custom},True)
 # Generate copyright-free audible audio rather than downloading anyone's music.
 audio=io.BytesIO()
 with wave.open(audio,'wb') as wav:
  wav.setnchannels(1);wav.setsampwidth(2);wav.setframerate(16000);wav.writeframes(b''.join(struct.pack('<h',int(2000*math.sin(2*math.pi*440*i/16000))) for i in range(16000*120)))
 boundary='SiteTest'+uuid.uuid4().hex;meta=json.dumps({'alt':mark+' 测试音频','visibility':'private'})
 multipart=(f'--{boundary}\r\nContent-Disposition: form-data; name="_payload"\r\n\r\n{meta}\r\n--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="release-test.wav"\r\nContent-Type: audio/wav\r\n\r\n').encode()+audio.getvalue()+f'\r\n--{boundary}--\r\n'.encode()
 code,body,_=request('/api/media','POST',multipart,True,headers={'Content-Type':'multipart/form-data; boundary='+boundary})
 if code!=201:raise RuntimeError('Media upload failed: '+str(code)+' '+body.decode(errors='replace')[:900])
 media=json.loads(body)['doc'];m['records'].append(['media',media['id']]);m['audio_path']='/api/site/media/'+urllib.parse.quote(media['filename']);save(m)
 assert request(m['audio_path'],base=origin)[0]==404,'Private audio leaked'
 api('/api/media/'+str(media['id']),'PATCH',{'visibility':'public'},True)
 track=create(m,'music',{'title':mark+' 测试音','artist':'本项目自动生成','audio':media['id'],'enabled':True,'public':True})
 code,body,_=request('/api/site/guestbook','POST',{'name':'部署验收','message':mark+' 留言审核测试'},base=origin,headers={'Origin':origin})
 assert code==202,(code,body.decode(errors='replace'));assert json.loads(body)['status']=='pending','Default moderation must be manual'
 assert not any(mark in x['message'] for x in api('/api/guestbook/public')['docs']),'Pending guestbook message leaked'
 guest=next(x for x in api('/api/guestbook',auth=True)['docs'] if mark in x['message']);m['records'].append(['guestbook',guest['id']]);save(m)
 api('/api/guestbook/'+str(guest['id']),'PATCH',{'status':'approved','pinned':True,'featured':True},True)
 docs=json.loads(request('/api/site/guestbook',base=origin)[1])['docs'];curated=next(x for x in docs if x['id']==guest['id']);assert curated.get('pinned') is True and curated.get('featured') is True
 api('/api/guestbook/'+str(guest['id']),'PATCH',{'status':'pending'},True)
 assert not any(x['id']==guest['id'] for x in json.loads(request('/api/site/guestbook',base=origin)[1])['docs']),'Unapproved pinned message leaked'
 api('/api/guestbook/'+str(guest['id']),'PATCH',{'status':'approved'},True)
 code,body,_=request('/api/site/music-recommendations','POST',{'content':mark+' 访客荐歌验收'},base=origin,headers={'Origin':origin});assert code==202,(code,body)
 assert json.loads(body)=={'received':True}
 rec=next(x for x in api('/api/music-recommendations',auth=True)['docs'] if mark in x['content']);m['records'].append(['music-recommendations',rec['id']]);save(m)
 assert request('/api/music-recommendations')[0] in [401,403],'Private recommendations leaked'
 assert request('/api/site/music-recommendations',base=origin)[0]==405
 code,_,_=request('/api/site/music-recommendations','POST',{'content':mark+' 重复发送'},base=origin,headers={'Origin':origin});assert code==429,'Persistent recommendation cooldown failed'
 assert request('/license',base=origin)[0]==200
 for path in ['/','/posts/recent','/moments','/guestbook','/music']:
  code,body,_=request(path,base=origin);assert code==200 and b'href="/license"' in body,(path,'License footer missing')
 print('PASS: pinned/featured moderation withdrawal, private recommendation persistence, anonymous denial, persistent cooldown and license entries')
 wait_text('/posts/featured',mark);wait_text('/posts/category/release-category',mark);wait_text('/pages/release-page',mark);wait_text('/', '验收入口');wait_text('/posts/recent',mark+' 预约')
 print('PASS: defaults, removed routes, drafts, article/category/page navigation, dynamic, private media and manual guestbook workflow')
if a.action in ['seed','assert']:
 m=json.loads(manifest.read_text());mark=m['marker'];wait_text('/posts/featured',mark)
 code,body,h=request(m['audio_path'],base=origin,headers={'Range':'bytes=0-15'});assert code==206,(code,dict(h));assert len(body)==16;assert h.get('Content-Range','').startswith('bytes 0-15/')
 assert request(m['audio_path'],'HEAD',base=origin)[0]==200
 code,body,_=request('/api/site/music',base=origin);tracks=json.loads(body)['tracks'];assert any(mark in x['title'] and x['src'] for x in tracks)
 code,body,_=request('/api/site/guestbook',base=origin);docs=json.loads(body)['docs'];assert any(mark in x['message'] for x in docs);assert all('ip' not in x and 'errorCode' not in x for x in docs)
 visitor=json.loads(request('/api/site/visitor',base=origin)[1]);assert visitor.get('ip') and visitor.get('geoStatus') in ['ok','internal','unknown','unconfigured']
 publisher=api('/api/publisher/status',auth=True);assert publisher.get('lastSuccess'),publisher
 print('PASS: persisted article, published music, actual HEAD/206 range, approved guestbook privacy, visitor identity and publisher status')
if a.action=='cleanup':
 m=json.loads(manifest.read_text());api('/api/globals/site-settings','POST',{'navigation':m['navigation']},True)
 for collection,id in sorted(m['records'],key=lambda x:1 if x[0]=='media' else 0):
  code,body,_=request(f'/api/{collection}/{id}','DELETE',auth=True)
  assert code in [200,204,404],(collection,id,code)
 wait_text('/posts/featured',m['marker'],False)
 manifest.rename(manifest.with_suffix('.cleaned.json'));print('PASS: all tracked acceptance records removed; default menus restored')
