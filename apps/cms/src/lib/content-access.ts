import type { Access, CollectionConfig, Field, Where } from 'payload'

export const isAdmin: Access = ({ req }) => req.user?.collection === 'users'
export const publicRead: Access = () => true
export const publishedRead: Access = ({ req }): boolean | Where => req.user?.collection === 'users' ? true : {
  and: [
    { _status: { equals: 'published' } },
    { publishedAt: { less_than_equal: new Date().toISOString() } },
  ],
}
export const adminWrites = { create: isAdmin, update: isAdmin, delete: isAdmin }
export const editorialAccess: CollectionConfig['access'] = {
  ...adminWrites, read: publishedRead, readVersions: isAdmin,
}
export const draftVersions = { drafts: true, maxPerDoc: 30 }
export const publishedAtField: Field = {
  name: 'publishedAt', label: '发布时间', type: 'date',
  hooks: {
    beforeChange: [({ value, data, originalDoc }) => {
      if ((data?._status ?? originalDoc?._status) !== 'published' || value) return value
      return originalDoc?.publishedAt || new Date().toISOString()
    }],
  },
  admin: { description: '只有状态为「已发布」且此时间已到，访客才可读取。发布时留空会自动填写首次发布时间；已填写的未来时间保持不变，不会自动把草稿改成已发布。', date: { pickerAppearance: 'dayAndTime' } },
}
