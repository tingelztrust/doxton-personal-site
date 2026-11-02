// Verified internal-network classification is also a valid greeting destination.
export function countryGreeting(template, data) {
  const country = data?.place === '内网' ? '内网' : typeof data?.country === 'string' ? data.country.trim() : ''
  if (!country || country.length > 80 || !template.includes('{place}')) return null
  return {country, text: template.replaceAll('{place}', country)}
}
export function transitionFrames(from, to) {
  const a = [...from], b = [...to]
  let common = 0
  while (common < a.length && common < b.length && a[common] === b[common]) common++
  return [...Array.from({length:a.length-common},(_,i)=>({text:a.slice(0,a.length-i-1).join(''),delay:45})),
    ...Array.from({length:b.length-common},(_,i)=>({text:b.slice(0,common+i+1).join(''),delay:i===0?250:100}))]
}
export async function revealCountry(el, data, {sleep, reduced=false, signal}={}) {
  sleep ??= ms=>new Promise(resolve=>{
    if(signal?.aborted){resolve();return}
    const done=()=>{clearTimeout(timer);signal?.removeEventListener('abort',done);resolve()}
    const timer=setTimeout(done,ms)
    signal?.addEventListener('abort',done,{once:true})
  })
  const target = countryGreeting(el.dataset.greetingTemplate || '', data)
  if (!target) return false
  const ticket = String(Number(el.dataset.geoTicket || 0)+1)
  el.dataset.geoTicket = ticket
  const active = () => !signal?.aborted && el.isConnected && el.dataset.geoTicket === ticket
  while (active() && el.dataset.greetingReady !== 'true') await sleep(50)
  if (!active() || el.textContent === target.text) return false
  if (!reduced) {
    await sleep(600)
    if (!active()) return false
    el.classList.add('typing')
    for (const frame of transitionFrames(el.textContent || '',target.text)) {
      await sleep(frame.delay)
      if (!active()) return false
      el.textContent = frame.text
    }
  }
  el.textContent = target.text
  el.dataset.text = target.text
  el.dataset.place = target.country
  el.classList.remove('typing')
  return true
}
