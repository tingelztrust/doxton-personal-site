'use client'
import React, { useEffect, useRef, useState } from 'react'
import { useListQuery, useTableColumns } from '@payloadcms/ui'

const defaults = ['title', '_status', 'publishedAt']
export function PostColumnsGuard() {
  const { columns } = useTableColumns()
  const { refineListData } = useListQuery()
  const recovering = useRef(false)
  const [error, setError] = useState(false)
  const empty = columns.length > 0 && !columns.some(column => column.active)
  const restore = async () => {
    if (recovering.current) return
    recovering.current = true
    setError(false)
    try { await refineListData({ columns: [...defaults] }) }
    catch { setError(true) }
    finally { recovering.current = false }
  }
  useEffect(() => {
    if (empty) void restore()
  }, [empty]) // Recover once when the last visible column is hidden, including stale URLs.
  return <div style={{ marginBottom: 12 }}>
    <button type="button" onClick={() => void restore()}>恢复默认列（标题 / 状态 / 发布时间）</button>
    {empty && <span role="status">{error ? '自动恢复失败，请点击恢复默认列重试。' : '正在恢复可见列…'}</span>}
  </div>
}
