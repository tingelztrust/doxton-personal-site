import type {GlobalConfig} from 'payload'
import {isAdmin,publicRead} from '../lib/content-access'
export const License:GlobalConfig={slug:'license',label:'开源协议',admin:{group:'站点管理',description:'MIT 适用于项目源码。这里维护文章、图片与音乐等内容的授权说明；不要填写秘密。'},access:{read:publicRead,update:isAdmin},fields:[
 {name:'title',type:'text',label:'页面标题',defaultValue:'开源协议与内容授权',required:true},
 {name:'intro',type:'textarea',label:'开源说明',defaultValue:'本网站使用的项目源码以 MIT License 开源，可使用、复制、修改、合并、发布、分发、再许可和销售；分发时须保留原版权与许可声明。软件按原样提供，不作保证。'},
 {name:'contentNotice',type:'textarea',label:'内容与第三方素材授权',defaultValue:'MIT 仅覆盖本项目源码，不自动授予网站文章、访客留言、图片、音乐、商标及其他第三方素材的版权。原创内容如无另行说明，版权归作者所有；转载或商用请先取得相应授权。访客荐歌不代表本站获得音源传播许可。'},
 {name:'content',type:'richText',label:'补充说明（可选）'}]}
