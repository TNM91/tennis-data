import {scoreLine,type Line,type MatchAction,type Matches} from '../../lib/school-match'

const enabled=new URL(location.href).searchParams.has('school-match')
const post='4e51802b-565e-409a-abf0-2129ac45ddc1'
const starts='2028-03-11T21:00:00Z'
const members=Array.from({length:125},(_,i)=>({
 handle:(0xb31d02f8+i).toString(16)+'-0123-4123-9123-123456789012',hint:'Al•••',
}))
let revision=1,allowed=false,closed=false
let lines:Line[]=[{id:'ab83b580-a0ca-4293-bd3d-afd181e3a714',squad:'varsity',court:1,mode:'one',
 doubles:false,player:members[0].handle,partner:null,games:'00000'}]
if(enabled&&new URL(location.href).searchParams.has('ten-courts')){
 for(let court=2;court<=10;court++){
  const pair=court%3===0
  lines.push({id:crypto.randomUUID(),squad:court<=6?'varsity':'jv',court,mode:'best',doubles:pair,
   player:members[court*2].handle,partner:pair?members[court*2+1].handle:null,
   games:['','011010','00000011111101','0010001'][court%4]})
 }
}

export function schoolMatchFixture(role:'athlete'|'guardian'|'staff',event:MatchAction):Matches{
 const staff=role==='staff'
 if(event.intent==='matchConsent')allowed=event.enabled
 const shared=enabled&&(role==='athlete'||role==='guardian'&&allowed)
 const consent=role==='guardian'?shared:null
 if(!enabled)return {enabled,shared,consent,code:null,recent:[],personal:null,season:[],detail:null}
 if('revision' in event){
  if(!staff||event.revision!==revision||event.post!==post)throw Error('Stale match action')
  revision++
  if(event.intent==='lineup'){
   const {player,partner,squad,court,mode,line}=event
   const next={player,partner,squad,court,mode,doubles:!!partner,games:'',id:line??crypto.randomUUID()}
   lines=line?lines.map(l=>l.id===line?next:l):[...lines,next]
  }
  if(event.intent==='game'){
   const l=lines.find(l=>l.id===event.line)!
   l.games=event.side==='undo'?l.games.slice(0,-1):l.games+(event.side==='home'?'0':'1')
  }
  if(event.intent==='removeLine')lines=lines.filter(l=>l.id!==event.line)
  if(event.intent==='finish')closed=true
  if(event.intent==='reopen')closed=false
 }
 const item={post,starts,closed}
 const totals=(['varsity','jv'] as const).flatMap(squad=>{
  const results=lines.filter(l=>l.squad===squad).map(l=>scoreLine(l).result)
  const count=(outcome:string)=>results.filter(r=>r===outcome).length
  return results.length?[{squad,won:count('Won'),lost:count('Lost'),open:count('Pending')}]:[]
 })
 return {enabled,shared,consent,code:shared?'B31D02F8':null,recent:[item],
  season:closed?totals.map(({squad,won,lost})=>({squad,won:+(won>lost),lost:+(lost>won),tied:+(won===lost)})):[],
  personal:shared?{won:closed?1:0,lost:0}:null,
  detail:'post' in event&&event.post===post?{...item,started:true,revision,editable:staff,members:staff?members:[],totals,
   lines:staff?lines:shared?lines.filter(l=>l.player===members[0].handle).map(l=>({...l,player:null,partner:null})):[]}:null}
}
