import argparse,http.cookiejar,json,re,urllib.request,urllib.error
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('--checkout',nargs='+',required=True);a=p.parse_args();jar=http.cookiejar.CookieJar();op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar));sessions=[]
for checkout in a.checkout:
 r=Path(checkout);s=(r/'.site/access.txt').read_text();base=re.search(r'后台：(http://[^\s]+?)/admin',s).group(1);credentials={k:re.search(v,s).group(1).strip() for k,v in {'email':r'邮箱：(.+)','password':r'初始密码：(.+)'}.items()}
 login=urllib.request.Request(base+'/api/users/login',data=json.dumps(credentials).encode(),headers={'Content-Type':'application/json','Origin':base},method='POST')
 with op.open(login,timeout=15) as response:assert response.status==200;response.read()
 with op.open(base+'/api/users/me',timeout=15) as response:body=json.load(response)
 assert body.get('user',{}),'Password accepted, but ordinary HTTP browser request immediately loses its session'
 sessions.append((base,credentials['email']))
for base,email in sessions:
 # Recheck earlier instances after all logins, in the SAME browser cookie jar.
 with op.open(base+'/api/users/me',timeout=15) as response:body=json.load(response)
 assert (body.get('user') or {}).get('email')==email,'Logging into the other admin instance overwrote this session'
 with op.open(base+'/admin',timeout=20) as response:
  html=response.read().decode();assert 'NEXT_REDIRECT;replace;/admin/login' not in html,'Authenticated admin redirects back to login'
 for headers in [{'Origin':'https://attacker.invalid'},{'Origin':'null'},{'Sec-Fetch-Site':'cross-site'}]:
  with op.open(urllib.request.Request(base+'/api/users/me',headers=headers),timeout=15) as response:body=json.load(response)
  assert not body.get('user'),'Explicit foreign-site context authenticated'
 for context in [{'Origin':'https://attacker.invalid'},{}]:
  request=urllib.request.Request(base+'/api/users',data=b'{}',headers={'Content-Type':'application/json',**context},method='POST')
  try:op.open(request,timeout=15);raise AssertionError('Untrusted-origin write accepted')
  except urllib.error.HTTPError as e:assert e.code in (401,403),('Untrusted write reached authenticated validation',e.code)
print('PASS: '+str(len(sessions))+' HTTP admin sessions remain authenticated in one cookie jar; admin pages stay open; foreign contexts and writes denied')
