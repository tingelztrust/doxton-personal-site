import { safeURL } from './live-data.mjs'

export async function syncMusicLibrary(controller, fetcher = fetch) {
  const response=await fetcher('/api/site/music',{cache:'no-store',signal:AbortSignal.timeout(8000)})
  if(response.status===404){controller.updateTracks([]);return}
  if(!response.ok)throw new Error('音乐库暂时无法更新')
  const data=await response.json()
  if(!Array.isArray(data.tracks))throw new Error('音乐库响应无效')
  controller.updateTracks(data.tracks.filter(track=>track && safeURL(track.src)))
}

const clock = seconds => !Number.isFinite(seconds) || seconds < 0 ? '0:00' : `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
const PAUSED_KEY = 'tt-music-paused'
function readPaused() {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage.getItem(PAUSED_KEY) === '1'
  } catch {}
  return false
}
function writePaused(value) {
  try {
    if (typeof sessionStorage === 'undefined') return
    if (value) sessionStorage.setItem(PAUSED_KEY, '1')
    else sessionStorage.removeItem(PAUSED_KEY)
  } catch {}
}
function sameSrc(a, b) {
  if (!a || !b) return false
  if (a === b) return true
  try {
    const base = typeof location !== 'undefined' && location.href ? location.href : 'http://localhost/'
    return new URL(a, base).href === new URL(b, base).href
  } catch {
    return false
  }
}
export function bindMusicPlayer(root, tracks, library = null, options = {}) {
  const autoEntry = Boolean(options && options.autoEntry)
  const get = name => root.querySelector(`[data-music-${name}]`)
  const firstAudio=get('audio'), play=get('play'), title=get('title'), artist=get('artist'), seek=get('seek'), volume=get('vol'), full=get('full'), toggle=get('toggle'), error=get('error'), time=get('time')
  if (!firstAudio) return
  firstAudio.loop=true
  // NOTE: status text is written via root.querySelector on every state()
  // change (not via a cached `status` const) so the bundler cannot
  // tree-shake the status strings out of the production chunk.
  let index=0, generation=0, phase='paused', wanted=false, destroyed=false
  let userPaused=readPaused(), gestureSeen=false, entryTried=false
  let active=firstAudio, spare=null
  try {
    if (typeof document !== 'undefined' && document.createElement) {
      spare=document.createElement('audio')
      spare.loop=true
      spare.preload='auto'
      try { spare.volume=0.8 } catch {}
    }
  } catch { spare=null }
  const message = value => {if(error)error.textContent=value}
  const state = value => {
    phase=value;root.setAttribute('data-state',value)
    const activePlaying=wanted && !['paused','error'].includes(value)
    play.textContent=activePlaying?'❚❚':'▶';play.setAttribute('aria-label',activePlaying?'暂停':'播放')
    const statusEl=root.querySelector('[data-music-status]')
    if(statusEl)statusEl.textContent=({paused:'已暂停',starting:'落针 · 准备播放',playing:'播放中',buffering:'缓冲中',error:'播放失败'})[value] || '已暂停'
    try { if(typeof window!=='undefined')window.__ttMusicState=value } catch {}
    library?.querySelectorAll('[data-track-src]').forEach(button=>{
      const current=button.getAttribute('data-track-src')===tracks[index]?.src
      button.closest('.music-row')?.setAttribute('data-current',String(current))
      button.textContent=current&&activePlaying?'❚❚':'▶';button.setAttribute('aria-label',`${current&&activePlaying?'暂停':'播放'} ${button.dataset.trackTitle || ''}`)
      button.setAttribute('aria-pressed',String(current&&activePlaying))
    })
  }
  const update = (el) => {
    if(el && el!==active)return
    const valid=Number.isFinite(active.duration)&&active.duration>0
    if(seek){seek.value=String(valid?active.currentTime/active.duration*100:0);seek.disabled=!valid;seek.setAttribute('aria-valuetext',`${clock(active.currentTime)} / ${clock(active.duration)}`)}
    if(time)time.textContent=`${clock(active.currentTime)} / ${clock(active.duration)}`
  }
  const metadata = () => {
    const track=tracks[index]

    title.textContent=track?.title || '还没有公开曲目'
    artist.textContent=[track?.artist,track?.album].filter(v=>typeof v==='string'&&v).join(' · ')
  }
  const prime = () => {
    if(!spare || tracks.length<2)return
    const next=tracks[(index+1)%tracks.length]
    if(!next?.src)return
    try {
      if(!sameSrc(spare.src || spare.getAttribute?.('src'), next.src)){
        spare.src=next.src
        spare.loop=true
      spare.preload='auto'
        try { spare.load?.() } catch {}
      }
      try { spare.volume=active.volume ?? 0.8 } catch {}
    } catch {}
  }
  const load = () => {
    generation++;wanted=false
    try { active.pause() } catch {}
    try { spare?.pause() } catch {}
    message('')
    const track=tracks[index]
    if(track)active.src=track.src
    else {active.removeAttribute('src');active.load?.()}
    metadata()
    play.disabled=!track
    for(const name of ['prev','next']){const button=get(name);if(button)button.disabled=!track}
    if(track)root.removeAttribute?.('data-music-empty');else root.setAttribute('data-music-empty','')
    if(seek){seek.value='0';seek.disabled=true}if(time)time.textContent='0:00 / 0:00'
    state('paused')
    prime()
  }
  const start = async (opts = {}) => {
    const manual=opts.manual===true, silent=opts.silent===true
    if(destroyed || !tracks.length)return false
    if(userPaused && !manual)return false
    if(manual){userPaused=false;writePaused(false);gestureSeen=true}
    const current=generation;wanted=true;message('');state('starting')
    try {
      try { active.preload='auto' } catch {}
      await active.play()
      prime()
      return true
    } catch(e) {
      if(current!==generation || e?.name==='AbortError')return false
      wanted=false
      if(silent && e?.name==='NotAllowedError'){state('paused');return false}
      message(e?.name==='NotAllowedError'?'请点播放按钮允许浏览器播放。':'暂时无法播放，请重试或切换下一首。');state('error')
      return false
    }
  }
  const pause = (manual = true) => {
    if(manual){userPaused=true;writePaused(true)}
    wanted=false
    try { active.pause() } catch {}
    try { spare?.pause() } catch {}
    state('paused')
  }
  const fastAdvance = async () => {
    const nextIdx=(index+1)%tracks.length, next=tracks[nextIdx]
    if(spare && next?.src && sameSrc(spare.src || spare.getAttribute?.('src'), next.src) && (spare.readyState ?? 0) >= 2){
      const prev=active
      generation++
      try { prev.pause() } catch {}
      index=nextIdx
      active=spare;spare=prev
      try { active.volume=prev.volume ?? 0.8 } catch {}
      message('')
      metadata()
      play.disabled=false
      for(const name of ['prev','next']){const button=get(name);if(button)button.disabled=false}
      if(seek){seek.value='0';seek.disabled=true}if(time)time.textContent='0:00 / 0:00'
      wanted=true;state('starting')
      prime()
      try {
        await active.play()
        return true
      } catch(e) {
        if(e?.name==='AbortError')return false
        wanted=false
        message(e?.name==='NotAllowedError'?'请点播放按钮允许浏览器播放。':'暂时无法播放，请重试或切换下一首。');state('error')
        return false
      }
    }
    return null
  }
  const onEnded = async () => {
    if(!tracks.length||userPaused)return
    try {active.currentTime=0}catch{}
    await start()
  }
  const change = (delta, autoplay=wanted) => {if(!tracks.length)return;index=(index+delta+tracks.length)%tracks.length;load();if(autoplay && !userPaused)void start()}
  const onGesture = (event) => {
    if(destroyed || event?.isTrusted===false)return
    // Explicit player controls own their action; don't auto-play before their
    // click handler and accidentally turn the intended play into a pause.
    if(event?.target?.closest?.('[data-music-box], [data-track-src]'))return
    if(event?.type==='keydown' && (event.repeat || event.ctrlKey || event.metaKey || event.altKey || ['Shift','Control','Alt','Meta','Escape','Tab'].includes(event.key)))return
    gestureSeen=true
    if(!autoEntry || !tracks.length || userPaused || wanted)return
    void start({silent:true})
  }
  const maybeAuto = () => {
    if(!autoEntry)return
    if(!tracks.length || userPaused)return
    if(wanted || entryTried)return
    entryTried=true
    void start({silent:true})
  }
  const wire = (el) => {
    if(!el || typeof el.addEventListener!=='function')return
    el.addEventListener('play',()=>{if(el!==active)return;wanted=true;message('');state('starting')})
    el.addEventListener('playing',()=>{if(el!==active)return;if(!active.paused&&wanted){message('');state('playing')}})
    el.addEventListener('pause',()=>{if(el!==active)return;wanted=false;if(phase!=='error')state('paused')})
    for(const event of ['waiting','stalled'])el.addEventListener(event,()=>{if(el!==active)return;if(wanted&&!active.paused)state('buffering')})
    el.addEventListener('error',()=>{if(el!==active)return;wanted=false;message('音源暂不可用，请重试或切换下一首。');state('error')})
    el.addEventListener('ended',()=>{if(el!==active)return;void onEnded()})
    for(const event of ['timeupdate','loadedmetadata','durationchange'])el.addEventListener(event,()=>update(el))
  }
  play.addEventListener('click',()=>wanted?pause(true):void start({manual:true}))
  get('prev')?.addEventListener('click',()=>change(-1));get('next')?.addEventListener('click',()=>change(1))
  toggle?.addEventListener('click',()=>{if(full){full.hidden=!full.hidden;toggle.textContent=full.hidden?'⌃':'⌄';toggle.setAttribute('aria-expanded',String(!full.hidden));toggle.setAttribute('aria-label',full.hidden?'展开播放器':'收起播放器')}})
  volume?.addEventListener('input',()=>{const value=Number(volume.value);if(Number.isFinite(value)){const v=Math.max(0,Math.min(1,value));try{active.volume=v}catch{};try{if(spare)spare.volume=v}catch{}}})
  seek?.addEventListener('input',()=>{const value=Number(seek.value);if(Number.isFinite(value)&&Number.isFinite(active.duration)&&active.duration>0){active.currentTime=Math.max(0,Math.min(100,value))*active.duration/100;update()}})
  const bindRows = () => library?.querySelectorAll('[data-track-src]').forEach(button=>{
    button.disabled=false
    button.addEventListener('click',()=>{
      const selected=tracks.findIndex(t=>t.src===button.getAttribute('data-track-src'));if(selected<0)return
      if(selected===index&&wanted){pause(true);return}
      if(selected!==index){index=selected;load()}void start({manual:true})
    })
  })
  try {
    if (autoEntry && typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('click',onGesture)
      document.addEventListener('keydown',onGesture)
      document.addEventListener('touchend',onGesture)
    }
  } catch {}
  wire(active)
  if(spare)wire(spare)
  try { active.volume=0.8 } catch {}
  load();bindRows()
  return {get state(){return phase}, get pausedByUser(){return userPaused}, noteGesture:onGesture, tryEntryPlay:(opts={})=>start({silent:true,...opts}), attachLibrary(next) {
    // Only the route's list is replaceable. Never reload or recreate the audio.
    library=next
    if(library){renderMusicLibrary(library,tracks);bindRows();state(phase)}
  }, updateTracks(next) {
    if(destroyed)return
    const previous=tracks[index]
    const wasPlaying=wanted && (phase==='playing'||phase==='starting'||phase==='buffering')
    tracks=next
    const selected=tracks.findIndex(t=>previous && (previous.id!=null ? t.id===previous.id : t.src===previous.src))
    index=selected<0?0:selected
    if(library)renderMusicLibrary(library,tracks)
    bindRows()
    if(selected<0 || tracks[index]?.src!==previous?.src)load()
    else {metadata();state(phase)}
    if(tracks.length && wasPlaying && !userPaused && phase==='paused')void start({})
    maybeAuto()
  }, destroy() {
    if(destroyed)return
    destroyed=true;generation++
    pause(false)
    library=null
    for(const el of [active,spare]) {
      if(!el)continue
      el.removeAttribute('src');el.load?.()
    }
    if(typeof document!=='undefined')for(const event of ['click','keydown','touchend'])document.removeEventListener(event,onGesture)
  }}
}

export function renderMusicLibrary(library, tracks) {
  const doc=library.ownerDocument, fragment=doc.createDocumentFragment()
  const el=(tag,text,className='')=>{const n=doc.createElement(tag);n.textContent=text;n.className=className;return n}
  tracks.forEach((track,index)=>{
    const row=el('article','','music-row'), info=el('div','','music-row-info'), button=el('button','▶','music-control')
    info.append(el('h2',track.title),el('p',[track.artist,track.album].filter(v=>typeof v==='string'&&v).join(' · ')))
    if(track.lyrics){const details=el('details','');details.append(el('summary','歌词'),el('p',track.lyrics,'music-lyrics'));info.append(details)}
    button.type='button';button.dataset.trackSrc=track.src;button.dataset.trackTitle=track.title;button.setAttribute('aria-label',`播放 ${track.title}`)
    row.append(el('span',String(index+1).padStart(2,'0'),'music-number'),info,button);fragment.append(row)
  })
  if(!tracks.length)fragment.append(el('p','还没有公开曲目。','empty'))
  library.replaceChildren(fragment)
  const count=doc.querySelector('[data-music-count]');if(count)count.textContent=`${tracks.length} 首`
}
