export function slugify(input: unknown): string {
  const s = String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{Letter}\p{Number}-]+/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return s || `item-${Date.now().toString(36)}`
}

export const fillSlug = ({ data, originalDoc }: { data?: Record<string, unknown> | null; originalDoc?: Record<string, unknown> }) => {
  if (data && !data.slug && originalDoc?.slug) data.slug = originalDoc.slug
  if (data && !data.slug && typeof data.title === 'string') data.slug = slugify(data.title)
  if (data && !data.slug && typeof data.name === 'string') data.slug = slugify(data.name)
  return data
}
