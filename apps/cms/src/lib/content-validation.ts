export function safeNavigationURL(value: unknown): true | string {
  if (typeof value === 'string' && /^\/(?!\/)/.test(value) && !/[\s\\]|%0[ad]|%5c/i.test(value)) return true
  return safeExternalURL(value)
}

export function optionalSiteURL(value: unknown): true | string {
  if (value === undefined || value === null || value === '') return true
  return typeof value === 'string' && /^https?:\/\//i.test(value) && safeExternalURL(value) === true
    ? true : '请输入完整的 http:// 或 https:// 站点地址，或留空。'
}

export function optionalPublicURL(value: unknown): true | string {
  if (value === undefined || value === null || value === '') return true
  const result = safeExternalURL(value)
  if (result !== true) return result
  const url = new URL(String(value))
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return '项目链接只允许 http:// 或 https://，不要填写邮箱或其他协议。'
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[0-1])\.|100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\.|0\.0\.0\.0|\[::1\])/i.test(url.hostname)) {
    return '不要填写内网、回环或 Tailscale 地址。'
  }
  return true
}

/** 仅校验链接，不请求远程地址，也不把 URL 当作 HTML。 */
export function safeExternalURL(value: unknown): true | string {
  const error = '请输入完整的 http://、https:// 或 mailto: 链接，不可包含账号密码或控制字符。'
  if (typeof value !== 'string' || !value || /[\s\\]|%0[ad]/i.test(value)) return error
  try {
    const url = new URL(value)
    if (url.username || url.password) return error
    if ((url.protocol === 'https:' || url.protocol === 'http:') && /^https?:\/\//i.test(value) && url.hostname) return true
    if (url.protocol === 'mailto:' && /^[^@?]+@[^@?]+\.[^@?]+$/.test(url.pathname)) return true
  } catch { /* 无效 URL */ }
  return error
}
