"""Create-only DNS helpers for the optional public IPv4 setup; no credentials on disk."""
import base64
import hashlib
import hmac
import ipaddress
import json
import re
import time
import urllib.error
import urllib.request
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import quote, urlencode, urlsplit

ALI = 'https://alidns.aliyuncs.com/'
HUAWEI = 'https://dns.cn-north-4.myhuaweicloud.com'
CLOUDFLARE = 'https://api.cloudflare.com/client/v4'
TENCENT = 'https://dnspod.tencentcloudapi.com/'
TTL = 600


@dataclass(frozen=True)
class Record:
    kind: str
    value: str
    direct: bool = True


def domain_name(value):
    raw = value.strip(' \t').removesuffix('.')
    try:
        name = raw.encode('idna').decode('ascii').lower()
    except UnicodeError as exc:
        raise ValueError('请输入网站域名，例如 blog.example.com。') from exc
    labels = name.split('.')
    if (len(name) > 253 or len(labels) < 2 or labels[-1].isdigit()
            or not all(re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', part) for part in labels)):
        raise ValueError('只填写网站域名，例如 blog.example.com，不要填网址、端口或泛域名。')
    return name


def public_ipv4(value):
    try:
        address = ipaddress.IPv4Address(value.strip())
    except (AttributeError, ValueError) as exc:
        raise ValueError('公网模式需要填写访客能访问的服务器公网 IPv4。') from exc
    if not address.is_global or address.is_multicast or address.is_reserved or address.is_loopback or address.is_link_local:
        raise ValueError('公网模式不能填局域网或 Tailscale 地址。请填服务器公网 IPv4。')
    return str(address)


def needs_record(records, ip):
    matches = [r for r in records if r.kind in ('A', 'AAAA', 'CNAME')]
    if any(r.kind != 'A' or r.value != ip or not r.direct for r in matches):
        raise ValueError('这个网站域名已有不同、暂停或代理的 A / AAAA / CNAME 记录。安装器不会覆盖；请换个子域名，或在 DNS 后台自己检查。')
    return not matches


def ensure_record(lookup, create, ip, sleep=time.sleep):
    if not needs_record(lookup(), ip):
        return False
    create(ip)
    for step in range(5):
        if step:
            sleep(3)
        if not needs_record(lookup(), ip):
            return True
    raise RuntimeError('DNS 服务已收到新增请求，但还没查到生效的记录。请到域名控制台核对，再重新运行向导。')


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


API = urllib.request.build_opener(NoRedirect())


def exchange(url, *, query=None, headers=None, data=None, raw=None, method=None):
    headers = {'Accept': 'application/json', **(headers or {})}
    body = raw
    if data is not None:
        body = json.dumps(data, separators=(',', ':')).encode()
        headers['Content-Type'] = 'application/json'

    if query:
        url += '?' + urlencode(sorted(query.items()), quote_via=quote, safe='~')
    try:
        with API.open(urllib.request.Request(url, body, headers, method=method), timeout=15) as response:
            result = json.loads(response.read(2 * 1024 * 1024))
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f'DNS 服务返回 HTTP {exc.code}。请检查凭据、域名托管和权限；未打印服务返回的敏感信息。') from None
    except (OSError, ValueError) as exc:
        raise RuntimeError('无法读取 DNS 服务的响应。请检查服务器能否连到该域名商，再重试。') from None
    if not isinstance(result, dict) or result.get('success') is False or result.get('Code') or result.get('error_code'):
        raise RuntimeError('DNS 服务未接受请求。请检查凭据是否过期、记录是否存在以及权限是否足够。')
    return result


def encode(value):
    return quote(str(value), safe='~')


def aliyun_call(action, params, key, secret):
    form = {'Action':action, 'Version':'2015-01-09', 'Format':'JSON', 'AccessKeyId':key,
            'SignatureMethod':'HMAC-SHA1', 'SignatureVersion':'1.0', 'SignatureNonce':str(uuid.uuid4()),
            'Timestamp':datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), **params}
    canonical = '&'.join(f'{encode(k)}={encode(v)}' for k, v in sorted(form.items()))
    text = 'POST&%2F&' + encode(canonical)
    form['Signature'] = base64.b64encode(hmac.digest((secret+'&').encode(), text.encode(), 'sha1')).decode()
    # AliDNS RPC marks these operation fields as query parameters even for POST.
    return exchange(ALI, query=form, raw=b'', method='POST')


def huawei_signature(method, url, query, headers, body, key, secret):
    path = urlsplit(url).path.rstrip('/') + '/'
    query_text = urlencode(sorted(query.items()), quote_via=quote, safe='~')
    names = sorted(name.lower() for name in headers)
    canonical_headers = ''.join(f'{name.lower()}:{str(value).strip()}\n' for name, value in sorted(headers.items(), key=lambda kv: kv[0].lower()))
    names = ';'.join(names)
    canonical = '\n'.join((method, quote(path, safe='/~'), query_text, canonical_headers, names,
                           hashlib.sha256(body).hexdigest()))
    signature = hmac.digest(secret.encode(), ('SDK-HMAC-SHA256\n' + headers['X-Sdk-Date'] + '\n' +
                                              hashlib.sha256(canonical.encode()).hexdigest()).encode(), 'sha256').hex()
    return f'SDK-HMAC-SHA256 Access={key}, SignedHeaders={names}, Signature={signature}'


def huawei_call(path, query, data, credentials, token=False):
    url = HUAWEI + path
    if token:
        return exchange(url, query=query, data=data, headers={'X-Auth-Token':credentials[0]})
    key, secret, project = credentials
    headers = {'Host':urlsplit(url).netloc, 'X-Sdk-Date':datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}
    if project:
        headers['X-Project-Id'] = project
    body = json.dumps(data, separators=(',', ':')).encode() if data is not None else None
    if body is not None:
        headers['Content-Type'] = 'application/json'
    headers['Authorization'] = huawei_signature('POST' if body is not None else 'GET', url, query, headers, body or b'', key, secret)
    return exchange(url, query=query, raw=body, headers=headers)


TENCENT_ERRORS = (
    ('AuthFailure.TokenFailure', 'Token 无效或已过期'),
    ('AuthFailure', 'SecretId 或 SecretKey 不被接受'),
    ('UnauthorizedOperation', '这对密钥没有该域名的解析权限'),
    ('InvalidParameter.DomainNotExist', '域名不在这个腾讯云账号的 DNSPod 里'),
    ('ResourceNotFound.NoDataOfDomain', '域名不在这个腾讯云账号的 DNSPod 里'),
    ('LimitExceeded', '腾讯云限制了请求频率'),
    ('FailedOperation', '腾讯云侧操作失败'),
)


def tencent_call(action, params, secret_id, secret_key):
    host = 'dnspod.tencentcloudapi.com'
    content_type = 'application/json; charset=utf-8'
    timestamp = str(int(time.time()))
    date = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    body = json.dumps(params, separators=(',', ':')).encode()
    canonical = '\n'.join(('POST', '/', '', f'content-type:{content_type}\nhost:{host}\n',
                           'content-type;host', hashlib.sha256(body).hexdigest()))
    scope = f'{date}/dnspod/tc3_request'
    string_to_sign = '\n'.join(('TC3-HMAC-SHA256', timestamp, scope, hashlib.sha256(canonical.encode()).hexdigest()))
    key = hmac.digest(hmac.digest(hmac.digest(('TC3'+secret_key).encode(), date.encode(), 'sha256'), b'dnspod', 'sha256'), b'tc3_request', 'sha256')
    signature = hmac.digest(key, string_to_sign.encode(), 'sha256').hex()
    result = exchange(TENCENT, raw=body, method='POST', headers={
        'Content-Type': content_type, 'Host': host, 'X-TC-Action': action, 'X-TC-Timestamp': timestamp,
        'X-TC-Version': '2021-03-23',
        'Authorization': f'TC3-HMAC-SHA256 Credential={secret_id}/{scope}, SignedHeaders=content-type;host, Signature={signature}'})
    response = result.get('Response') if isinstance(result, dict) else None
    error = response.get('Error') if isinstance(response, dict) else None
    if not isinstance(response, dict) or error:
        code = str(error.get('Code', '')) if isinstance(error, dict) else ''
        hint = next((text for start, text in TENCENT_ERRORS if code.startswith(start)), '请检查密钥、域名和权限')
        raise RuntimeError(f'腾讯云 DNSPod 未完成请求（{code or "无有效响应"}）。{hint}；也可以改为手动添加记录。')
    return response


def checked_zone(zones, root, dot, healthy):
    matching = [z for z in zones if z['name'] == root + dot and z.get('status') == healthy]
    if len(matching) != 1 or not re.fullmatch(r'[a-fA-F0-9-]{8,80}', matching[0]['id']):
        raise ValueError('该账户下找不到已启用的托管域名。请到 DNS 控制台检查根域名和凭据授权。')
    return matching[0]['id']


def provider(method, root, domain, *credentials):
    if domain != root and not domain.endswith('.'+root):
        raise ValueError('网站域名必须是托管域名本身或它的子域名。')
    if method == 'tencent':
        rr = '@' if domain == root else domain[:-(len(root)+1)]
        def read():
            records = []
            for offset in range(0, 9000, 3000):
                result = tencent_call('DescribeRecordList', {'Domain':root, 'SubDomain':rr, 'Offset':offset,
                                                             'Limit':3000, 'ErrorOnEmpty':'no'}, *credentials)
                rows = result.get('RecordList') or []
                records.extend(Record(r['Type'], r['Value'].rstrip('.'), r.get('Status') == 'ENABLE')
                               for r in rows if r.get('Name', '').lower() in (rr, root) and r.get('Line', '默认') == '默认')
                if len(rows) < 3000:
                    return records
            raise RuntimeError('同名 DNS 记录过多，请改为手动解析。')
        return read, lambda ip: tencent_call('CreateRecord', {'Domain':root, 'RecordType':'A', 'RecordLine':'默认',
                                                              'Value':ip, 'SubDomain':rr, 'TTL':TTL}, *credentials)
    if method == 'aliyun':
        rr = '@' if domain == root else domain[:-(len(root)+1)]
        def read():
            records = []
            for page in range(1, 21):
                result = aliyun_call('DescribeDomainRecords', {'DomainName':root, 'RRKeyWord':rr,
                                     'PageNumber':page, 'PageSize':100}, *credentials)
                items = result['DomainRecords']['Record']
                records.extend(Record(r['Type'], r['Value'], r.get('Status') == 'ENABLE') for r in items if r['RR'].lower() == rr)
                if page*100 >= int(result['TotalCount']):
                    return records
            raise RuntimeError('同名 DNS 记录过多，请改为手动解析。')
        def write(ip):
            aliyun_call('AddDomainRecord', {'DomainName':root, 'RR':rr, 'Type':'A', 'Value':ip, 'TTL':TTL}, *credentials)
        return read, write
    if method == 'cloudflare':
        headers = {'Authorization':f'Bearer {credentials[0]}'}
        zone = checked_zone(exchange(CLOUDFLARE+'/zones', query={'name':root}, headers=headers)['result'], root, '', 'active')
        url = f'{CLOUDFLARE}/zones/{zone}/dns_records'
        def read():
            records = []
            for page in range(1, 21):
                result = exchange(url, query={'name':domain, 'per_page':100, 'page':page}, headers=headers)
                records.extend(Record(r['type'], r['content'], not r.get('proxied')) for r in result['result'] if r['name'] == domain)
                if page >= max(1, result.get('result_info', {}).get('total_pages', 1)):
                    return records
            raise RuntimeError('同名 DNS 记录过多，请改为手动解析。')
        return read, lambda ip: exchange(url, headers=headers, data={'type':'A','name':domain,'content':ip,'ttl':TTL,'proxied':False})
    if method in ('huawei', 'huaweitoken'):
        def call(path, query=None, data=None):
            return huawei_call(path, query or {}, data, credentials, method == 'huaweitoken')
        zone = checked_zone(call('/v2/zones', {'type':'public', 'name':root+'.','search_mode':'equal'})['zones'], root, '.', 'ACTIVE')
        path = f'/v2/zones/{zone}/recordsets'
        def read():
            records = []
            for offset in range(0, 2000, 100):
                result = call(path, {'name':domain+'.', 'search_mode':'equal', 'limit':100, 'offset':offset})
                rows = result['recordsets']
                records.extend(Record(r['type'], value, r.get('status') == 'ACTIVE') for r in rows if r['name'] == domain+'.' for value in r['records'])
                if len(rows) < 100 or offset+len(rows) >= result.get('metadata', {}).get('total_count', 2000):
                    return records
            raise RuntimeError('同名 DNS 记录过多，请改为手动解析。')
        return read, lambda ip: call(path, data={'type':'A','name':domain+'.','records':[ip],'ttl':TTL})
    raise ValueError('未知 DNS 服务。')
