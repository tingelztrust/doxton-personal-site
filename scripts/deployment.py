# Compose/nginx generation. Installation state is private.
from pathlib import Path
NGINX='nginx:1.28.0-alpine'
POSTGRES='postgres:17.6-alpine'
CADDY='caddy:2.11.2-alpine'
def common(image):return {'image':image,'restart':'unless-stopped','init':True,'logging':{'driver':'json-file','options':{'max-size':'5m','max-file':'2'}}}
def with_tls(compose,root):
    compose['services']['nginx'].pop('ports',None)
    compose['services']['tls']={**common(CADDY),'ports':['80:80','443:443'],
        'volumes':[root+'/Caddyfile:/etc/caddy/Caddyfile:ro','tls-data:/data','tls-config:/config'],
        'depends_on':['nginx']}
    compose['volumes']={'tls-data':{},'tls-config':{}}
    return compose
def caddy_config(domain):
    return f'''{{
    admin off
}}
{domain} {{
    reverse_proxy nginx:80 {{
        header_up X-Real-IP {{remote_host}}
    }}
}}
'''
def make_compose(root,c):
    root=str(Path(root).resolve());data=root+'/data'
    svc={
      'postgres':{**common(POSTGRES),'environment':{'POSTGRES_DB':'site','POSTGRES_USER':'site','POSTGRES_PASSWORD':'${DB_PASSWORD}'},'volumes':[data+'/postgres:/var/lib/postgresql/data'],'healthcheck':{'test':['CMD-SHELL','pg_isready -h 127.0.0.1 -U site -d site'],'interval':'5s','timeout':'3s','retries':20}},
      'cms':{**common(c['image']),'working_dir':'/app/apps/cms','command':['npm','run','start'],'environment':{'DATABASE_URL':'postgres://site:${DB_PASSWORD}@postgres:5432/site','PAYLOAD_SECRET':'${PAYLOAD_SECRET}','GUESTBOOK_INTERNAL_KEY':'${GUESTBOOK_INTERNAL_KEY}','GUESTBOOK_MODERATION_MODE':'manual','SITE_ORIGIN':c['origin'],'PAYLOAD_PUBLIC_URL':c['admin_url'],'ASTRO_PUBLISHER_URL':'http://publisher:4331','NODE_OPTIONS':'--max-old-space-size=1536'},'volumes':[data+'/media:/app/apps/cms/media'],'depends_on':{'postgres':{'condition':'service_healthy'}},'healthcheck':{'test':['CMD','node','-e',"fetch('http://127.0.0.1:3000/api/globals/site-settings').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"],'interval':'10s','timeout':'5s','retries':30,'start_period':'30s'}},
      'publisher':{**common(c['image']),'command':['python3','/app/services/publisher/worker.py'],'environment':{'DEPLOY_MODE':c['mode'],'PAYLOAD_URL':'http://cms:3000','PUBLIC_SITE_URL':c['origin'],'STATE_DIR':'/state'},'volumes':[data+'/publish:/state'],'depends_on':{'cms':{'condition':'service_healthy'}}},
      'runtime':{**common(c['image']),'command':['node','/app/services/runtime/server.mjs'],'environment':{'PAYLOAD_URL':'http://cms:3000','HOST':'0.0.0.0','PORT':'4322','BRIDGE_KEY':'${BRIDGE_KEY}','GUESTBOOK_INTERNAL_KEY':'${GUESTBOOK_INTERNAL_KEY}','DIST_DIR':'/state/site/current'},'volumes':[data+'/publish:/state:ro'],'depends_on':{'cms':{'condition':'service_healthy'}}}
    }
    if c['mode']=='single':
        svc['nginx']={**common(NGINX),'ports':[f"{c['bind']}:{c['port']}:80"],'volumes':[root+'/nginx.conf:/etc/nginx/conf.d/default.conf:ro',data+'/publish/site:/srv/site:ro'],'depends_on':['runtime','cms']}
    else:
        svc['nginx']={**common(NGINX),'ports':[f"{c['bind']}:{c['port']}:80"],'volumes':[root+'/nginx.conf:/etc/nginx/conf.d/default.conf:ro',data+'/publish/site:/srv/site:ro'],'depends_on':['runtime','cms']}
        svc['runtime']['ports']=[f"{c['bridge_bind']}:{c['bridge_port']}:4322"]
        svc['publisher']['environment']['EDGE_TARGET']=c['edge_target']
        svc['publisher']['volumes']+=[root+'/edge_key:/run/secrets/edge_key:ro',root+'/edge_known_hosts:/run/secrets/edge_known_hosts:ro']
    result={'name':c['project'],'services':svc}
    return with_tls(result,root) if c['mode']=='single' and c.get('public_domain') else result
def edge_compose(root,port,bind,project,domain=None):
    root=str(Path(root).resolve())
    result={'name':project,'services':{'nginx':{**common(NGINX),'ports':[f'{bind}:{port}:80'],'volumes':[root+'/nginx.conf:/etc/nginx/conf.d/default.conf:ro',root+'/site:/srv/site:ro']}}}
    return with_tls(result,root) if domain else result
def nginx_config(upstream,key,cms=False,https=False):
    text='''server {
 listen 80; server_name _;
 resolver 127.0.0.11 valid=10s ipv6=off;
 set $site_backend "UPSTREAM";
 set $cms_backend "cms:3000";
 server_tokens off; charset utf-8; absolute_redirect off;
 root /srv/site/current; index index.html;
 client_max_body_size 256m;
 access_log off;
 add_header X-Content-Type-Options nosniff always;
 add_header Referrer-Policy strict-origin-when-cross-origin always;
 location ~ /\\. { deny all; }
 location ~ ^/api/site/(config|visitor|visitor-location|music|music-recommendations|guestbook|poem|media/[^/]+)$ {
  proxy_pass http://$site_backend;
  proxy_http_version 1.1;
  proxy_set_header Host $http_host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header X-Forwarded-For "";
  proxy_set_header X-Site-Bridge-Key "BRIDGEKEY";
  proxy_read_timeout 45s;
  proxy_buffering off;
 }
 location /api/site/ { return 404; }
'''.replace('UPSTREAM',upstream).replace('BRIDGEKEY',key)
    if cms:
        text+=''' location /admin { proxy_pass http://$cms_backend; proxy_set_header Host $http_host; proxy_set_header X-Forwarded-Proto $scheme; proxy_read_timeout 60s; }
 location /api/ { proxy_pass http://$cms_backend; proxy_set_header Host $http_host; proxy_set_header X-Forwarded-Proto $scheme; proxy_read_timeout 60s; }
 location /_next/ { proxy_pass http://$cms_backend; proxy_set_header Host $http_host; }
'''
    else:text+=' location /admin { return 404; }\n location /api/ { return 404; }\n location /_next/ { return 404; }\n'
    text+=''' location /_astro/ { try_files $uri =404; add_header Cache-Control "public, max-age=31536000, immutable"; }
 location / { try_files $uri/index.html $uri $uri.html =404; add_header Cache-Control "public, max-age=0, must-revalidate"; }
}
'''
    if cms:
        # Only safe originless requests receive a local origin; preserve foreign Origin.
        text = 'map "$request_method:$http_origin:$http_sec_fetch_site" $cms_auth_origin {\n default $http_origin;\n "~^(GET|HEAD)::(same-origin|same-site|none)?$" "$scheme://$http_host";\n}\n' + text
        text = text.replace('proxy_pass http://$cms_backend;', 'proxy_pass http://$cms_backend; proxy_set_header Origin $cms_auth_origin;')
    if https:
        # This Nginx has no host port; its only public ingress is the TLS container.
        text=text.replace('$scheme','https').replace('X-Real-IP $remote_addr','X-Real-IP $http_x_real_ip')
    return text
