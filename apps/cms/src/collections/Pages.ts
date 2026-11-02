import type { CollectionConfig } from 'payload'
import { editorialAccess, draftVersions, publishedAtField } from '../lib/content-access'

export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: '独立页面', plural: '独立页面' },
  admin: { useAsTitle: 'title', group: '内容管理', defaultColumns: ['title', 'slug', '_status', 'publishedAt'], description: '发布后的独立页位于 /pages/网址标识，可在网站设置里加入菜单。' },
  access: editorialAccess,
  versions: draftVersions,
  fields: [
    { name: 'title', type: 'text', required: true, label: '标题' },
    { name: 'slug', type: 'text', required: true, unique: true, index: true, label: '网址标识' },
    { name: 'excerpt', type: 'textarea', label: '摘要' },
    { name: 'content', type: 'richText', label: '正文' },
    { name: 'seo', type: 'group', label: '搜索引擎信息', fields: [
      { name: 'title', type: 'text', label: '搜索标题' },
      { name: 'description', type: 'textarea', label: '搜索描述' },
      { name: 'image', type: 'upload', relationTo: 'media', label: '分享图片', admin: { description: '公开使用前请在媒体库将此图片设为公开。' } },
    ] },
    publishedAtField,
  ],
}
