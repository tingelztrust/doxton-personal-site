'use client'
import React, { useRef, useState } from 'react'
import { useForm } from '@payloadcms/ui'
export function DocumentImport() {
 const form=useForm(); const disabled=form.disabled
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [mode,setMode]=useState('append');const input=useRef<HTMLInputElement>(null)
 async function load(file:File) {
  if(file.size>5*1024*1024){setMessage('文件不能超过 5 MB');return}
  const before=form.getField('content')?.value
  if(mode==='replace' && before && !window.confirm('替换当前正文？未保存的正文将被替换；标题和其他字段不会改变。'))return
  setBusy(true);form.setDisabled(true);form.setProcessing(true);setMessage('正在解析文档，请稍候……')
  let cleanupToken:string|undefined
  try {
   const response=await fetch('/api/posts/import-document',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream','x-document-name':encodeURIComponent(file.name)},body:file})
   const data=await response.json();if(!response.ok)throw new Error(data.error||'导入失败')
   cleanupToken=data.cleanupToken
   const current=form.getField('content')
   if(JSON.stringify(current?.value)!==JSON.stringify(before))throw new Error('解析期间正文发生变化，已取消导入以保护当前内容')
   const old=before as {root?:{children?:unknown[]}}|undefined
   const value=mode==='append' && old?.root?.children?.length ? {...data.content,root:{...data.content.root,children:[...old.root.children,...data.content.root.children]}}:data.content
   // Payload 3.89 Lexical listens to initialValue identity, not setValue alone.
   // Updating both remounts its native editor while setModified keeps this unsaved.
   form.dispatchFields({type:'UPDATE',path:'content',...current,value,initialValue:structuredClone(value),valid:true})
   form.setModified(true)
   cleanupToken=undefined
   setMessage(`已导入正文，尚未保存或发布。图片默认私密。${data.warnings.join(' ')}`)
  }catch(error){
   if(cleanupToken){const response=await fetch('/api/posts/import-cleanup',{method:'POST',headers:{'x-import-cleanup':cleanupToken}});if(!response.ok)setMessage('媒体清理失败，请检查媒体库。')}
   setMessage(previous=>`${previous.includes('清理失败')?previous:''}${error instanceof Error?error.message:'导入失败'}；当前正文未修改。`)
  }finally{setBusy(false);form.setDisabled(false);form.setProcessing(false);if(input.current)input.current.value=''}
 }
 return <section style={{border:'1px solid var(--theme-elevation-200)',padding:'16px',marginBottom:'24px',borderRadius:'6px'}} aria-label="导入文章正文">
  <strong>从 Word / TXT 导入正文</strong><p>导入后仍可在下方编辑器直接修改，不自动保存、发布或覆盖标题。仅支持 DOCX 和 UTF-8 TXT，最大 5 MB / 20 张图片。</p>
  <label>导入方式 <select value={mode} onChange={e=>setMode(e.target.value)} disabled={busy}><option value="append">追加到正文末尾</option><option value="replace">替换正文（再次确认）</option></select></label>{' '}
  <button type="button" disabled={busy||!!disabled} onClick={()=>input.current?.click()}>{busy?'正在导入……':'选择 DOCX / TXT 文件'}</button>
  <input ref={input} type="file" accept=".docx,.txt" hidden onChange={e=>{const file=e.target.files?.[0];if(file)void load(file)}}/>
  <p role="status" aria-live="polite">{message}</p>
 </section>
}
