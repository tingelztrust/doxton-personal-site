import type { CollectionConfig } from 'payload'
import { adminWrites, publicRead } from '../lib/content-access'

export const Tags: CollectionConfig = {
  slug: 'tags',
  labels: { singular: '标签', plural: '标签' },
  admin: { useAsTitle: 'name', group: '内容整理', description: '用于细粒度检索；标签名称公开可见。' },
  access: { ...adminWrites, read: publicRead },
  fields: [
    { name: 'name', type: 'text', required: true, label: '标签名称' },
    { name: 'slug', type: 'text', required: true, unique: true, index: true, label: '网址标识' },
  ],
}
