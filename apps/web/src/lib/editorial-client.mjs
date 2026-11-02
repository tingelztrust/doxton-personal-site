import {normalizeSearch} from './editorial.mjs'

// Dock in the shared page rail, never in a route-dependent viewport corner.
export function initPlayerDock(scope,root=document,host=window) {
 const guide=root.querySelector('#quick-guide')
 const rail=root.querySelector('[data-player-anchor]') || guide
 const player=root.querySelector('[data-music-box]')
 if(!rail || !player)return
 const reset=()=>{
  player.removeAttribute('data-docked')
  for(const key of ['--dock-top','--dock-left','--dock-width'])player.style.removeProperty(key)
  guide?.style.removeProperty('--player-reserve')
  guide?.style.removeProperty('--guide-room')
 }
 let pending=false
 const paint=()=>{
  pending=false
  if(host.innerWidth<=860){reset();return}
  const box=rail.getBoundingClientRect()
  if(!box.width){reset();return}
  player.setAttribute('data-docked','')
  player.style.setProperty('--dock-width',`${box.width}px`)
  const height=player.getBoundingClientRect().height
  const dockTop=Math.max(12,host.innerHeight-height-24)
  player.style.setProperty('--dock-left',`${box.left}px`)
  player.style.setProperty('--dock-top',`${dockTop}px`)
  if(!guide)return
  guide.style.setProperty('--player-reserve',`${height+36}px`)
  const top=Number.parseFloat(host.getComputedStyle(guide).top)||0
  const actualTop=Math.max(top,guide.getBoundingClientRect().top||0)
  let room=dockTop-12-actualTop
  const area=guide.closest('.editorial-layout')
  if(area){
   const padding=Number.parseFloat(host.getComputedStyle(area).paddingBottom)||0
   room=Math.min(room,area.getBoundingClientRect().bottom-padding-top)
  }
  guide.style.setProperty('--guide-room',`${Math.max(0,Math.floor(room))}px`)
 }
 const tick=()=>{if(!pending){pending=true;scope.frame(paint)}}
 scope.listen(host,'scroll',tick,{passive:true});scope.listen(host,'resize',tick)
 if(host.ResizeObserver){const observer=new host.ResizeObserver(tick);observer.observe(rail);observer.observe(player);if(guide&&guide!==rail)observer.observe(guide);scope.cleanup(()=>observer.disconnect())}
 scope.cleanup(reset);paint()
}

export function initEditorial(scope,root=document,host=window) {
  const archive=root.querySelector('[data-editorial-archive]')
  if (!archive) return
  const input=archive.querySelector('[data-archive-search]')
  const rows=[...archive.querySelectorAll('[data-archive-entry]')]
  const groups=[...archive.querySelectorAll('[data-year-group]')]
  const feedback=archive.querySelector('[data-archive-feedback]')
  const empty=archive.querySelector('[data-archive-empty]')
  const message=archive.querySelector('[data-empty-message]')
  const params=new URL(host.location.href).searchParams
  if (input) input.value=params.get('q') || ''
  const update=(sync=false)=>{
    const query=normalizeSearch(input?.value)
    let count=0
    for(const row of rows) {
      row.hidden=!normalizeSearch(row.dataset.searchText).includes(query)
      if(!row.hidden) count++
    }
    groups.forEach(group=>{group.hidden=![...group.querySelectorAll('[data-archive-entry]')].some(row=>!row.hidden)})
    if(empty) empty.hidden=count>0 || rows.length===0
    if(message) message.textContent='换个关键词，或清空筛选再看看。'
    if(feedback) {feedback.hidden=!query;feedback.textContent=query?`找到 ${count} 篇与「${input.value.trim()}」有关的记录`:''}
    if(sync) {
      const url=new URL(host.location.href)
      query?url.searchParams.set('q',input.value.trim()):url.searchParams.delete('q')
      host.history.replaceState(host.history.state,'',url)
    }
  }
  scope.listen(input,'input',()=>update(true))
  scope.listen(archive.querySelector('[data-archive-form]'),'submit',e=>{e.preventDefault();update(true)})
  scope.listen(archive.querySelector('[data-archive-reset]'),'click',()=>{if(input)input.value='';update(true);input?.focus()})
  update()
}

export function initReading(scope,root=document,host=window) {
  const body=root.querySelector('[data-reading-body]')
  const links=[...root.querySelectorAll('[data-reading-toc] a')]
  const output=root.querySelector('[data-reading-percent]')
  const progress=root.querySelector('[data-reading-progress]')
  if(!body) return
  const size=root.querySelector('[data-reading-size]'),sizeValue=root.querySelector('[data-reading-size-value]')
  if(size){
    const apply=(value,persist=false)=>{
      const n=Number(value),px=Number.isFinite(n)&&n>=14&&n<=26?Math.round(n):18
      body.style.fontSize=px+'px';size.value=String(px)
      if(sizeValue)sizeValue.textContent=px+' px'
      if(persist)try{host.localStorage.setItem('ps-reading-size',String(px))}catch{}
    }
    let saved;try{saved=host.localStorage.getItem('ps-reading-size')}catch{}
    apply(saved)
    scope.listen(size,'input',()=>apply(size.value,true))
    scope.listen(root.querySelector('[data-reading-size-reset]'),'click',()=>apply(18,true))
  }
  const headings=[...body.querySelectorAll('h1[id],h2[id],h3[id],h4[id]')]
  let pending=false
  const paint=()=>{
    pending=false
    const start=body.getBoundingClientRect().top+host.scrollY-130
    const end=body.getBoundingClientRect().bottom+host.scrollY-host.innerHeight
    const percent=Math.round(Math.max(0,Math.min(100,(host.scrollY-start)/Math.max(1,end-start)*100)))
    if(output)output.textContent=`已读 ${percent}%`
    if(progress)progress.value=percent
    let active=headings[0]?.id
    for(const heading of headings) {if(heading.getBoundingClientRect().top<=150)active=heading.id;else break}
    if(percent===100 && headings.length)active=headings[headings.length-1].id
    links.forEach(link=>{if(decodeURIComponent(link.hash.slice(1))===active)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current')})
  }
  const tick=()=>{if(!pending){pending=true;scope.frame(paint)}}
  scope.listen(host,'scroll',tick,{passive:true});scope.listen(host,'resize',tick)
  paint()
}

export function initMobileGuide(scope,root=document) {
  const button=root.querySelector('[data-guide-toggle]')
  const panel=root.querySelector('#quick-guide')
  if(!button || !panel)return
  const set=open=>{
    panel.toggleAttribute('data-guide-open',open)
    button.setAttribute('aria-expanded',String(open))
    button.setAttribute('aria-label',open?'关闭导览':'打开右侧导览')
    button.textContent=open?'关闭':'导览'
  }
  scope.listen(button,'click',()=>set(button.getAttribute('aria-expanded')!=='true'))
  scope.listen(root,'keydown',event=>{if(event.key==='Escape'){set(false);button.focus()}})
  scope.listen(root,'click',event=>{if(panel.contains(event.target)&&event.target.closest('a'))set(false);else if(!panel.contains(event.target)&&!button.contains(event.target))set(false)})
}
