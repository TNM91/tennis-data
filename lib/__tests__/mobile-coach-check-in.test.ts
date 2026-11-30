import {describe,it,expect,vi} from 'vitest'
import type {SupabaseClient} from '@supabase/supabase-js'
import {buildPlayerAssignmentCompletion,type CoachAssignment} from '../coach-storage'
import {coachCheckInDraft,coachCheckInMatches,findCoachPracticeStats,submitCoachCheckIn,appendCoachPracticeEvidence,coachPracticeEvidencePreview,coachPracticeStatsText,coachCheckInEvidenceLimit,type CoachCheckInSend} from '../../mobile/src/coach-check-in'
import type {TrainingSession} from '../../mobile/src/level-up-data'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'
import {drillSessionNote,newDrillPractice} from '../../mobile/src/drill-playbook'
import {coachCheckInReferenceHtml} from '../../mobile/src/coach-check-in-view'
const a:CoachAssignment={id:'a',studentLinkId:'link',title:'Return depth',focus:'Recover first',dueDate:null,status:'assigned',assignment:{detail:'Keep it deep',coachReview:{note:'Protect this'},futureField:'keep'},updatedAt:'2026-10-25T00:00:00.123456+00:00'},link={id:'link',identitySlug:'pressure-closer-4-0',status:'active'},draft=()=>coachCheckInDraft(a,link,'  Recovered before contact  ','3 deep returns'),saved=()=>({...a,status:'completed' as const,assignment:buildPlayerAssignmentCompletion(a.assignment,draft())}),client=(owner='owner')=>({auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'synthetic'}},error:null})}} as unknown as SupabaseClient),response=(data:unknown,status=200)=>({status,data,headers:{},url:''})
describe('native coach check-in',()=>{
 it('keeps complete assignment instructions and proof available without showing unrelated metadata or mutating saved work',()=>{
  const source={...a,dueDate:'2026-11-30',assignment:{detail:'Recover first.\n'+'Long instruction. '.repeat(110),reps:12,tracker:['Call the target.','Stay balanced.'],expectedEvidence:'Eight of ten deep returns.',playerPlusPrompt:'Name the next-match cue.',coachReview:{note:'UNRELATED_COACH_REVIEW'},privateNotes:'PRIVATE_NOTES',playerCheckIn:{recap:'OLD_RECAP'}}},before=JSON.stringify(source),markup=coachCheckInReferenceHtml(source,true)
  for(const value of [source.assignment.detail.trim(),'12 reps','Call the target.','Stay balanced.','Eight of ten deep returns.','Name the next-match cue.','Recover first','Monday, November 30, 2026'])expect(markup).toContain(value)
  expect(markup).toContain('data-check-in-reference open');expect(markup).toContain('datetime="2026-11-30"');expect(markup).not.toMatch(/PRIVATE_NOTES|UNRELATED_COACH_REVIEW|OLD_RECAP|<input|<textarea|<button/);expect(JSON.stringify(source)).toBe(before)
 })
 it('escapes assignment reference text and gives honest fallbacks for missing or invalid dates and instructions',()=>{
  const source={...a,focus:'<img src=x>',assignment:{detail:'<script>instructions</script>',tracker:['<svg>cue</svg>'],expectedEvidence:'<iframe>proof</iframe>',playerPlusPrompt:'<img>prompt'}},markup=coachCheckInReferenceHtml(source)
  expect(markup).toContain('&lt;img');expect(markup).toContain('&lt;script&gt;');expect(markup).toContain('&lt;svg&gt;');expect(markup).toContain('&lt;iframe&gt;');expect(markup).not.toMatch(/<img|<script|<svg|<iframe/);expect(markup).toContain('No due date.');expect(markup).not.toContain('data-check-in-reference open')
  const empty=coachCheckInReferenceHtml({...a,dueDate:'2026-02-30',assignment:{}});expect(empty).toContain('Due date unavailable.');expect(empty).toContain('No extra practice instructions.');expect(empty).toContain('No extra proof requested.');expect(empty).not.toMatch(/Invalid Date|<time/)
 })
 it('previews the exact missing stats and shortfall using the same bounded addition',()=>{
  const stats={drillTitle:'Split-Step Rhythm',rating:4,elapsedSeconds:0,completedAt:'2026-10-26T00:00:00Z',context:'partner',roundResult:'Control · 8/20 clean reps · 2 of 3 rounds logged.'},line=`${stats.drillTitle} · ${coachPracticeStatsText(stats)}`,all=`${line}\n${stats.roundResult}`
  for(const evidence of ['', 'My cue.\n  ',line,stats.roundResult,all]){
   const preview=coachPracticeEvidencePreview(evidence,stats)
   expect(preview.overBy).toBe(0);expect(appendCoachPracticeEvidence(evidence,stats)).toBe(preview.text)
  }
  expect(coachPracticeEvidencePreview(line,stats).text).toBe(all)
  const full=line+'\n'+'x'.repeat(300-line.length-1),preview=coachPracticeEvidencePreview(full,stats)
  expect(preview.overBy).toBe(stats.roundResult.length+1);expect(appendCoachPracticeEvidence(full,stats)).toBeNull();expect(full).toHaveLength(300)
  const fitting=full.slice(0,full.length-preview.overBy),fit=coachPracticeEvidencePreview(fitting,stats)
  expect(fit.overBy).toBe(0);expect(fit.text).toHaveLength(300);expect(appendCoachPracticeEvidence(fitting,stats)).toBe(fit.text)
 })
 it('reports one-character shortfalls and never accepts existing proof beyond the contract limit',()=>{
  const stats={drillTitle:'Split-Step Rhythm',rating:0,elapsedSeconds:0,completedAt:'2026-10-26T00:00:00Z'},line=coachPracticeEvidencePreview('',stats).text
  const evidence='x'.repeat(300-line.length),preview=coachPracticeEvidencePreview(evidence,stats)
  expect(preview.overBy).toBe(1);expect(appendCoachPracticeEvidence(evidence,stats)).toBeNull()
  expect(coachPracticeEvidencePreview(line+'\n'+'x'.repeat(301),stats).overBy).toBeGreaterThan(0);expect(appendCoachPracticeEvidence(line+'\n'+'x'.repeat(301),stats)).toBeNull()
 })
 it('offers only current private stats for the exact single drill and account',()=>{
  const assignment={...a,assignment:{cardId:'split-step-rhythm'}}
  const practice:TrainingSession={id:'session',playerUserId:'owner',cardId:'split-step-rhythm',focusId:'split-step-rhythm',focusTitle:'Split step',drillTitle:'Private title',rating:4,note:'Keep private',elapsedSeconds:75,completedAt:'2026-10-26T00:00:00Z',context:'alone',feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court'}
  const unsuitable=[{...practice,completedAt:'2026-10-24T00:00:00Z'},{...practice,playerUserId:'other'},
   {...practice,cardId:'double-fault-reset'},{...practice,sharedWithCoach:true}]
  expect(findCoachPracticeStats(assignment,unsuitable,'owner')).toBeUndefined()
  expect(findCoachPracticeStats(assignment,[...unsuitable,practice],'owner')).toEqual({drillTitle:'Split-Step Rhythm',rating:4,elapsedSeconds:75,completedAt:practice.completedAt,context:'alone'})
  expect(findCoachPracticeStats({...assignment,status:'completed'},[practice],'owner')).toBeUndefined()
  const pack={id:'pack',title:'Return block',focus:'Depth',items:[{cardId:practice.cardId,title:'Footwork',proof:'Recover first',status:'assigned'}]}
  expect(findCoachPracticeStats({...assignment,assignment:{...assignment.assignment,levelUpPack:pack}},[practice],'owner')).toBeUndefined()
 })
 it('uses the latest eligible session’s recorded setup without inferring it from the drill or an older session',()=>{
  const assignment={...a,assignment:{cardId:'split-step-rhythm'}},session={id:'latest',playerUserId:'owner',cardId:'split-step-rhythm',rating:0,note:'Private note.',elapsedSeconds:0,completedAt:'2026-10-27T00:00:00Z',sharedWithCoach:false} as TrainingSession
  for(const [context,label] of [['alone','Solo'],['partner','With a partner'],['singles','Singles'],['doubles','Doubles'],['coach','With a coach']]){
   const stats=findCoachPracticeStats(assignment,[{...session,context}],'owner')!
   expect(stats.context).toBe(context);expect(coachPracticeStatsText(stats)).toBe(`Self-rated proof 0/5 · ${label}`)
   expect(appendCoachPracticeEvidence('',stats)).toBe(`Split-Step Rhythm · Self-rated proof 0/5 · ${label}`)
  }
  for(const context of ['',undefined,'unknown','A private court name','<img src=x>']){
   const stats=findCoachPracticeStats(assignment,[{...session,context} as TrainingSession,{...session,id:'older',completedAt:'2026-10-26T00:00:00Z',context:'doubles'}],'owner')!
   expect(stats).not.toHaveProperty('context');expect(coachPracticeStatsText(stats)).toBe('Self-rated proof 0/5')
   expect(coachPracticeStatsText({...stats,context})).toBe('Self-rated proof 0/5')
  }
 })
 it('keeps context-aware evidence atomic, bounded and duplicate-free without changing the player’s existing proof',()=>{
  const stats={drillTitle:'Split-Step Rhythm',rating:4,elapsedSeconds:75,completedAt:'2026-10-26T00:00:00Z',context:'partner',roundResult:'Control · 0/10 clean reps · 1 of 3 rounds logged.'}
  const line=`${stats.drillTitle} · ${coachPracticeStatsText(stats)}`,expected=`My cue.\n${line}\n${stats.roundResult}`
  expect(appendCoachPracticeEvidence('My cue.',stats)).toBe(expected);expect(appendCoachPracticeEvidence(expected,stats)).toBe(expected)
  expect(appendCoachPracticeEvidence(`My cue.\n${line}`,stats)).toBe(expected)
  const text=appendCoachPracticeEvidence('',stats)!,space=coachCheckInEvidenceLimit-text.length-1
  expect(appendCoachPracticeEvidence('x'.repeat(space),stats)).toHaveLength(coachCheckInEvidenceLimit)
  expect(appendCoachPracticeEvidence('x'.repeat(space+1),stats)).toBeNull()
 })
 it('offers the exact logged version, zero counts and partial-round denominator without copying private text',()=>{
  for(const card of LEVEL_UP_CARDS.filter(card=>card.playbook))for(const mode of card.playbook!.versions){
   const practice=newDrillPractice(card,mode.id)!;practice.results[0]='0';practice.results[mode.rounds-1]=String(Math.min(8,mode.reps))
   const session:TrainingSession={id:'private',playerUserId:'owner',cardId:card.id,focusId:card.id,focusTitle:card.title,drillTitle:'Private renamed drill',rating:4,note:drillSessionNote(card,practice,'A private note never shared.','Practice target: A private calendar target.'),elapsedSeconds:7200,completedAt:'2026-10-26T00:00:00Z',context:'alone',feeling:'ready',accessMode:'player_plus',sharedWithCoach:false,workType:'court'},before=structuredClone(session)
   const stats=findCoachPracticeStats({...a,assignment:{cardId:card.id}},[session],'owner')!
   expect(stats.roundResult).toContain(mode.label);expect(stats.roundResult).toContain(card.playbook!.countLabel.toLowerCase());expect(stats.roundResult).toContain(`2 of ${mode.rounds} rounds logged`)
   expect(JSON.stringify(stats)).not.toMatch(/private note|private calendar|Private renamed/);expect(stats).not.toHaveProperty('note');expect(session).toEqual(before)
   const evidence=appendCoachPracticeEvidence('',stats)!;expect(evidence).not.toBeNull();expect(evidence.length).toBeLessThanOrEqual(coachCheckInEvidenceLimit)
  }
  const card=LEVEL_UP_CARDS.find(card=>card.id==='return-depth-lane')!,practice=newDrillPractice(card,'pressure')!;practice.results[0]='0';practice.results[2]='8'
  const session={id:'counted',playerUserId:'owner',cardId:card.id,focusId:card.id,rating:0,note:drillSessionNote(card,practice,''),elapsedSeconds:0,completedAt:'2026-10-26T00:00:00Z',sharedWithCoach:false} as TrainingSession
  expect(findCoachPracticeStats({...a,assignment:{cardId:card.id}},[session],'owner')?.roundResult).toContain('8/20 deep returns · 2 of 3 rounds logged')
 })
 it('keeps legacy, missing or inconsistent results out and never substitutes older counts for the latest session',()=>{
  const card=LEVEL_UP_CARDS.find(card=>card.id==='return-depth-lane')!,practice=newDrillPractice(card,'pressure')!;practice.results[0]='8'
  const old={id:'old',playerUserId:'owner',cardId:card.id,focusId:card.id,rating:4,note:drillSessionNote(card,practice,'Private.'),elapsedSeconds:75,completedAt:'2026-10-26T00:00:00Z',sharedWithCoach:false} as TrainingSession
  for(const note of ['Private note only.','8/10 today',old.note.replace('Total 8/10','Total 9/10'),'']){
   const latest={...old,id:'latest',note,completedAt:'2026-10-27T00:00:00Z'},stats=findCoachPracticeStats({...a,assignment:{cardId:card.id}},[latest,old],'owner')!
   expect(stats.completedAt).toBe(latest.completedAt);expect(stats).not.toHaveProperty('roundResult')
  }
 })
 it('adds complete stats atomically, preserves proof and avoids duplicates even when only one line is already present',()=>{
  const practice={drillTitle:'Split-Step Rhythm',rating:0,elapsedSeconds:0,completedAt:'2026-10-26T00:00:00Z',roundResult:'Control · 0/10 clean reps · 1 of 3 rounds logged.'},line=`${practice.drillTitle} · ${coachPracticeStatsText(practice)}`
  expect(coachPracticeStatsText(practice)).toBe('Self-rated proof 0/5')
  const expected=`My own cue.\n${line}\n${practice.roundResult}`
  expect(appendCoachPracticeEvidence('My own cue.',practice)).toBe(expected);expect(appendCoachPracticeEvidence(expected,practice)).toBe(expected)
  expect(appendCoachPracticeEvidence(`My own cue.\n${line}`,practice)).toBe(expected)
  expect(appendCoachPracticeEvidence(practice.roundResult,practice)).toBe(`${practice.roundResult}\n${line}`)
  const alone=appendCoachPracticeEvidence('',practice)!,space=coachCheckInEvidenceLimit-alone.length-1
  expect(appendCoachPracticeEvidence('x'.repeat(space),practice)?.length).toBe(coachCheckInEvidenceLimit)
  expect(appendCoachPracticeEvidence('x'.repeat(space+1),practice)).toBeNull();expect(appendCoachPracticeEvidence('x'.repeat(coachCheckInEvidenceLimit),practice)).toBeNull()
 })
 it('freezes a trimmed recap and exact revision, rejecting completed or mismatched work',()=>{const d=draft();expect(d.recap).toBe('Recovered before contact');expect(Object.isFrozen(d.assignment.assignment)).toBe(true);expect(d.assignment.updatedAt).toBe(a.updatedAt);for(const value of [{...a,status:'completed' as const},{...a,studentLinkId:'other'},{...a,assignment:{playerCheckIn:{recap:'Old',evidence:'',completedAt:new Date().toISOString()}}}])expect(()=>coachCheckInDraft(value,link,'Recap','')).toThrow();expect(()=>coachCheckInDraft(a,link,' ','')).toThrow();expect(()=>coachCheckInDraft(a,link,'x'.repeat(701),'')).toThrow()})
 it('confirms the exact check-in and retained assignment/coach fields',()=>{expect(coachCheckInMatches(draft(),saved())).toBe(true);expect(coachCheckInMatches(draft(),{...saved(),title:'New instructions'})).toBe(false);expect(coachCheckInMatches(draft(),{...saved(),assignment:{...saved().assignment,coachReview:{note:'Changed'}}})).toBe(false);expect(coachCheckInMatches(draft(),{...saved(),studentLinkId:'other'})).toBe(false)})
 it('confirms pack completion after JSON serialization while retaining skipped cards and session proof',()=>{const pack={id:'pack',title:'Return block',focus:'Depth',items:[{cardId:'split-step-rhythm',title:'Feet',proof:'Ready first',status:'started',levelUpSessionId:'session-1',rating:4},{cardId:'double-fault-reset',title:'Reset',proof:'Next ball',status:'skipped'}]},source={...a,assignment:{...a.assignment,levelUpPack:pack}},d=coachCheckInDraft(source,link,'Finished the block','One cue'),result=JSON.parse(JSON.stringify({...source,status:'completed',assignment:buildPlayerAssignmentCompletion(source.assignment,d)}));expect(coachCheckInMatches(d,result)).toBe(true);expect(result.assignment.levelUpPack.items[1].status).toBe('skipped');expect(result.assignment.levelUpPack.items[0].levelUpSessionId).toBe('session-1')})
 it('makes one guarded write and validates its receipt',async()=>{const send=vi.fn<CoachCheckInSend>(async()=>response({ok:true,assignment:saved()}));await expect(submitCoachCheckIn(client(),'owner',()=>true,draft(),false,send)).resolves.toMatchObject({status:'completed'});expect(send).toHaveBeenCalledTimes(1);expect(send.mock.calls[0]).toMatchObject(['PATCH',{data:{expectedUpdatedAt:a.updatedAt,recap:draft().recap},disableRedirects:true,webFetchExtra:{cache:'no-store'}}])})
 it('looks up current work without writing or treating mismatched results as saved',async()=>{const send=vi.fn<CoachCheckInSend>(async()=>response({ok:true,coachLinks:[{...link,playerUserId:'owner'}],assignments:[saved()]}));expect((await submitCoachCheckIn(client(),'owner',()=>true,draft(),true,send))?.id).toBe('a');expect(send.mock.calls[0][0]).toBe('GET');expect(send.mock.calls[0][1]).not.toHaveProperty('data');await expect(submitCoachCheckIn(client(),'owner',()=>true,draft(),true,async()=>response({ok:true,coachLinks:[{...link,playerUserId:'owner'}],assignments:[a]}))).resolves.toBeNull()})
 it('does not retry conflicts, lost responses, wrong accounts or late results',async()=>{const send=vi.fn<CoachCheckInSend>(async()=>response({},409));await expect(submitCoachCheckIn(client(),'owner',()=>true,draft(),false,send)).rejects.toMatchObject({conflict:true});expect(send).toHaveBeenCalledTimes(1);send.mockClear();await expect(submitCoachCheckIn(client('other'),'owner',()=>true,draft(),false,send)).rejects.toThrow();expect(send).not.toHaveBeenCalled();let active=true;await expect(submitCoachCheckIn(client(),'owner',()=>active,draft(),false,async()=>{active=false;return response({ok:true,assignment:saved()})})).rejects.toThrow();await expect(submitCoachCheckIn(client(),'owner',()=>true,draft(),false,async()=>{throw Error('lost')})).rejects.toThrow()})
})
