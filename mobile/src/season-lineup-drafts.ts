import {sameFixture} from '../../lib/captain-season-setup'
import {fixtureId,readReviewedNextMatch} from '../../lib/team-fixtures-contract'
import type {MatchLineupCourt} from '../../lib/team-match-lineup-contract'
import {validSeasonCourts} from '../../lib/team-season-lineups'
import type {SeasonRow} from '../../lib/team-season-contract'
import type {SeasonDesk} from '../../lib/team-season-hub'

type Courts=MatchLineupCourt[]
export type DateDraft={courts:Courts;filled:number;size:number;changed:boolean}

export function reviewCourts(desk:SeasonDesk,id:string,courts:Courts):DateDraft{
 const members=new Set(desk.members.map(m=>m.id))
 const eligible=new Set(desk.replies.filter(r=>r.matchId===id&&r.choice==='in'&&members.has(r.memberId)).map(r=>r.memberId))
 let filled=0,size=0,changed=false
 const reviewed=courts.map(({format,players})=>({format,players:players.map(player=>{
  size++
  if(!player)return ''
  if(!eligible.has(player)){changed=true;return ''}
  filled++;return player
 })}))
 return {courts:reviewed,filled,size,changed}
}

// An assigned player trades places with the current pick. A reserve replaces it.
export function assignSeasonSpot(courts:Courts,index:number,slot:number,id:string):Courts{
 const previous=courts[index]?.players[slot]
 if(previous===undefined||id===previous)return courts
 return courts.map(({format,players},i)=>({format,players:players.map((player,j)=>
  i===index&&j===slot?id:id&&player===id?previous:player)}))
}

export function seasonLineupBook(owner:string,room:string){
 const key='tiq:season:lineups:v1:'+owner+':'+room
 let snapshot:string|null=null
 let entries=new Map<string,{match:SeasonRow['match'];courts:Courts}>()
 function load(desk:SeasonDesk){
  entries=new Map()
  const drafts=new Map<string,DateDraft>()
  try{
   snapshot=localStorage.getItem(key)
   const data:unknown=JSON.parse(snapshot??'{}')
   if(!data||typeof data!=='object')return drafts
   for(const row of desk.rows){
    const entry=(data as Record<string,{match:unknown;courts:unknown}>)[row.id]
    const match=readReviewedNextMatch(entry?.match)
    if(!match||!sameFixture(match,row.match)||!validSeasonCourts(entry.courts))continue
    const plan=reviewCourts(desk,row.id,entry.courts)
    drafts.set(row.id,plan)
    entries.set(row.id,{match,courts:entry.courts})
   }
  }catch{ /* If storage is unavailable the captain can still preview a lineup. */ }
  return drafts
 }
 function save(desk:SeasonDesk,id:string,courts:Courts|null){
  const row=desk.rows.find(r=>r.id===id)
  if(!row||!fixtureId(id))return false
  const next=new Map(entries)
  if(courts){
   if(!validSeasonCourts(courts))return false
   const checked=reviewCourts(desk,id,courts)
   if(checked.changed)return false
   next.set(id,{match:row.match,courts:checked.courts})
  }else next.delete(id)
  try{
   if(localStorage.getItem(key)!==snapshot)return false
   const value=next.size?JSON.stringify(Object.fromEntries(next)):null
   if(value)localStorage.setItem(key,value)
   else localStorage.removeItem(key)
   entries=next;snapshot=value
   return true
  }catch{return false}
 }
 return {load,save}
}
