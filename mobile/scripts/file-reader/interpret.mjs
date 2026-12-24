const dictionary={
  date:['Date','match date','event date','day','practice date','game date','start date','date time','scheduled date','schedule date','when','datetime','date and time','start datetime'],
  time:['Start time','start','time','match time','scheduled time','schedule time','event time','begins','practice time','time of day'],
  venue:['Venue','location','facility','site','club','place','facility name','courts','where','host site','venue name','location name','facility/match site','match site'],
  address:['Address','street','venue address','street address','location address','club address'],
  city:['City','town','city state','city state zip'],
  court:['Court','court no','court number','court assignment','court name','court id'],
  team:['Team','squad','our team','home','home team','team name','division','group','my team'],
  opponent:['Opponent','opponents','opponent team','opposing team','away team','visitor','visiting team','away','vs','opponent name'],
  player:['Player','player name','full name','name','athlete','athlete name','our player','player 1','players','student name','member name','home player','our players','participant'],
  partner:['Partner','doubles partner','player 2','partner name'],
  opposingPlayer:['Opposing player','away player','opponent player','opponent 1','opposing players','opponent players'],
  opposingPartner:['Opposing partner','away partner','opponent partner','opponent 2'],
  event:['Event','title','activity','type','event name','match type','description'],
  status:['Match status','status','fixture status','game status','schedule status','event status'],
  first:['First name','first','given name','firstname'],
  last:['Last name','last','family name','surname','lastname'],
  email:['Email','email address','e mail','player email','player e mail','player email address','e mail address','primary email','personal email','email 1 value'],
  phone:['Phone','phone number','phone no','cell','cell phone','mobile','mobile number','mobile phone','cell number','cell phone number','mobile phone number','primary phone','player phone','player phone number','player mobile','phone 1 value'],
  role:['Role','position','line','line number']
}
export const fields={
  schedule:['date','time','event','team','opponent','venue','address','city','court','status','player','partner','opposingPlayer','opposingPartner','role'],
  roster:['player','first','last','team','role','email','phone']
}
export const label=key=>dictionary[key][0]
const clean=v=>String(v??'').trim().replace(/\s+/g,' ')
const keyOf=v=>clean(v).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const aliases=new Map(Object.entries(dictionary).flatMap(([key,names])=>names.map(n=>[keyOf(n),key])))
const pad=n=>String(n).padStart(2,'0')
function calendar(year,month,day){
  if(year<1900||year>2200||month<1||month>12||day<1||day>new Date(Date.UTC(year,month,0)).getUTCDate())return ''
  return [year,pad(month),pad(day)].join('-')
}
function dateParts(value,order,epoch){
  if(typeof value==='number'){
    const days=Math.floor(value)
    if(days>=1&&days<=100000&&(epoch||days!==60)){
      const t=new Date((days-(epoch?24107:days<60?25568:25569))*86400000)
      return {date:t.toISOString().slice(0,10),time:days!==value?value-days:undefined}
    }
    return {}
  }
  const text=clean(value).replace(/^(?:mon|tue|wed|thu|fri|sat|sun)\w*,?\s+/i,'')
  const match=text.match(/^(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:[ T](.+))?$/i)
  if(!match){
    const named=text.match(/^([a-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})(?:\s+(.+))?$/i)
    if(!named)return {}
    const month='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(named[1].slice(0,3).toLowerCase())+1
    return {date:calendar(+named[3],month,+named[2]),time:named[4]}
  }
  const [,a,b,c,time]=match
  if(a.length===4)return {date:calendar(+a,+b,+c),time}
  if(c.length!==4)return {}
  if(!order&&+a<=12&&+b<=12&&+a!==+b)return {ambiguous:true,time}
  const dayFirst=order?order==='dmy':+a>12
  return {date:calendar(+c,dayFirst?+b:+a,dayFirst?+a:+b),time}
}
// Suggest an order only when at least one date requires it and none contradict it.
export function dateOrder(rows,column){
  let order=''
  for(const {values} of rows){
    const v=values[column]
    if(typeof v!=='string')continue
    const mdy=!!dateParts(v,'mdy').date,dmy=!!dateParts(v,'dmy').date
    if(mdy===dmy)continue
    const next=mdy?'mdy':'dmy'
    if(order&&next!==order)return ''
    order=next
  }
  return order
}
function clock(v){
  if(typeof v==='number'&&v>=0&&v<1){
    const mins=Math.round(v*1440)
    return mins<1440?pad(Math.floor(mins/60))+':'+pad(mins%60):''
  }
  const match=clean(v).match(/^(\d{1,2})(?::(\d\d)(?::00)?)?(?:\s*([ap])(?:\.?m\.?)?)?$/i)
  if(!match||(!match[2]&&!match[3]))return ''
  let h=+match[1]
  if(h>23||+match[2]>59)return ''
  if(match[3]){
    if(!h||h>12)return ''
    h=h%12+(match[3].toLowerCase()==='p'?12:0)
  }
  return pad(h)+':'+(match[2]||'00')
}

function headerKey(v){
  const s=keyOf(v)
  return aliases.get(s)||aliases.get(s.replace(/ (mm dd yyyy|dd mm yyyy|yyyy mm dd|local|optional|required)$/,''))
}
export function homeAwayTeams(rows,{kind,header,mapping}){
  const home=mapping.indexOf('team'),away=mapping.indexOf('opponent')
  if(kind!=='schedule'||header<0||home<0||away<0)return []
  const headings=rows[header].values
  if(!/^home( team)?$/.test(keyOf(headings[home]))||
    !/^(away|visiting|visitor)( team)?$/.test(keyOf(headings[away])))return []
  const found=new Map()
  function count(value,side){
    const name=clean(value),key=name.toLowerCase()
    if(!name)return
    if(!found.has(key))found.set(key,{name,home:0,away:0})
    found.get(key)[side]++
  }
  for(const {values} of rows.slice(header+1)){
    count(values[home],'home')
    count(values[away],'away')
  }
  return [...found.values()].sort((a,b)=>b.home+b.away-a.home-a.away||a.name.localeCompare(b.name))
}
// A club prefix or flight suffix can hide the team’s familiar name in an export.
// Keep the captain in control. Never resolve ambiguous names by frequency alone.
export function teamNameSuggestion(choices,team){
  const words=value=>clean(value).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
  const key=words(team)
  if(!key.includes(' ')||key.replaceAll(' ','').length<5||!/\p{L}{3}/u.test(key))return null
  const candidates=choices.filter(c=>(' '+words(c.name)+' ').includes(' '+key+' '))
  if(candidates.length!==1||clean(candidates[0].name).toLowerCase()===clean(team).toLowerCase())return null
  return candidates[0]
}
export function infer(rows){
  let best=0,header=-1
  rows.slice(0,25).forEach(({values},i)=>{
    const known=new Set(values.map(headerKey).filter(Boolean)).size
    if(!known)return
    const score=known*5+Math.min(3,values.filter(v=>/[A-Za-z]/.test(v)).length)
    if(score>best){best=score;header=i}
  })
  const keys=rows[header]?.values.map(headerKey)??[]
  const kind=keys.some(k=>['date','time','venue','opponent','event','court'].includes(k))?'schedule':
    keys.some(k=>['email','player','first','last','phone'].includes(k))?'roster':
    rows.slice(header+1,header+12).some(r=>r.values.some(v=>typeof v==='string'&&(dateParts(v,'mdy').date||dateParts(v,'dmy').date)))?'schedule':'roster'
  return {header,kind}
}
export function suggest(rows,header,kind){
  const count=Math.max(0,...rows.slice(Math.max(0,header)).map(r=>r.values.length))
  const used=new Set(),mapping=Array(count).fill(''),guesses=[]
  for(let i=0;i<count;i++){
    const key=headerKey(rows[header]?.values[i])
    if(fields[kind].includes(key)&&!used.has(key)){mapping[i]=key;used.add(key)}
  }
  for(let i=0;i<count;i++){
    if(mapping[i])continue
    const sample=rows.slice(header+1,header+22).map(r=>r.values[i]).filter(v=>clean(v))
    if(sample.length<2)continue
    const patterns={
      date:v=>typeof v==='string'&&(dateParts(v,'mdy').date||dateParts(v,'dmy').date),
      time:v=>clock(v),email:v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
    }
    for(const [key,detect] of Object.entries(patterns)){
      if(fields[kind].includes(key)&&!used.has(key)&&sample.filter(detect).length/sample.length>=.8){
        mapping[i]=key;used.add(key);guesses.push(i);break
      }
    }
  }
  return {mapping,guesses}
}
export function interpret(sheet,{header,kind,order,mapping}){
  const selected=mapping.filter(Boolean)
  if(!selected.length)throw Error('Choose a field for at least one column.')
  if(new Set(selected).size!==selected.length)throw Error('Two columns have the same field. Choose just one or ignore the extra column.')
  if(kind==='roster'&&selected.includes('player')&&(selected.includes('first')||selected.includes('last')))throw Error('Use a full name or split names. Ignore the extra name column.')
  return sheet.rows.slice(header+1).map(({number,values})=>{
    const raw={}
    mapping.forEach((field,i)=>{if(field)raw[field]=values[i]??''})
    const data=Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,clean(v)]))
    const original={...data}
    let issue=''
    if(kind==='roster'){
      data.player=data.player||clean([data.first,data.last].filter(Boolean).join(' '))
      delete data.first;delete data.last
    }else{
      const parts=dateParts(raw.date,order,sheet.is1904)
      data.date=parts.date||''
      data.time=clock(clean(raw.time)?raw.time:parts.time)
      if(parts.ambiguous)issue='Choose a date order or set the date'
      else if(!data.date)issue='Check the date'
      if(data.time&&parts.time!==undefined&&clean(raw.time)&&clock(parts.time)!==data.time){
        data.time='';issue='Two start times disagree'
      }
    }
    return {number,original,data,issue,skip:false}
  })
}
export const venueText=data=>[data.venue,data.address,data.city].filter(Boolean).join(', ')
const placeKey=data=>JSON.stringify(['venue','address','city'].map(k=>clean(data[k]).toLowerCase()))
export function samePlace(rows,source){
  if(!source.data.venue&&!source.data.address)return []
  const key=placeKey(source.data)
  return rows.filter(row=>row!==source&&!row.skip&&placeKey(row.data)===key)
}
export function correctPlace(matches,location){
  if(!location.venue&&!location.address)throw Error('Add a location before updating other rows.')
  for(const row of matches){
    for(const k of ['venue','address','city'])row.data[k]=location[k]||''
  }
}
export function check(rows,kind){
  const seen=new Map()
  for(const row of rows){
    const {data:d}=row
    row.errors=[]
    if(row.skip)continue
    if(kind==='schedule'){
      if(row.side==='unmatched')row.errors.push('Neither side clearly matches your team. Fix the pairing or skip this row.')
      if(!d.date||dateParts(d.date).date!==d.date)row.errors.push(row.issue||'Check the date')
      if(!d.time||clock(d.time)!==d.time)row.errors.push(row.issue==='Two start times disagree'?row.issue:'Set a start time')
      if(!d.venue&&!d.address)row.errors.push('Add a location')
      if(![d.event,d.team,d.opponent,d.player,d.opposingPlayer].some(Boolean))row.errors.push('Add a team, player, opponent or event')
    }else{
      if(!d.player)row.errors.push('Add a player name')
      if(d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))row.errors.push('Check the email')
    }
    if(row.errors.length)continue
    const keys=kind==='roster'?['player','team','email','phone','role']:fields.schedule
    const fingerprint=JSON.stringify(keys.map(k=>clean(d[k]).toLowerCase()))
    if(seen.has(fingerprint))row.errors.push('Duplicate of row '+seen.get(fingerprint))
    else seen.set(fingerprint,row.number)
  }
  const included=rows.filter(r=>!r.skip)
  return {included,problems:included.filter(r=>r.errors.length)}
}
export function draft(rows,kind,confirmed){
  const {included,problems}=check(rows,kind)
  if(!confirmed||!included.length||problems.length)throw Error('Review and confirm your rows before saving.')
  return {format:'tenaceiq-draft-v1',kind,rows:included.map(({number,data})=>({
    sourceRow:number,...Object.fromEntries(fields[kind].filter(k=>data[k]).map(k=>[k,data[k]]))
  }))}
}
