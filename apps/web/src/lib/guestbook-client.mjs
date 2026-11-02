function text(document, tag, value, className='') {
  const node=document.createElement(tag);
  node.textContent=typeof value==='string'?value:'';
  node.className=className;
  return node;
}

const challengeLoads = new WeakMap();
function loadChallenge(document) {
  if(document.defaultView.turnstile)return Promise.resolve();
  if(challengeLoads.has(document))return challengeLoads.get(document);
  const promise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload=()=>{script.remove();resolve();};
    script.onerror=()=>{script.remove();challengeLoads.delete(document);reject(new Error('challenge_unavailable'));};
    document.head.append(script);
  });
  challengeLoads.set(document,promise);
  return promise;
}

export async function initGuestbookForm(form, fetcher=globalThis.fetch, {signal}={}) {
  if(signal?.aborted)return;
  const document=form.ownerDocument, window=document.defaultView;
  const status=form.querySelector('[data-guestbook-status]');
  const button=form.querySelector('button[type=submit]');
  let token='', ready=false, challenge=false, busy=false, widget;
  const onSubmit=async event=>{
    event.preventDefault();
    if(signal?.aborted||!ready||busy||(challenge&&!token)||!form.reportValidity())return;
    const data=new window.FormData(form);
    const name=String(data.get('name')||'').trim(),message=String(data.get('message')||'').trim();
    if(!name||name.length>40||!message||message.length>2000){status.textContent='请填写 1–40 字称呼和 1–2000 字留言。';return;}
    busy=true;button.disabled=true;status.textContent='正在提交与审核，请勿重复发送…';
    try {
      const response=await fetcher('/api/site/guestbook',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(45000),body:JSON.stringify({name,message,...(token?{token}:{})})});
      const result=await response.json();
      if(signal?.aborted)return;
      if(response.status===202&&result.received===true&&['approved','pending'].includes(result.status)) {
        status.textContent=result.status==='approved'?'留言已公开，谢谢你的回响。':'留言已收到，等待人工审核；无需重复发送。';
        form.reset();document.dispatchEvent(new window.Event('guestbook:refresh'));
      } else {
        status.textContent=({400:'请检查称呼、留言长度或验证状态。',403:'暂时无法提交，请刷新页面或联系站长。',422:'留言未被接收，请勿提交脚本、广告或违规链接。',429:'发送较频繁，请稍后再试。'})[response.status]||'提交结果暂未确认，请稍后查看留言或联系站长，勿立即重复发送。';
      }
    } catch {if(!signal?.aborted)status.textContent='网络中断，提交结果尚未确认。请稍后查看留言或联系站长，勿立即重复发送。';}
    finally {busy=false;token='';if(!signal?.aborted){if(challenge)window.turnstile?.reset(widget);button.disabled=!ready||challenge;}}
  };
  form.addEventListener('submit',onSubmit);
  signal?.addEventListener('abort',()=>{
    ready=false;token='';button.disabled=true;
    form.removeEventListener('submit',onSubmit);
    if(widget!==undefined)window.turnstile?.remove(widget);
  },{once:true});
  try {
    const response=await fetcher('/api/site/config',{cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw new Error('config_unavailable');
    const config=await response.json();
    if(signal?.aborted)return;
    if(!config.guestbook?.ready){status.textContent='留言提交暂未开放，请稍后再来。';return;}
    ready=true;challenge=Boolean(config.guestbook.siteKey);
    if(!challenge){button.disabled=false;status.textContent='可以提交；审核通过后公开，未通过自动审核的留言转人工处理。';return;}
    status.textContent='请先完成人机验证。';
    await loadChallenge(document);
    if(signal?.aborted)return;
    widget=window.turnstile.render(form.querySelector('[data-guestbook-challenge]'),{sitekey:config.guestbook.siteKey,
      callback:value=>{if(signal?.aborted)return;token=value;button.disabled=busy;status.textContent='验证通过，可以提交。';},
      'expired-callback':()=>{if(signal?.aborted)return;token='';button.disabled=true;status.textContent='验证已过期，请重新验证。';},
      'error-callback':()=>{if(signal?.aborted)return;token='';button.disabled=true;status.textContent='人机验证加载失败，请刷新重试。';}});
  } catch {if(!signal?.aborted)status.textContent='留言服务暂时不可用，请稍后刷新。';}
}

// No build-time snapshot: moderation/deletion is authoritative on every refresh.
export async function refreshGuestbook(document, fetcher=globalThis.fetch, {signal}={}) {
  const lists=[...document.querySelectorAll('[data-guestbook-list]')];
  if(!lists.length)return;
  try {
    const response=await fetcher('/api/site/guestbook',{cache:'no-store',signal:AbortSignal.timeout(8000)});
    if(!response.ok)throw new Error('unavailable');
    const data=await response.json();
    if(signal?.aborted)return;
    if(!Array.isArray(data.docs))throw new Error('invalid_list');
    const ordered=[...data.docs].sort((a,b)=>Number(b.pinned===true)-Number(a.pinned===true)||Number(b.featured===true)-Number(a.featured===true)||new Date(b.createdAt)-new Date(a.createdAt));
    for(const list of lists) {
      const mode=list.dataset.guestbookList;
      const entries=ordered.filter(item=>mode==='featured'?item.pinned===true||item.featured===true:mode==='recent'?item.pinned!==true&&item.featured!==true:true);
      const fragment=document.createDocumentFragment();
      const limit=Number(list.dataset.limit)||100;
      for(const item of entries.slice(0,limit)) {
        const article=text(document,'article','','guestbook-entry');
        if(item.pinned===true||item.featured===true)article.append(text(document,'strong',item.pinned===true?'置顶':'精选','guestbook-badge'));
        const user=text(document,'p','');
        user.append(document.createTextNode('用户：'),text(document,'span',item.name));
        const body=text(document,'p','');body.style.whiteSpace='pre-wrap';
        body.append(document.createTextNode('留言：'),document.createTextNode(typeof item.message==='string'?item.message:''));
        const meta=text(document,'small','','meta');
        const place=typeof item.place==='string'&&item.place?item.place:'';
        if(place)meta.append(document.createTextNode(place));
        const date=new Date(item.createdAt);
        if(Number.isNaN(date.getTime()))meta.append(document.createTextNode(' · 时间未记录'));
        else {
          const time=text(document,'time',`${date.toLocaleDateString('zh-CN')} · ${date.toLocaleTimeString('zh-CN',{hour12:false})}`);
          time.dateTime=date.toISOString();
          meta.append(document.createTextNode(' · '),time);
        }
        article.append(user,body,meta);fragment.append(article);
      }
      if(!entries.length)fragment.append(text(document,'p',mode==='featured'?'还没有精选留言。':mode==='recent'?'还没有更多公开留言。':'还没有公开留言。第一条回响，留给你。','empty'));
      list.replaceChildren(fragment);
    }
  } catch {
    if(signal?.aborted)return;
    for(const list of lists)list.replaceChildren(text(document,'p','暂时无法读取最新留言，请稍后刷新。','empty'));
  }
}
