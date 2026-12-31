export const leagueSubCalendarHeader='X-TiQ-League-Subs'
export const leagueSubPath='/explore/leagues/tiq/sub-invite'
export const leagueSubUrl='https://www.tenaceiq.com'+leagueSubPath
export const subToken=(text:string)=>/^https:\/\/(?:www\.)?tenaceiq\.com\/explore\/leagues\/tiq\/sub-invite#([a-f0-9]{64})$/.exec(text)?.[1]

export type SubPlace={league:string;title:string;match:string;seat:string;starts:string;zone:string;court:string;venue:string;weekly:boolean;player?:string}
export type SubSlot=SubPlace&{revision:string;manager:boolean;player:string}
export type SubChannel='league'|'contact'|'pool'|'link'
export type SubPerson={channel:Exclude<SubChannel,'link'>;name:string;id:string}
export type SubRequest={
  id:string;place:SubPlace;state:'invited'|'review'|'approved'|'declined'|'cancelled'|'changed'
  manager:boolean;sender:boolean;recipient:boolean;from:string;to:string|null;volunteer:boolean;channel:SubChannel
}
export type SubInbox={slots:SubSlot[];requests:SubRequest[];pool:{member:string;name:string;league:string;title:string;self:boolean}[]}
export type SubPreview={place:SubPlace;from:string}
export type SubPosition=Pick<SubSlot,'league'|'match'|'seat'|'revision'>
export type SubAction=
 |{action:'inbox';league?:string}
 |({action:'options'}&SubPosition)
 |({action:'ask'}&SubPosition&({channel:'link'}|{channel:SubPerson['channel'];target:string}))
 |{action:'preview';token:string}
 |({action:'reply';yes:boolean;volunteer:boolean}&({id:string}|{token:string}))
 |{action:'decide';id:string;yes:boolean;pool:boolean}
 |{action:'cancel';id:string}
 |{action:'remove';league:string;member:string}

const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
const hash=/^[0-9a-f]{64}$/
const leagueId=/^[a-zA-Z0-9_-]{1,100}$/

// Strict allowlist. In particular, the device cannot set the sender, approval
// status, a digest, the guest's name or a substitute's score access.
export function subAction(value:unknown):SubAction|null {
  if(!value||typeof value!=='object'||Array.isArray(value))return null
  const data=value as Record<string,unknown>
  const valid=(key:string,re:RegExp)=>typeof data[key]==='string'&&re.test(data[key])
  const fields=(...keys:string[])=>Object.keys(data).every(key=>key==='action'||keys.includes(key))
  const league=valid('league',leagueId),id=valid('id',uuid),token=valid('token',hash)
  const seat=['league','match','seat','revision']
  const position=league&&valid('match',uuid)&&valid('seat',/^(a|b|court-[0-9]{1,3}-[1-4])$/)&&valid('revision',hash)
  const yes=typeof data.yes==='boolean'
  let ok=false
  switch(data.action){
    case 'inbox':ok=fields()||(fields('league')&&league);break
    case 'options':ok=position&&fields(...seat);break
    case 'ask':ok=position&&(data.channel==='link'?fields(...seat,'channel'):
      fields(...seat,'channel','target')&&valid('channel',/^(league|pool|contact)$/)&&valid('target',uuid));break
    case 'preview':ok=token&&fields('token');break
    case 'reply':ok=yes&&typeof data.volunteer==='boolean'&&(id||token)&&fields(id?'id':'token','yes','volunteer');break
    case 'decide':ok=id&&yes&&typeof data.pool==='boolean'&&fields('id','yes','pool');break
    case 'cancel':ok=id&&fields('id');break
    case 'remove':ok=league&&valid('member',uuid)&&fields('league','member');break
  }
  return ok?value as SubAction:null
}
