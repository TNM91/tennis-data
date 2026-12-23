import {targets} from './player-insights.mjs'

// Derive each medal once from completed practices. Replaying the log also handles
// corrections and keeps earlier achievements when a coach replaces a goal.
export function practiceAchievements(d,id,sessions){
 if(!(d.me.role==='coach'&&d.supervised||d.me.role==='athlete'&&d.me.id===id))return []
 const target={key:'target',honor:'On target',body:'Meet a match goal during practice.'}
 const progress={key:'progress',honor:'Raising the bar',body:'Improve the same match goal twice in a row across three measured practices.'}
 const regular={key:'regular',honor:'Practice regular'}
 const series=new Map()
 let evaluated=0
 for(const [index,rows] of sessions.entries()){
  const notes=new Map(rows.filter(r=>r.player.id===id).map(r=>[r.station,r]))
  if([...notes.values()].some(r=>[0,1,2].includes(r.rating)))evaluated++
  if(!regular.practice&&evaluated===3){
   regular.practice=index+1
   regular.body='Coach feedback at 3 practices.'
  }
  for(const note of notes.values()){
   const {station,goalId,hits}=note
   if(!Number.isInteger(goalId)||goalId<1||!Number.isInteger(hits)||hits<0)continue
   const drill=targets.find(([,key])=>key===station)
   if(!drill)continue
   const [,,,needed,total,label]=drill
   if(hits>total)continue
   if(!target.practice&&hits>=needed){
    target.practice=index+1
    target.body=label+' · '+hits+'/'+total+' (target '+needed+'/'+total+')'
   }
   const key=goalId+':'+station
   const scores=[...(series.get(key)??[]).slice(-2),hits]
   series.set(key,scores)
   if(!progress.practice&&scores.length===3&&scores[0]<scores[1]&&scores[1]<scores[2]){
    progress.practice=index+1
    progress.body=label+' · '+scores.map(n=>n+'/'+total).join(' → ')
   }
  }
 }
 if(!regular.practice)regular.body='Get coach feedback at three practices. '+evaluated+' of 3 complete.'
 return [target,progress,regular]
}
