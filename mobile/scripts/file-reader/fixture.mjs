import {deflateRawSync,crc32} from 'node:zlib'
// Small OOXML test fixture. Both stored and DEFLATE members, sparse cells, hidden sheets and formulas.
export function fixture(){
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
