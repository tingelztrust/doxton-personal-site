import type { CollectionConfig } from 'payload'
import { editorialAccess, draftVersions, publishedAtField } from '../lib/content-access'

export const Moments: CollectionConfig = {
  slug: 'moments',
  labels: { singular: '动态', plural: '动态' },
  admin: { useAsTitle: 'title', group: '内容管理', defaultColumns: ['title', 'content', '_status', 'publishedAt'], listSearchableFields: ['title', 'content'], components: { beforeListTable: ['/components/MomentListControls#MomentListControls'] }, description: '按标题查找动态，正文摘要辅助识别；支持同时搜索标题与正文。保存草稿不对外公开。' },
  access: editorialAccess,
  versions: draftVersions,
  fields: [
    { name: 'title', type: 'text', label: '标题', admin: { description: '可选；填写后会在前台显示为动态标题，不填则保留为无标题短动态。', components: { Cell: '/components/MomentCells#MomentTitleCell' } } },
    { name: 'content', type: 'textarea', label: '正文', required: true, admin: { components: { Cell: '/components/MomentCells#MomentSummaryCell' } } },
    { name: 'images', type: 'upload', relationTo: 'media', hasMany: true, label: '配图', admin: { description: '公开展示的图片需在图片素材中设为公开。' } },
    publishedAtField,
  ],
}
