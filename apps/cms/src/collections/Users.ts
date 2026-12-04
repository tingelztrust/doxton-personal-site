import type { CollectionConfig } from 'payload'
import { adminWrites, isAdmin } from '../lib/content-access'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: '管理员', plural: '管理员' },
  admin: { useAsTitle: 'email', group: '附加内容', description: '使用现有邮箱和密码登录。所有此集合账户均为管理员，请勿开放注册。' },
  auth: { cookies: { secure: process.env.PAYLOAD_PUBLIC_URL?.startsWith('https://') ?? false } },
  access: { ...adminWrites, read: isAdmin, admin: ({ req }) => req.user?.collection === 'users' },
  // Payload 自带 email / password；保留现有认证及账户，不添加角色或重置凭证。
  fields: [],
}
