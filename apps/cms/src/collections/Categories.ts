import type { CollectionConfig } from 'payload'
import { adminWrites, publicRead } from '../lib/content-access'

export const Categories: CollectionConfig = {
  slug: 'categories',
  labels: { singular: '分类', plural: '分类' },
  admin: { useAsTitle: 'name', group: '内容整理', description: '用于文章主题归类；分类名称与说明公开可见。' },
  access: { ...adminWrites, read: publicRead },
  fields: [
    { name: 'name', type: 'text', required: true, label: '分类名称' },
    { name: 'slug', type: 'text', required: true, unique: true, index: true, label: '网址标识' },
    { name: 'description', type: 'textarea', label: '分类说明' },
  ],
}
