import type { CollectionConfig } from 'payload'
import { guestbookEndpoints } from '../endpoints/guestbook'
const deny = () => false
const admin: NonNullable<CollectionConfig['access']>['read'] = ({ req }) =>
  req.user?.collection === 'users'
export const Guestbook: CollectionConfig = {
  slug: 'guestbook',
  endpoints: guestbookEndpoints.map((endpoint) => ({ ...endpoint, path: endpoint.path.replace('/guestbook', '') })),
  labels: { singular: '留言', plural: '留言' },
  admin: {
    group: '动态反馈',
    useAsTitle: 'name',
    defaultColumns: ['name', 'message', 'status', 'pinned', 'featured', 'ip', 'createdAt'],
    description: '访客提交后默认待人工审核，管理员将状态改为已通过才会公开；完整 IP 仅管理员可见。审核通过后可标记精选或置顶；撤回审核后立即从前台移除。',
  },
  access: { create: deny, read: admin, update: admin, delete: admin },
  fields: [
    { name:'pinned',label:'置顶',type:'checkbox',defaultValue:false,index:true },
    { name:'featured',label:'加入精选区',type:'checkbox',defaultValue:false,index:true },
    { name: 'name', label: '称呼', type: 'text', required: true, maxLength: 40 },
    { name: 'message', label: '留言（纯文本）', type: 'textarea', required: true, maxLength: 2000 },
    {
      name: 'status',
      label: '审核状态',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      index: true,
      options: [
        { label: '待人工复核（不公开）', value: 'pending' },
        { label: '已通过（公开）', value: 'approved' },
        { label: 'AI 已拒绝', value: 'rejected' },
        { label: '服务异常（不公开）', value: 'error' },
      ],
    },
    { name: 'place', label: '公开地区', type: 'text', admin: { readOnly: true } },
    { name: 'ip', label: '提交 IP（仅管理员）', type: 'text', admin: { readOnly: true }, access: { update: deny } },
    {
      name: 'errorCode',
      label: '审核原因码',
      type: 'text',
      admin: { readOnly: true, description: '仅固定原因：ai_unconfigured 未配置；ai_unavailable 异常；ai_review_required 需人工。无模型原文或密钥。' },
    },
  ],
}
export const GuestbookLimits: CollectionConfig = {
  slug: 'guestbook-limits',
  labels: { singular: '留言防滥用凭据', plural: '留言防滥用凭据' },
  admin: { group: '动态反馈', hidden: true },
  access: { create: deny, read: deny, update: deny, delete: deny },
  fields: [
    { name: 'key', type: 'text', required: true, unique: true, index: true },
    { name: 'expiresAt', type: 'date', required: true, index: true },
  ],
}
