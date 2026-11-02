import path from 'node:path'
import type { CollectionConfig } from 'payload'
import { validateMediaUpload } from '../lib/media-validation'
import { adminWrites } from '../lib/content-access'

export const Media: CollectionConfig = {
  slug: 'media',
  hooks: { beforeOperation: [validateMediaUpload] },
  labels: { singular: '媒体素材', plural: '媒体素材' },
  admin: { useAsTitle: 'alt', listSearchableFields: ['alt', 'title', 'filename'], group: '附加内容', description: '图片和音频默认私密，仅管理员可查看和下载。确认需要公开后再切换可见范围；文章发布不会自动公开素材。' },
  access: {
    ...adminWrites,
    // Payload 的文件下载端点同样执行 read 并按文件名和此条件查询，不要绕过。
    read: ({ req }) => req.user?.collection === 'users' ? true : { visibility: { equals: 'public' } },
  },
  fields: [
    { name: 'alt', type: 'text', required: true, label: '素材描述', admin: { description: '描述图片内容，供无障碍阅读和图片加载失败时使用。' } },
    { name: 'visibility', type: 'select', required: true, defaultValue: 'private', index: true, label: '可见范围', options: [
      { label: '私密（仅管理员）', value: 'private' },
      { label: '公开（任何人可查看和下载）', value: 'public' },
    ], admin: { description: '草稿素材请保持私密。公开图片不能包含敏感信息；改回私密无法撤回访客已下载或外部缓存的副本。' } },
  ],
  upload: {
    staticDir: path.resolve(process.cwd(), 'media'),
    mimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/flac', 'audio/mp4', 'audio/x-m4a'],
  },
}
