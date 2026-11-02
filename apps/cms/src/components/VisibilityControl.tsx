'use client'
import React,{useEffect,useState} from 'react'
import {useDocumentInfo,useField} from '@payloadcms/ui'
export function VisibilityControl(){
 const {value:enabled,setValue:setEnabled}=useField<boolean>({path:'enabled'})
 const {value:isPublic,setValue:setPublic}=useField<boolean>({path:'public'})
 const {collectionSlug}=useDocumentInfo()
 const [featureOff,setFeatureOff]=useState(false)
 useEffect(()=>{const c=new AbortController();void fetch('/api/globals/site-settings?depth=0',{credentials:'same-origin',signal:c.signal,cache:'no-store'}).then(r=>r.ok?r.json():null).then(s=>{if(s&&!c.signal.aborted)setFeatureOff(s.features?.music!==true)}).catch(()=>{});return()=>c.abort()},[collectionSlug])
 const show=enabled===true&&isPublic===true
 function choose(value:boolean){setEnabled(value);setPublic(value)}
 return <fieldset className="tt-visibility"><legend>网站展示</legend><label><input type="radio" name="tt-visibility" checked={!show} onChange={()=>choose(false)}/>不公开展示</label><label><input type="radio" name="tt-visibility" checked={show} onChange={()=>choose(true)}/>公开展示</label><small>保存后生效。素材权限独立控制；此处不会自动公开私密音频或图片。</small>{featureOff&&<p>站点总开关当前关闭，开启此条目后仍不会展示。<a href="/admin/globals/site-settings">前往功能开关 ↗</a></p>}</fieldset>
}
