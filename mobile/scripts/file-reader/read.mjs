import {infer,suggest} from './interpret.mjs'

const mb = 1024 * 1024
const maxRows = 1500, maxColumns = 80
const utf8 = new TextDecoder('utf-8', {fatal:true})
function requireValue(valid, message='This workbook is damaged or unsupported. Save a new .xlsx or CSV and try again.') {
  if (!valid) throw Error(message)
}
function append(rows, number, values) {
  requireValue(values.length <= maxColumns, 'Choose a table with up to 80 columns.')
  requireValue(values.every(v=>String(v).length<=4000), 'A cell exceeds 4,000 characters. Shorten it and try again.')
  if (!values.some(v=>String(v).trim())) return
  requireValue(rows.length < maxRows, 'Split this sheet into files with up to 1,500 nonempty rows each.')
  rows.push({number, values})
}

// Inspect unquoted separators, including exports with a title above the headings.
function delimiter(text) {
  const counts = [0,0,0], choices = [',','\t',';']
  for (let i=0,quoted=false,lines=0;i<text.length && lines<25;i++) {
    const char = text[i]
    if (char==='"') quoted=!quoted
    if (!quoted && char==='\n') lines++
    const index=choices.indexOf(char)
    if (!quoted && index>=0) counts[index]++
  }
  return choices[counts.indexOf(Math.max(...counts))]
}
export function readText(source, separator) {
  const text=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  requireValue(!text.includes('\0'),'Save the text file as UTF-8 CSV and try again.')
  const sep=separator||delimiter(text), rows=[]
  let values=[], cell='', quoted=false, closed=false, number=1
  for(let i=0;i<=text.length;i++){
    const c=i===text.length?'\n':text[i]
    if(quoted){
      if(c==='"' && text[i+1]==='"'){cell+='"';i++}
      else if(c==='"'){quoted=false;closed=true}
      else cell+=c
    }else if(c===sep||c==='\n'){
      values.push(cell.trim());cell='';closed=false
      requireValue(values.length<=maxColumns,'Choose a table with up to 80 columns.')
      if(c==='\n'){append(rows,number++,values);values=[]}
    }else if(c==='"'&&!cell.trim()&&!closed){quoted=true;cell=''}
    else if(closed)requireValue(!c.trim(),'Check the quotation marks in row '+number+'.')
    else cell+=c
    requireValue(cell.length<=4000,'A cell exceeds 4,000 characters. Check the quotation marks.')
  }
  requireValue(!quoted,'Unclosed quotation marks in row '+number+'.')
  return rows
}

function crc32(bytes) {
  let crc=-1
  for(const byte of bytes){
    crc^=byte
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  return (~crc)>>>0
}
// Read only named OOXML parts in memory. No extraction, formula execution or link resolution.
function archive(bytes) {
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
  const u16=i=>data.getUint16(i,true), u32=i=>data.getUint32(i,true)
  let end=bytes.length-22
  while(end>=0 && end>=bytes.length-65557 && u32(end)!==0x06054b50)end--
  requireValue(end>=0 && u32(end)===0x06054b50 && u16(end+4)===0 && u16(end+6)===0)
  const count=u16(end+10), entries=new Map()
  let offset=u32(end+16), used=0
  requireValue(count<=512 && offset+u32(end+12)===end)
  for(let i=0;i<count;i++){
    requireValue(offset+46<=end && u32(offset)===0x02014b50)
    const start=offset+46, next=start+u16(offset+28)
    const name=utf8.decode(bytes.subarray(start,next))
    requireValue(!entries.has(name)&&!name.includes('..')&&!(u16(offset+8)&1))
    entries.set(name,offset)
    offset=next+u16(offset+30)+u16(offset+32)
  }
  requireValue(offset===end && ![...entries.keys()].some(n=>/vbaproject\.bin$/i.test(n)))
  async function part(name) {
    const at=entries.get(name)
    requireValue(at!==undefined)
    const size=u32(at+24), length=u32(at+20), method=u16(at+10), local=u32(at+42)
    used+=size
    requireValue(size<=6*mb && used<=16*mb,'This workbook expands beyond the preview limit. Export one sheet as CSV.')
    requireValue(local+30<=end && u32(local)===0x04034b50 && (method===8||method===0))
    const start=local+30+u16(local+26)+u16(local+28)
    requireValue(start+length<=end)
    const packed=bytes.subarray(start,start+length)
    let raw=packed
    if(method===8){
      const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
      raw=new Uint8Array(size)
      let written=0
      for(;;){
        const {done,value}=await reader.read()
        if(done)break
        if(written+value.length>size){await reader.cancel();throw Error('Invalid Excel part size.')}
        raw.set(value,written);written+=value.length
      }
      requireValue(written===size)
    }
    requireValue(raw.length===size&&crc32(raw)===u32(at+16))
    const text=utf8.decode(raw)
    requireValue(!/<!DOCTYPE|<!ENTITY/i.test(text)&&text.split('<',200001).length<=200000)
    const doc=new DOMParser().parseFromString(text,'application/xml')
    requireValue(!doc.getElementsByTagName('parsererror').length)
    return doc
  }
  return {part,has:name=>entries.has(name)}
}
const nodes=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag))
const richText=node=>nodes(node,'t').map(n=>n.textContent).join('').trim()
async function workbook(bytes) {
  const zip=archive(bytes)
  const book=await zip.part('xl/workbook.xml')
  const is1904=['true','1'].includes(nodes(book,'workbookPr')[0]?.getAttribute('date1904'))
  const rels=nodes(await zip.part('xl/_rels/workbook.xml.rels'),'Relationship')
  const strings=zip.has('xl/sharedStrings.xml')?nodes(await zip.part('xl/sharedStrings.xml'),'si').map(richText):[]
  const sheets=[]
  for(const sheet of nodes(book,'sheet')){
    if(![null,'visible'].includes(sheet.getAttribute('state')))continue
    const id=Array.from(sheet.attributes).find(a=>a.localName==='id')?.value
    const rel=rels.find(r=>r.getAttribute('Id')===id)
    if(!rel||!rel.getAttribute('Type')?.endsWith('/worksheet')||rel.getAttribute('TargetMode')==='External')continue
    const target=rel.getAttribute('Target')||''
    const name=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'')
    requireValue(/^xl\/worksheets\/[^/]+\.xml$/.test(name))
    const xml=await zip.part(name), rows=[], hidden=new Set()
    let omitted=0, skipped=0
    for(const col of nodes(xml,'col')){
      if(!['true','1'].includes(col.getAttribute('hidden')))continue
      for(let i=Math.max(1,Number(col.getAttribute('min')));i<=Math.min(maxColumns,Number(col.getAttribute('max')));i++)hidden.add(i-1)
    }
    let last=0
    for(const row of nodes(xml,'row')){
      const number=Number(row.getAttribute('r')||last+1)
      requireValue(Number.isInteger(number)&&number>last&&number<=1048576)
      last=number
      if(['true','1'].includes(row.getAttribute('hidden'))){skipped++;continue}
      const values=[]
      for(const cell of nodes(row,'c')){
        const ref=cell.getAttribute('r')?.match(/^([A-Z]+)\d+$/)?.[1]
        const col=ref?[...ref].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1:values.length
        if(hidden.has(col))continue
        const type=cell.getAttribute('t')
        const raw=nodes(cell,'v')[0]?.textContent??''
        if(nodes(cell,'f').length||type==='e'){omitted++;continue}
        if(type==='s')requireValue(/^\d+$/.test(raw)&&Number(raw)<strings.length)
        const value=type==='s'?strings[Number(raw)]:type==='inlineStr'?richText(cell):
          type==='b'?(raw==='1'?'Yes':'No'):(!type||type==='n')&&raw!==''&&Number.isFinite(Number(raw))?Number(raw):raw.trim()
        if(value==='')continue
        requireValue(col>=0 && col<maxColumns,'Choose a table within the first 80 columns.')
        values[col]=value
      }
      append(rows,number,values)
    }
    if(rows.length)sheets.push({name:sheet.getAttribute('name'),rows,is1904,omitted,skipped,hidden:hidden.size})
  }
  return sheets
}
// Some spreadsheet exports are a web page saved as .xls. Keep all nodes in
// inert template content. Only plain cell text ever leaves this function.
function tableSheets(text){
  requireValue(/^\s*(?:<!doctype\s+html\b|<html\b|<table\b|<head\b|<body\b)/i.test(text)&&!text.includes('\0'),
    'This .xls isn’t a table export. Open it in Excel and save as .xlsx or CSV.')
  requireValue(text.split('<',100001).length<=100000,'Too many elements. Save just the table as CSV.')
  const template=document.implementation.createHTMLDocument('').createElement('template')
  // Preserve visibility hints as data. Never ask the WebView to apply file CSS.
  template.innerHTML=text.replace(/<[a-z][^<>]*>/gi,tag=>tag.replace(/(\s)style(?=\s*=)/gi,'$1data-export-style'))
  const content=template.content
  for(const el of content.querySelectorAll('script,style,link,svg,math,img,iframe,object,embed,input,select,textarea,button,template,noscript'))el.remove()
  for(const el of content.querySelectorAll('[data-export-style],[style]')){
    const css=el.getAttribute('data-export-style')||el.getAttribute('style')||''
    if(/(?:^|;)\s*(display\s*:\s*none|visibility\s*:\s*(hidden|collapse)|mso-hide\s*:\s*all)\b/i.test(css))el.setAttribute('hidden','')
  }
  for(const el of content.querySelectorAll('br'))el.replaceWith(' ')
  const tables=[...content.querySelectorAll('table')],sheets=[]
  requireValue(tables.length<=128,'Too many tables. Save just the roster or schedule as CSV.')
  // Process nested tables first so a layout table never duplicates their records.
  for(let i=tables.length-1;i>=0;i--){
    const table=tables[i]
    if(table.closest('[hidden]')||!table.rows)continue
    const rows=[]
    let omitted=0,skipped=0,merged=false,number=0
    for(const tr of table.rows){
      number++
      if(tr.closest('[hidden]')){skipped++;continue}
      const values=[]
      for(const cell of tr.cells){
        requireValue(values.length+cell.colSpan<=maxColumns,'Choose a table with up to 80 columns.')
        if(cell.rowSpan!==1)merged=true
        const formula=cell.hasAttribute('x:fmla')||cell.hasAttribute('data-formula')
        if(cell.hidden||formula)omitted++
        for(const el of cell.querySelectorAll('[hidden]'))el.remove()
        values.push(cell.hidden||formula?'':cell.textContent.replace(/\s+/g,' ').trim())
        for(let j=1;j<cell.colSpan;j++)values.push('')
      }
      append(rows,number,values)
    }
    table.remove()
    if(rows.length<2)continue
    const {kind,header}=infer(rows)
    const {mapping,guesses}=suggest(rows,header,kind)
    const primary=kind==='schedule'?mapping.includes('date')&&mapping.some(k=>['opponent','venue','time'].includes(k)):
      mapping.some(k=>['player','first','last'].includes(k))
    if(!primary||header<0||header+1===rows.length)continue
    const name=(kind==='schedule'?'Schedule':'Roster')+' · Table '+(i+1)
    sheets.push({name,rows,table:true,merged,omitted,skipped,hidden:0,headings:mapping.filter(Boolean).length-guesses.length})
  }
  requireValue(sheets.length,'No roster or schedule table found. Save the table with column headings as .xlsx or CSV.')
  return sheets.sort((a,b)=>b.headings-a.headings||b.rows.length-a.rows.length)
}
export async function readFile(file){
  requireValue(file.size<=5*mb,'Choose a file up to 5 MB.')
  requireValue(/\.(xlsx?|csv|tsv)$/i.test(file.name),'Choose an .xlsx, .xls table export, CSV or TSV file.')
  requireValue(file.size,'This file is empty.')
  const bytes=new Uint8Array(await file.arrayBuffer())
  let sheets
  if(/\.xlsx$/i.test(file.name))sheets=await workbook(bytes)
  else{
    const encoding=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8'
    let text
    const table=/\.xls$/i.test(file.name)
    try{text=new TextDecoder(encoding,{fatal:true}).decode(bytes)}catch{
      if(!table)throw Error('Save the file as UTF-8 CSV and try again.')
      text=new TextDecoder('windows-1252').decode(bytes)
    }
    sheets=table?tableSheets(text):[{name:file.name,rows:readText(text,/\.tsv$/i.test(file.name)?'\t':undefined)}]
  }
  requireValue(sheets.some(s=>s.rows.length),'No visible data found. Check for hidden rows, blank sheets or formulas.')
  return sheets
}
