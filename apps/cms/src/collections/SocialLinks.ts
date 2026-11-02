import type { CollectionConfig } from 'payload'
import { adminWrites } from '../lib/content-access'
import { safeExternalURL } from '../lib/content-validation'

export const SocialLinks: CollectionConfig = {
  slug: 'social-links',
  labels: { singular: '社交链接', plural: '社交链接' },
  admin: { useAsTitle: 'label', group: '附加内容', defaultColumns: ['label', 'platform', 'order', 'enabled'], description: '管理自己的社交账号或联系地址；仅启用记录对访客可见。' },
  defaultSort: 'order',
  access: { ...adminWrites, read: ({ req }) => req.user?.collection === 'users' ? true : { enabled: { equals: true } } },
  fields: [
    { name: 'platform', type: 'text', required: true, label: '平台名称', admin: { description: '填写真实平台名称，例如 GitHub 或电子邮箱；不会创建默认账号。' } },
    { name: 'url', type: 'text', required: true, label: '链接地址', validate: safeExternalURL, admin: { description: '支持 http://、https:// 和 mailto:；不支持脚本或嵌入代码。' } },
    { name: 'label', type: 'text', required: true, label: '显示名称' },
    { name: 'order', type: 'number', required: true, defaultValue: 0, label: '排序', admin: { description: '数字越小越靠前；相同数字的先后顺序不保证。' } },
    { name: 'enabled', type: 'checkbox', defaultValue: false, label: '公开启用', index: true },
  ],
}
