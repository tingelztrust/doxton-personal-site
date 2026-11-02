'use client'
import React,{useEffect,useMemo,useState} from 'react'
import {TextField,useDocumentInfo,useField,useFormFields} from '@payloadcms/ui'
import {slugify} from '../lib/slug'
export function SlugField(props:React.ComponentProps<typeof TextField>){
 const {id}=useDocumentInfo()
 const {value,setValue}=useField<string>({path:props.path})
 const title=useFormFields(([fields])=>fields.title?.value||fields.name?.value)
 const [manual,setManual]=useState(false)
 const generated=useMemo(()=>typeof title==='string'&&title.trim()?slugify(title):'',[title])
 useEffect(()=>{if(!id&&!manual&&generated&&generated!==value)setValue(generated)},[id,manual,generated,value,setValue])
 return <div className="tt-slug"><TextField {...props} field={{...props.field,admin:{...props.field.admin,readOnly:!manual}}}/><button type="button" className="tt-text-button" onClick={()=>setManual(v=>!v)}>{manual?'锁定网址标识':id?'手动修改网址':'手动设置网址'}</button><small>{id?'修改标题不会改变已有网址；手动修改网址后旧链接可能失效。':manual?'自定义短网址；只用文字、数字、短横线或下划线。':'根据标题自动生成，无需填写。'}</small></div>
}
