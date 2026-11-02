'use client'
import React, { useEffect, useRef, useState } from 'react'
import { useListQuery, usePreferences, useTableColumns } from '@payloadcms/ui'
import { isLegacyMomentColumns, momentColumns } from '../lib/moment-list'

const preference = 'tt-moments-title-list-v1'
export function MomentListControls() {
  const { columns } = useTableColumns()
  const { refineListData } = useListQuery()
  const { getPreference, setPreference } = usePreferences()
  const checked = useRef(false)
  const busy = useRef(false)
  const [notice, setNotice] = useState('')
  const ready = columns.length > 0
  const restore = async () => {
    if (busy.current) return
    busy.current = true
    try {
      await refineListData({ columns: [...momentColumns] })
      await setPreference(preference, true)
      setNotice('已恢复标题、正文摘要、状态和发布时间。')
    } catch { setNotice('列表恢复失败，请重试。') }
    finally { busy.current = false }
  }
  useEffect(() => {
    if (!ready || checked.current) return
    checked.current = true
    let cancelled = false
    void (async () => {
      try {
        if (await getPreference<boolean>(preference) || cancelled) return
        const explicit = new URLSearchParams(window.location.search).has('columns')
        const active = columns.filter(column => column.active).map(column => column.accessor)
        if (!explicit && isLegacyMomentColumns(active)) {
          await refineListData({ columns: [...momentColumns] })
          if (!cancelled) setNotice('旧版正文列表已更新为标题优先；仍可自行调整列。')
        }
        if (!cancelled) await setPreference(preference, true)
      } catch { if (!cancelled) setNotice('旧列表偏好未自动更新，可点击恢复默认列表。') }
    })()
    return () => { cancelled = true; checked.current = false }
  }, [ready])
  return <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
    <button type="button" onClick={() => void restore()}>恢复默认列表</button>
    <small>标题用于识别动态，正文仅显示摘要。</small>
    {notice && <small role="status">{notice}</small>}
  </div>
}
