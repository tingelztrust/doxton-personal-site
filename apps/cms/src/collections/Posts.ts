import type { CollectionConfig } from 'payload'
import { documentImport, cleanupImport } from '../endpoints/documentImport'
import { editorialAccess, draftVersions, publishedAtField } from '../lib/content-access'

export const Posts: CollectionConfig = {
  slug: 'posts',
  endpoints: [documentImport, cleanupImport],

  labels: { singular: '文章', plural: '文章' },
  admin: { useAsTitle: 'title', group: '内容管理', defaultColumns: ['title', '_status', 'publishedAt'], components: { beforeListTable: ['/components/PostColumnsGuard#PostColumnsGuard'] } },
  versions: draftVersions,


  access: editorialAccess,

  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      label: '标题',
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      label: '网址标识',
    },
    {
      name: 'excerpt',
      type: 'textarea',
      label: '摘要',
    },
    { name: 'documentImport', type: 'ui', admin: { components: { Field: '/components/DocumentImport#DocumentImport' } } },
    {
      name: 'content',
      type: 'richText',
      required: true,
      label: '正文',
    },
    {
      name: 'cover',
      type: 'upload',
      relationTo: 'media',
      label: '封面',
    },
    { name: 'series', type: 'text', label: '文章系列', admin: { description: '可选。同一系列请填写相同名称，例如「软路由折腾」。' } },
    { name: 'featured', type: 'checkbox', defaultValue: false, label: '精选文章', admin: { description: '勾选后同时显示在首页精选与精选文章列表。' } },
    { name: 'featuredOrder', type: 'number', defaultValue: 0, label: '精选排序（小值优先）' },
    { name: 'categories', type: 'relationship', relationTo: 'categories', hasMany: true, label: '分类' },
    { name: 'tags', type: 'relationship', relationTo: 'tags', hasMany: true, label: '标签' },
    { name: 'relatedPosts', type: 'relationship', relationTo: 'posts', hasMany: true, maxRows: 6, label: '相关文章', admin: { description: '可选。最多 6 篇，不会自动根据标签填充。' } },
    { name: 'seo', type: 'group', label: '搜索引擎信息（可选）', fields: [
      { name: 'title', type: 'text', label: '搜索标题', admin: { description: '留空时前端可使用文章标题。' } },
      { name: 'description', type: 'textarea', label: '搜索描述', admin: { description: '留空时前端可使用摘要。' } },
    ] },
    publishedAtField,
  ],
}
