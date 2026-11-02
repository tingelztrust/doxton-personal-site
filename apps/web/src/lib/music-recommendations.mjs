export function initMusicRecommendations(scope,document=globalThis.document,fetcher=globalThis.fetch){
 const form=document.querySelector('[data-music-recommend]');if(!form)return
 const input=form.querySelector('[name=content]'),button=form.querySelector('[type=submit]'),status=form.querySelector('[data-music-recommend-status]');let busy=false
 button.disabled=false
 scope.listen(form,'submit',async event=>{
  event.preventDefault();if(busy||!form.reportValidity())return
  const content=input.value.trim();if(!content||[...content].length>300||/[\r\n\u2028\u2029]/u.test(content)){status.textContent='请填写 1–300 字单行推荐。';return}
  busy=true;button.disabled=true;status.textContent='正在发送…'
  try{
   const response=await fetcher('/api/site/music-recommendations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content}),signal:AbortSignal.any([scope.signal,AbortSignal.timeout(10000)])})
   const result=await response.json();if(scope.signal.aborted)return
   if(response.status===202&&result.received===true){input.value='';status.textContent='已收到，谢谢推荐。仅站长可见，不会自动加入歌单。'}
   else status.textContent=({400:'请填写 1–300 字单行推荐。',422:'请填写 1–300 字单行推荐。',429:'推荐太频繁，请一分钟后再试。',403:'请刷新页面后再试。'})[response.status]||'暂未确认接收，请稍后再试。'
  }catch{if(!scope.signal.aborted)status.textContent='网络中断，暂未确认接收；请勿立即重复发送。'}
  finally{busy=false;if(!scope.signal.aborted)button.disabled=false}
 })
}
