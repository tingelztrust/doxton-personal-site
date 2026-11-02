export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))
}
export function safeURL(value) {
  if (typeof value !== 'string' || /[\\\s]/.test(value)) return null
  if (value.startsWith('/') && !value.startsWith('//')) return value
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? value : null } catch { return null }
}
export function metricText(key,value) {
  if (key === 'online' && typeof value === 'boolean') return value ? '在线' : '离线'
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const number = Math.round(value * 10) / 10
  return `${number}${['cpu','memory','disk','availability'].includes(key) ? '%' : key === 'temperature' ? '°C' : key === 'uptime' ? ' 秒' : ''}`
}
export function visitorDetails(data) {
  return [data.ip,data.place].filter(value=>typeof value==='string' && value).join(' · ') || '位置暂不可用'
}
