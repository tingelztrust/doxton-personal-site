import mammoth from 'mammoth'
import yauzl from 'yauzl'
import { parseHTML } from 'linkedom'
import sharp from 'sharp'
import { safeExternalURL } from '../lib/content-validation'
export type Node = { type: string; version: number; children?: Node[]; [key: string]: unknown }
export const textNode = (text: string, format = 0): Node => ({ type: 'text', version: 1, text, format, detail: 0, mode: 'normal', style: '' })
export const element = (type: string, children: Node[], extra = {}): Node => ({ type, version: 1, children, direction: null, format: '', indent: 0, ...extra })
export type ImportImage = { bytes: Buffer; mime: string; name: string; alt: string }
const MAX = 5 * 1024 * 1024
async function checkZip(bytes: Buffer) {
 await new Promise<void>((resolve, reject) => {
  yauzl.fromBuffer(bytes, { lazyEntries: true, validateEntrySizes: true }, (err, zip) => {
   if (err || !zip) return reject(new Error('DOCX 压缩包损坏'))
   let total = 0, count = 0
   const fail = () => { zip.close(); reject(new Error('DOCX 解压大小、文件数量或压缩比例超过安全限制')) }
   zip.on('error', reject)
   zip.on('entry', entry => {
    total += entry.uncompressedSize
    if (++count > 1000 || total > 30 * 1024 * 1024 || entry.uncompressedSize > 10 * 1024 * 1024 || entry.uncompressedSize > Math.max(1024 * 1024, entry.compressedSize * 200) || entry.generalPurposeBitFlag & 1) return fail()
    // Decompress every entry with yauzl's actual-size validation before Mammoth sees it.
    if (/\/$/.test(entry.fileName)) return zip.readEntry()
    zip.openReadStream(entry, (error, stream) => {
     if (error || !stream) { zip.close(); return reject(new Error('DOCX 文件损坏')) }
     let actual = 0
     stream.on('data', chunk => { actual += chunk.length; if (actual > entry.uncompressedSize || actual > 10 * 1024 * 1024) { stream.destroy(); fail() } })
     stream.on('error', error => { zip.close(); reject(error) }); stream.on('end', () => zip.readEntry())
    })
   }); zip.on('end', resolve); zip.readEntry()
  })
 })
}
function fromHTML(html: string): Node[] {
 const { document } = parseHTML(`<html><body>${html}</body></html>`)
 const walk = (node: any, format = 0): Node[] => {
  if (node.nodeType === 3) return node.textContent ? [textNode(node.textContent, format)] : []
  const tag = node.localName
  if (['script','style','iframe','object','svg'].includes(tag)) return []
  const next = format | (['b','strong'].includes(tag) ? 1 : 0) | (['i','em'].includes(tag) ? 2 : 0) | (tag === 'u' ? 8 : 0) | (['s','del'].includes(tag) ? 4 : 0)
  const children = Array.from(node.childNodes || []).flatMap(n => walk(n, next))
  if (tag === 'br') return [{type:'linebreak',version:1}]
  if (tag === 'img') { const src = node.getAttribute('src') || ''; return /^import-image:\d+$/.test(src) ? [{type:'import-image',version:1,index:Number(src.split(':')[1])}] : [] }
  if (tag === 'p') return [element('paragraph', children, {textFormat:0,textStyle:''})]
  if (/^h[1-6]$/.test(tag)) return [element('heading',children,{tag})]
  if (tag === 'blockquote') return [element('quote',children)]
  if (tag === 'ul' || tag === 'ol') return [element('list',children,{tag,listType:tag==='ol'?'number':'bullet',start:1})]
  if (tag === 'li') return [element('listitem',children,{value:Array.from(node.parentNode.children).indexOf(node)+1})]
  if (tag === 'a') { const url=node.getAttribute('href'); return safeExternalURL(url)===true ? [element('link',children,{fields:{linkType:'custom',url,newTab:false}})] : children }
  if (tag === 'table') return [element('table',children)]
  if (tag === 'tr') return [element('tablerow',children)]
  if (tag === 'td' || tag === 'th') return [element('tablecell', children.some(n=>n.type==='paragraph')?children:[element('paragraph',children)],{colSpan:1,rowSpan:1,headerState:tag==='th'?1:0,backgroundColor:null})]
  return children
 }
 return Array.from(document.body.childNodes).flatMap(n=>walk(n))
}
export async function parseDocument(bytes: Buffer, filename: string) {
 if (bytes.length > MAX) throw new Error('文件不能超过 5 MB')
 const images: ImportImage[] = []
 if (/\.docx$/i.test(filename)) {
  await checkZip(bytes)
  const result = await mammoth.convertToHtml({buffer:bytes}, {
   externalFileAccess: false,
   styleMap:["p[style-name='Quote'] => blockquote:fresh"],
   convertImage: mammoth.images.imgElement(async image => {
    if (images.length >= 20) throw new Error('DOCX 最多允许 20 张图片')
    const raw = await image.read(); if (raw.length > MAX) throw new Error('嵌入图片超过 5 MB')
    const metadata = await sharp(raw,{limitInputPixels:20000000}).metadata()
    if (!['png','jpeg','webp','gif','avif'].includes(metadata.format || '')) throw new Error('DOCX 图片格式不支持；请使用 PNG/JPEG/WebP/GIF/AVIF')
    // Re-encode to strip metadata and reject polyglots / malformed data before any Media writes.
    const clean = await sharp(raw,{limitInputPixels:20000000}).png().toBuffer()
    if (clean.length > MAX) throw new Error('转换后图片超过 5 MB')
    const index=images.length; images.push({bytes:clean,mime:'image/png',name:`document-image-${index+1}.png`,alt:(image as typeof image & {altText?:string}).altText || `文档图片 ${index+1}`})
    return {src:`import-image:${index}`}
   }),
  })
  // Mammoth converts image callback exceptions into error messages; never accept partial imports.
  const fatal = result.messages.find(message => message.type === 'error')
  if (fatal) throw new Error(fatal.message || 'DOCX 图片转换失败')
  const children=fromHTML(result.value)
  if (!children.length) throw new Error('文档没有可导入的正文')
  return {content:{root:element('root',children)},images,warnings:result.messages.map(()=> '部分 Word 样式已转换为基础格式；请检查导入结果。')}
 }
 if (!/\.txt$/i.test(filename)) throw new Error('请选择 .docx 或 .txt 文件')
 let text: string
 try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { throw new Error('TXT 必须保存为 UTF-8 编码，请重新另存为 UTF-8。') }
 if (text.includes('\0')) throw new Error('TXT 含有不支持的二进制字符')
 if (!text.trim()) throw new Error('文档没有可导入的正文')
 const children = text.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(p => element('paragraph', p.split('\n').flatMap((line, i) => i ? [{type:'linebreak',version:1},textNode(line)] : [textNode(line)])))
 return { content: { root: element('root', children) }, images, warnings: [] as string[] }
}
