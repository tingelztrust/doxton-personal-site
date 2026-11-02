'use client'
import React from 'react'
import { DefaultCell } from '@payloadcms/ui'
import type { DefaultCellComponentProps } from 'payload'
import { bodySummary, momentTitle } from '../lib/moment-list'

export function MomentTitleCell(props: DefaultCellComponentProps) {
  return <DefaultCell {...props} cellData={momentTitle({ ...props.rowData, title: props.cellData })} />
}

export function MomentSummaryCell(props: DefaultCellComponentProps) {
  return <DefaultCell {...props} cellData={bodySummary(props.cellData)} />
}
