import {fixtureId} from './team-fixtures-contract'
import {maxTeamLineupCourts} from './team-match-lineup-contract'

export const backupAlertsHeader='X-TenAceIQ-Backup-Alerts'

export type BackupPair=[starter:string,reserve:string]
export type CaptainReceipt={id:string;reviewedAt:string|null;changed:boolean;reminder?:'ready'|'sent'}
export type CaptainBackups={stamp:string|null;pairs:BackupPair[];review?:{lineup:string;captains:CaptainReceipt[]}}
export type BackupChange={kind:'read'}|({kind:'save';lineup:string}&Pick<CaptainBackups,'stamp'|'pairs'>)
 |{kind:'status';lineup:string}|{kind:'review';lineup:string;stamp:string|null}
 |{kind:'remind';lineup:string;stamp:string|null;recipient:string}

function readPairs(input:unknown):BackupPair[]|undefined{
 if(!Array.isArray(input)||input.length>maxTeamLineupCourts*2)return
 const used=new Set<string>()
 const pairs:BackupPair[]=[]
 for(const pair of input){
  if(!Array.isArray(pair)||pair.length!==2)return
  for(const id of pair){
   if(!fixtureId(id)||used.has(id))return
   used.add(id)
  }
  pairs.push([pair[0],pair[1]])
 }
 return pairs
}

export function readBackupChange(value:unknown):BackupChange|undefined{
 if(!value||typeof value!=='object'||Array.isArray(value))return
 const row=value as Record<string,unknown>
 if(row.kind==='read'&&Object.keys(row).length===1)return {kind:'read'}
 if(row.kind==='status'&&Object.keys(row).length===2&&fixtureId(row.lineup))return {kind:'status',lineup:row.lineup}
 if(row.kind==='review'&&Object.keys(row).length===3&&fixtureId(row.lineup)&&
    (row.stamp===null||fixtureId(row.stamp)))return {kind:'review',lineup:row.lineup,stamp:row.stamp}
 if(row.kind==='remind'&&Object.keys(row).length===4&&fixtureId(row.lineup)&&fixtureId(row.recipient)&&
    (row.stamp===null||fixtureId(row.stamp)))return {kind:'remind',lineup:row.lineup,stamp:row.stamp,recipient:row.recipient}
 if(row.kind!=='save'||Object.keys(row).length!==4||!fixtureId(row.lineup)||
   row.stamp!==null&&!fixtureId(row.stamp))return
 const pairs=readPairs(row.pairs)
 if(!pairs||!pairs.length&&!row.stamp)return
 return {kind:'save',stamp:row.stamp,lineup:row.lineup,pairs}
}

export function readCaptainBackups(value:unknown):CaptainBackups{
 const row=value as Partial<CaptainBackups>|undefined
 const pairs=readPairs(row?.pairs)
 if(!row||!pairs||!(fixtureId(row.stamp)||row.stamp===null&&!pairs.length))throw Error('Invalid backup plan')
 if(row.review===undefined)return {stamp:row.stamp,pairs}
 if(!row.review||!fixtureId(row.review.lineup)||!Array.isArray(row.review.captains)||!row.review.captains.length)throw Error('Invalid captain review')
 const ids=new Set<string>()
 const captains=row.review.captains.map(c=>{
  if(!c||!fixtureId(c.id)||ids.has(c.id)||typeof c.changed!=='boolean'||
     c.reviewedAt!==null&&(c.changed||typeof c.reviewedAt!=='string'||!Number.isFinite(Date.parse(c.reviewedAt))))throw Error('Invalid review receipt')
  if(c.reminder!==undefined&&(c.reviewedAt!==null||!['ready','sent'].includes(c.reminder)))throw Error('Invalid captain reminder')
  ids.add(c.id)
  return {id:c.id,reviewedAt:c.reviewedAt,changed:c.changed,...(c.reminder?{reminder:c.reminder}:{})}
 })
 return {stamp:row.stamp,pairs,review:{lineup:row.review.lineup,captains}}
}
