import {chromium,webkit} from '@playwright/test'
import {existsSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {deflateRawSync,crc32} from 'node:zlib'
import assert from 'node:assert/strict'

const out=resolve(process.argv[2]||'output/file-reader')
const artifact=pathToFileURL(resolve(out,'TenAceIQ-File-Reader.html')).href
// Small OOXML test fixture. Both stored and DEFLATE members, sparse cells, hidden sheets and formulas.
function fixture(){
  const items={
    'xl/workbook.xml':'<workbook xmlns:r="urn:relationships"><sheets><sheet name="Schedule" r:id="A"/><sheet name="Hidden" state="hidden" r:id="C"/><sheet name="Roster" r:id="B"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="A" Type="urn:rel/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="B" Type="urn:rel/worksheet" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
    'xl/sharedStrings.xml':'<sst><si><t>Date</t></si><si><r><t>Hill</t></r><r><t>side</t></r></si></sst>',
    'xl/worksheets/sheet1.xml':'<worksheet><cols><col hidden="1" min="7" max="7"/></cols><sheetData><row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" t="inlineStr"><is><t>Start time</t></is></c><c r="D3" t="str"><v>Location</v></c><c r="E3" t="str"><v>Opponent</v></c></row><row r="6"><c r="A6"><v>44927</v></c><c r="B6"><v>0.75</v></c><c r="D6" t="s"><v>1</v></c><c r="E6" t="str"><v>Hawks</v></c><c r="F6"><f>1+1</f><v>2</v></c><c r="G6" t="str"><v>PRIVATE</v></c></row><row hidden="1" r="7"><c t="str"><v>PRIVATE</v></c></row></sheetData></worksheet>',
    'xl/worksheets/sheet2.xml':'<worksheet><sheetData><row r="1"><c t="str"><v>Full name</v></c></row><row r="2"><c t="str"><v>Lee Bell</v></c></row></sheetData></worksheet>'
  }
  const chunks=[],cd=[]
  let offset=0
  for(const [name,str] of Object.entries(items)){
    const filename=Buffer.from(name),src=Buffer.from(str),data=offset?deflateRawSync(src):src
    const record=Buffer.alloc(30)
    record.writeUInt32LE(0x04034b50)
    record.writeUInt16LE(20,4)
    record.writeUInt16LE(offset?8:0,8)
    record.writeUInt32LE(crc32(src),14)
    record.writeUInt32LE(data.length,18)
    record.writeUInt32LE(src.length,22)
    record.writeUInt16LE(filename.length,26)
    const item=Buffer.alloc(46)
    item.writeUInt32LE(0x02014b50)
    record.copy(item,6,4)
    item.writeUInt32LE(offset,42)
    cd.push(item,filename)
    chunks.push(record,filename,data)
    offset+=record.length+filename.length+data.length
  }
  const end=Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(cd.length/2,8)
  end.writeUInt16LE(cd.length/2,10)
  end.writeUInt32LE(Buffer.concat(cd).length,12)
  end.writeUInt32LE(offset,16)
  return Buffer.concat([...chunks,...cd,end])
}
for(const engine of [webkit,chromium]){
  const b=await engine.launch(engine===chromium&&!existsSync(chromium.executablePath())?{channel:'msedge'}:{})
  try{
    const page=await b.newPage({viewport:{width:390,height:844},acceptDownloads:true})
    page.setDefaultTimeout(6000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(/^https?:/,route=>{errors.push('External request');return route.abort()})
    const check=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const shot=async name=>page.screenshot({path:resolve(out,name+'.png'),fullPage:true})
    const load=async (name,buffer)=>{
      await page.goto(artifact)
      await page.setInputFiles('#source',{name,mimeType:'application/octet-stream',buffer})
      assert.equal(await page.isDisabled('#read'),true)
      await page.check('#permission')
      await page.click('#read')
      await page.waitForFunction(()=>document.querySelector('#review')||!document.querySelector('#message').textContent.includes('Reading'))
    }
    await page.goto(artifact)
    await shot('start')
    await page.click('#sample')
    assert.equal(await page.inputValue('#header'),'1')
    await page.click('#review')
    assert.equal(await page.isDisabled('#save'),true)
    await shot('review')
    await page.click('[data-edit="4"]')
    await page.fill('#field-time','16:30')
    await page.fill('#field-address','Court 3 & Park')
    const url=new URL(await page.locator('#maps a').last().getAttribute('href'))
    assert.equal(url.searchParams.get('query'),'Eastfield Park, Court 3 & Park')
    await page.click('#apply')
    await page.click('[data-edit="3"]')
    await page.fill('#field-address','1 Test Road')
    await page.check('#repeat')
    await page.click('#apply')
    await page.check('#confirmed')
    const event=page.waitForEvent('download')
    await page.click('#save')
    const json=JSON.parse(readFileSync(await (await event).path(),'utf8'))
    assert.equal(json.rows[1].time,'16:30')
    assert.equal(json.rows[2].address,'1 Test Road')
    assert.equal(json.rows[2].court,'3')
    assert.equal(json.rows.length,3)
    await page.setViewportSize({width:320,height:780})
    await load('team.xlsx',fixture())
    assert.equal(await page.textContent('#message'),'')
    await check()
    assert.equal(await page.locator('#sheet option').count(),2)
    assert.ok(!(await page.textContent('body')).includes('PRIVATE'))
    await page.selectOption('#sheet','1')
    assert.equal(await page.inputValue('#kind'),'roster')
    await page.selectOption('#sheet','0')
    await page.click('#review')
    assert.match(await page.textContent('.tile'),/2023-01-01.*18:00.*Hillside/)
    await check()
    await load('team.csv',Buffer.from('Who,Team,Skip\n"<img src=x onerror=alert(1)>",A,private\n"<img src=x onerror=alert(1)>",A,private'))
    await page.selectOption('[data-col="0"]','player')
    await page.click('#review')
    assert.equal(await page.locator('#app img').count(),0)
    assert.match(await page.textContent('#app'),/Duplicate of row 2/)
    await page.click('[data-edit="3"]')
    await page.click('#skip')
    await page.check('#confirmed')
    await check()
    await page.setViewportSize({width:1120,height:840})
    await load('roster.csv',Buffer.from('Player,Team\n'+Array.from({length:125},(_,i)=>'Player '+i+',JV').join('\n')))
    await page.click('#review')
    assert.match(await page.textContent('#app'),/125 ready/)
    await page.click('#next')
    await check()
    await load('bad.xlsx',Buffer.from('BAD'))
    assert.match(await page.textContent('#message'),/damaged/)
    assert.deepEqual(errors,[])
    console.log(engine.name(),'offline checks passed')
  }finally{await b.close()}
}
