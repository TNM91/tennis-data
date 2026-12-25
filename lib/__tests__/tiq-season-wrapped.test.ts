import {afterEach,expect,it,vi} from 'vitest'
import {tiqSkills} from '../tiq-assessment-skills'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import type {ReviewCard} from '../../mobile/src/tiq-match-review'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {partnerRecord,seasonLog,seasonWrapped} from '../../mobile/src/tiq-season-wrapped'
import {seasonStats} from '../../mobile/src/season-recap'
import {reviewKey} from '../../mobile/src/tiq-progress-keys'
import type {TiqAssessment,TiqHistory} from '../tiq-self-assessment'

const now=new Date(2026,11,22,12)
const match=(id:string,match_date:string,fields:Partial<ReviewCard>={}):ReviewCard=>({
 id,match_date,format:'doubles',outcome:'Won',score:'6-4 6-3',...fields
})
function practice(day:number,hits:string,context='partner'):TrainingSession{
 const card=LEVEL_UP_CARDS.find(item=>item.id==='return-depth-lane')!
 const round=newDrillPractice(card,'pressure')!
 return {id:day+hits,playerUserId:'owner',cardId:card.id,focusId:card.id,focusTitle:card.title,drillTitle:card.title,
  rating:2,note:drillSessionNote(card,{...round,results:round.results.map(()=>hits)},'Private cue'),elapsedSeconds:300,
  completedAt:new Date(2026,11,day,10).toISOString(),context,feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court'}
}
afterEach(()=>vi.unstubAllGlobals())

it('uses the corrected captain result before filtering the year, counts unique court days and avoids future or foreign sessions',()=>{
 const linked='league:match:one'
 const duplicate=match('a','2026-12-01',{calendar_match_id:linked})
 const posted={...match('b','2025-12-31',{calendar_match_id:linked}),scoreOrder:'home first'}
 const rows=seasonLog([duplicate,match('c','2026-12-22'),match('d','2026-01-04'),match('e','2026-12-23')],[posted])
 const sessions=[practice(22,'5'),practice(22,'6'),practice(23,'9'),{...practice(1,'4'),playerUserId:'other'}]
 const season=seasonWrapped('owner','2026',now,rows,sessions,[],1)
 expect(season.rows.map(m=>m.id)).toEqual(['c','d'])
 expect(season.days).toBe(2)
 expect(season.practiceDays).toBe(1)
 expect(season.months).toEqual([1,0,0,0,0,0,0,0,0,0,0,1])
 expect(seasonWrapped('owner','2025',now,rows,sessions,[],0).rows).toEqual([posted])
})
it('finds a genuine comeback even when order is reversed and never invents one from an incomplete score',()=>{
 const rows=[match('a','2026-01-01',{score:'6-4 2-6 1-6'}),match('b','2026-03-10',{outcome:'Lost',score:'4-6 6-4 1-6'}),
  match('c','2026-02-08',{score:'6-4 2-3'}),match('s','2026-02-09',{format:'singles'})]
 const story=seasonWrapped('owner','2026',now,seasonLog(rows,[]),[],[],0)
 expect(story.highlights[0]).toMatchObject({title:'Won from a set down',detail:'Jan 1 · doubles · 6-4 2-6 1-6'})
 expect(story.deciders?.value).toBe('1 / 2')
 expect(partnerRecord(rows,new Set(['a','b','s','missing']))).toEqual({count:2,record:'1W · 1L',closed:1,deciders:2})
 expect(partnerRecord(rows,new Set())).toBeUndefined()
 expect(seasonWrapped('owner','2026',now,[rows[2]],[],[],0).highlights).toEqual([])
})
it('measures a comparable drill gain and uses a repeated review focus for the next drill',()=>{
 const rows=[match('a','2026-12-20'),match('b','2026-12-21')]
 const notes=new Map(rows.map(row=>[reviewKey('owner',row.id),
  JSON.stringify({match:[row.match_date,row.format,row.outcome,row.score].join('|'),best:'serve',work:'net'})]))
 vi.stubGlobal('localStorage',{getItem:(k:string)=>notes.get(k)})
 const sessions=[practice(3,'4'),practice(5,'9','alone'),practice(8,'7')]
 const story=seasonWrapped('owner','2026',now,rows,sessions,[],0)
 expect(story.highlights.find(h=>h.label==='Biggest drill gain')?.detail).toContain('12/30 → 21/30')
 expect(JSON.stringify(story.highlights)).not.toContain('Private cue')
 expect(story.next?.skill.id).toBe('net')
 expect(seasonWrapped('other','2026',now,rows,sessions,[],0).next).toBeUndefined()
})
it('keeps assessment gains private to the owner and leaves a quiet season empty',()=>{
 const assessment=(date:string,value:1|2):TiqAssessment=>({id:date,date,createdAt:date+'T12:00:00Z',version:1,
  answers:{serve:value,return:2,rally:2,movement:2,net:2,points:2}})
 const entries=[assessment('2026-09-08',2),assessment('2026-01-01',1)]
 const history:TiqHistory={owner:'owner',student:null,head:entries[0],items:entries,next:null,coaches:[],moreCoaches:false,shares:[]}
 const stats=(h:TiqHistory)=>seasonStats('owner',now,[],null,h,{trophies:[],medals:[]})
 expect(stats({...history,student:'linked'}).entries).toHaveLength(0)
 expect(stats({...history,owner:'someone'}).entries).toHaveLength(0)
 expect(seasonWrapped('owner','2026',now,[],[],stats(history).entries,0).highlights[0].title).toBe(tiqSkills[0].skill)
 expect(seasonWrapped('owner','2025',now,[],[],entries,0)).toMatchObject({days:0,peak:null,highlights:[],formats:[]})
})
