import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {expect,it} from 'vitest'
import {schoolBoard,schoolRequest} from '../school-dashboard'
import {matchView,type Matches} from '../school-match'
import {courtScore} from '../../mobile/scripts/schools/dual-score.mjs'

const id=(n:number)=>n.toString(16).padStart(8,'0')+'-aaaa-4aaa-9aaa-123456789012'
const [staff,guardian,other,child,partner,sub,spare,co,office,post,first,second,third,fourth,coLink]=Array.from({length:15},(_,i)=>id(i+1))
const team={action:'school',scope:office}
const lineup={intent:'lineup',post,line:null,squad:'varsity',mode:'one',court:1,player:first,partner:null,revision:0} as const
it('allows only structured changes and rejects private data in family views',()=>{
 expect(schoolRequest({...team,...lineup})).toMatchObject(lineup)
 for(const bad of [{mode:'custom'},{court:11},{player:second,partner:second},{result:'won'},{text:'hello'},{side:0},{squad:'coach'}])
  expect(schoolRequest({...team,...lineup,...bad})).toBeNull()
 const visible:Matches={enabled:true,shared:false,consent:false,code:null,recent:[],season:[],personal:null,
  detail:{post,closed:false,started:true,editable:false,revision:0,starts:new Date().toISOString(),members:[],lines:[],totals:[]}}
 expect(matchView(visible,'guardian')).toEqual(visible)
 for(const bad of [{members:[{handle:first,hint:'Ab•••'}]},{editable:true},{lines:[{...lineup,id:first,doubles:false,games:''}]}])
  expect(()=>matchView({...visible,detail:{...visible.detail!,...bad}},'guardian')).toThrow()
})

it('scopes matches to an appointment, enforces consent, scores and recomputes the season on corrections',async()=>{
 const db=new PGlite()
 try{
  await db.exec(`create schema private; create schema auth; create role anon; create role authenticated; create role service_role;
   create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
   create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
   create table public.account_deletion_requests(account_id uuid,status text);`)
  for(const file of ['00600_native_family_access','01000_native_school_dashboard','01100_native_school_practices','01200_native_school_match_day','01300_native_school_season','01400_native_school_week','01500_native_school_lineup','01600_native_school_squads','01700_native_school_courts','01800_native_school_arrivals'])
   await db.exec(await readFile('supabase/migrations/202612240'+file+'.sql','utf8'))
  for(const member of [staff,guardian,other,child,partner,sub,spare,co]){
   await db.query('insert into auth.users values($1,$2,now())',[member,member+'@example.test'])
   await db.query('insert into private.native_age_decisions(member,band) values($1,$2)',[member,[child,partner,sub,spare].includes(member)?'teen':'adult'])
  }
  await db.query("insert into private.native_school_offices(id,official,school,valid_until) values($1,$2,'North',now()+interval '4 months')",[office,staff])
  await db.query("insert into private.native_school_updates(id,office,request,topic,starts) values($1,$2,$3,'match',now()+interval '1 day')",[post,office,id(18)])
  for(const [handle,athlete,parent] of [[first,child,guardian],[second,partner,other],[third,sub,other],[fourth,spare,other],[coLink,child,co]])
   await db.query('insert into private.native_school_families(id,office,athlete,guardian,athlete_at,guardian_at,share_practice) values($1,$2,$3,$4,now(),now(),true)',[handle,office,athlete,parent])
  for(const [mode,games] of [['one','0101010101010'],['best','000000111111000000'],['pro','10'.repeat(8)+'1'],['one','111111'],['one','01'.repeat(5)+'00']]){
   for(let i=0;i<=games.length;i++){
    const play=games.slice(0,i)
    const result=(await db.query<{winner:string|null}>('select private.native_school_winner($1,$2) winner',[mode,play])).rows[0].winner
    expect(result??'pending').toBe(courtScore(Array.from(play,Number),mode).result.toLowerCase())
   }
  }
  async function send(input:object,who=staff,scope=office){
   const request=schoolRequest({action:'school',scope,...input})
   if(!request)throw Error('Bad test input')
   const row=(await db.query<{data:{code:string}}>('select public.native_school_program($1,$2) data',[who,JSON.stringify(request)])).rows[0].data
   return row.code==='ok'?schoolBoard(row,scope).matches:row.code
  }
  async function ok(input:object,who=staff,scope=office){
   const result=await send(input,who,scope)
   if(typeof result==='string')throw Error(JSON.stringify(input)+' returned '+result)
   return result
  }
  async function season(who=staff,scope=office){
   const input={action:'school',scope,intent:'season'}
   const row=(await db.query<{board:unknown}>('select public.native_school_season($1,$2) board',[who,JSON.stringify(input)])).rows[0].board
   return schoolBoard(row,scope,'season').report!
  }
  async function week(who=staff,scope=office){
   const input={action:'school',scope,intent:'week'}
   const row=(await db.query<{board:unknown}>('select public.native_school_week($1,$2) board',[who,JSON.stringify(input)])).rows[0].board
   return schoolBoard(row,scope,'week').week!
  }
  const read={intent:'match',post},allow={intent:'matchConsent',enabled:true}
  await expect(season()).rejects.toThrow()
  expect(await send(read)).toBe('unavailable')
  await db.exec('update private.native_school_offices set can_run_matches=true; set role authenticated')
  await expect(send(read)).rejects.toThrow(/permission denied/)
  await expect(season()).rejects.toThrow(/permission denied/)
  await expect(week()).rejects.toThrow(/permission denied/)
  await db.exec('reset role;set role service_role')
  expect((await ok(read)).detail?.members).toHaveLength(0)
  expect(await send(allow,child,first)).toBe('unavailable')
  expect(await send(read,guardian,second)).toBe('unavailable')
  expect((await ok(allow,guardian,first)).shared).toBe(false)
  expect(await send(lineup)).toBe('unavailable')
  for(const [who,scope] of [[co,coLink],[other,second],[other,third],[other,fourth]])await ok(allow,who,scope)
  expect((await ok(read)).detail?.members).toHaveLength(4)
  expect(await send(lineup,guardian,first)).toBe('unavailable')
  const initial=await ok(lineup)
  const line=initial.detail!.lines[0].id
  expect(await send(lineup)).toBe('conflict')
  const jv={...lineup,squad:'jv',court:2,player:second,partner:third,revision:1}
  expect(await send({...jv,court:1})).toBe('conflict')
  expect(await send({...jv,partner:first})).toBe('conflict')
  const next=await ok(jv)
  const pair=next.detail!.lines.find(l=>l.squad==='jv')!.id
  const changed=await ok({...jv,line:pair,partner:fourth,revision:2})
  expect(changed.detail!.lines.find(l=>l.id===pair)?.partner).toBe(fourth)
  const family=await ok(read,other,second)
  expect(family.detail?.lines).toEqual([{id:pair,squad:'jv',court:2,mode:'one',doubles:true,games:'',player:null,partner:null}])
  expect(family.detail?.members).toHaveLength(0)
  expect(JSON.stringify(family)).not.toContain(fourth)
  expect((await ok(read,other,third)).detail?.lines).toHaveLength(0)
  const point={intent:'game',post,line,side:'home',revision:3}
  expect(await send(point)).toBe('unavailable')
  await db.exec("reset role; update private.native_school_updates set starts=now()-interval '30 minutes'; set role service_role")
  expect(await send(point,child,first)).toBe('unavailable')
  await ok(point)
  expect(await send(point)).toBe('conflict')
  expect(await send({...lineup,revision:4,line,player:third})).toBe('unavailable')
  expect(await send({intent:'finish',post,revision:4})).toBe('unavailable')
  await ok({...allow,enabled:false},co,coLink)
  expect((await ok(read,guardian,first)).detail?.lines).toHaveLength(0)
  expect((await ok(read)).detail?.lines[0].player).toBeNull()
  expect(await send({...point,revision:4})).toBe('unavailable')
  await ok(allow,co,coLink)
  let revision=4
  for(let i=0;i<5;i++)await ok({...point,revision:revision++})
  for(let i=0;i<6;i++)await ok({...point,line:pair,side:'away',revision:revision++})
  expect((await ok(read)).season).toEqual([])
  expect((await season()).teams).toEqual([])
  expect((await week()).pending).toMatchObject([{total:2,remaining:0}])
  const finish={intent:'finish',post}
  const final=await ok({...finish,revision:revision++})
  expect(final.season).toEqual([{squad:'varsity',won:1,lost:0,tied:0},{squad:'jv',won:0,lost:1,tied:0}])
  expect((await ok(read,guardian,first)).personal).toEqual({won:1,lost:0})
  const summary=await season()
  await expect(week(child,first)).rejects.toThrow()
  await expect(week(guardian,office)).rejects.toThrow()
  expect((await week()).finals).toMatchObject([{squad:'varsity',sw:1},{squad:'jv',dl:1}])
  expect(summary.teams).toMatchObject([{squad:'varsity',sw:1,sl:0},{squad:'jv',dw:0,dl:1}])
  expect(summary.players.find(p=>p.handle===second)?.results?.pairs).toEqual([{partner:fourth,won:0,lost:1}])
  await expect(season(guardian,second)).rejects.toThrow()
  const home=await season(other,second)
  expect(home.players).toMatchObject([{handle:null,hint:null,results:{form:'L',dl:1,pairs:[]},training:null}])
  expect(JSON.stringify(home)).not.toContain(fourth)
  await ok({...allow,enabled:false},other,fourth)
  expect((await season()).players.find(p=>p.handle===second)?.results?.pairs).toEqual([])
  expect((await season(other,fourth)).players).toEqual([])
  expect((await season(other,fourth)).teams).toEqual(home.teams)
  await ok(allow,other,fourth)
  expect(await send({...point,revision,side:'undo'})).toBe('unavailable')
  expect((await ok({intent:'reopen',post,revision:revision++})).season).toEqual([])
  expect((await week()).finals).toHaveLength(0)
  expect((await season()).teams).toEqual([])
  await ok({...point,revision:revision++,side:'undo'})
  for(let i=0;i<7;i++)await ok({...point,revision:revision++,side:'away'})
  expect((await ok({...finish,revision:revision++})).season[0]).toMatchObject({won:0,lost:1})
  expect((await season(child,first)).players[0].results).toMatchObject({form:'L',sl:1,sw:0})
  await db.exec("reset role;update private.native_school_updates set starts=now()-interval '15 days'")
  expect(await send({intent:'reopen',post,revision})).toBe('unavailable')
  await db.exec('update private.native_school_updates set cancelled=now()')
  expect((await week()).pending).toHaveLength(0)
  expect(await send(read)).toBe('unavailable')
  expect((await ok({intent:'overview'})).season).toEqual([])
  expect((await season()).teams).toEqual([])
  await db.exec(`update private.native_school_offices set can_coach=true;
   insert into private.native_school_updates(id,office,request,topic,starts,cancelled)
    select md5(i::text)::uuid,'${office}',md5('test'||i)::uuid,'practice',now()-i*interval '1 day',
     case when i=3 then now() end from unnest(array[1,2,3,4,15]) i;
   insert into private.native_school_reps(post,athlete,attendance,cue,drill,medal)
    select md5(i::text)::uuid,'${child}',case i when 2 then 'away' when 4 then 'unmarked' else 'present' end,
     'none','pressure-basket',case when i=1 then 'effort' else 'none' end from unnest(array[1,2,3,4,15]) i;
   set role service_role`)
  expect((await season(guardian,first)).players[0].training).toMatchObject({here:1,away:1,awards:1,medal:'effort',drill:'pressure-basket'})
  expect((await week()).sessions).toMatchObject([{here:1,away:0},{here:0,away:1},{here:0,away:0}])
  await ok({intent:'sharing',enabled:false},co,coLink)
  expect((await season(guardian,first)).players[0].training).toBeNull()
  expect((await season()).players.find(p=>p.handle===first)?.training).toBeNull()
  await db.exec(`reset role;
   insert into private.native_school_updates(id,office,request,topic,starts,cancelled)
    select md5('meet'||i)::uuid,'${office}',md5('request'||i)::uuid,'match',now()-i*interval '1 day',
     case when i=3 then now() end from unnest(array[1,2,3,8,9,16]) i;
   insert into private.native_school_meets(post,closed)
    select md5('meet'||i)::uuid,true from unnest(array[1,2,3,8,9,16]) i;
   insert into private.native_school_lines(post,squad,court,mode,doubles,player,partner,games,result)
    select md5('meet'||i)::uuid,'varsity',1,'one',true,
     (case when i=2 then '${sub}' else '${partner}' end)::uuid,
     (case when i=2 then '${partner}' else '${sub}' end)::uuid,
     case when i<=2 then '000000' else '111111' end,case when i<=2 then 'won' else 'lost' end
    from unnest(array[1,2,3,8,9,16]) i;
   insert into private.native_school_reps(post,athlete,attendance,cue,drill,medal)
    select md5(i::text)::uuid,'${sub}','away','none','none','none' from unnest(array[1,2,3,15]) i;
   set role service_role`)
  const current=await week()
  expect(current.pairs).toEqual([{a:second,b:third,won:2,lost:0}])
  expect(current.form).toEqual([second,third].map(handle=>({handle,won:2,lost:0,previous_wins:0,previous_losses:2})))
  expect(current.missed).toEqual([{handle:third,misses:2,post:current.sessions[0].post}])
  const upcoming=id(26),open={intent:'match',post:upcoming}
  async function plan(input:object,who=staff,scope=office){
   const request=schoolRequest({action:'school',scope,...input})
   if(!request)throw Error('Bad test action')
   const row=(await db.query<{data:{code:string}}>('select public.native_school_lineup($1,$2) data',[who,JSON.stringify(request)])).rows[0].data
   if(row.code!=='ok')throw Error(row.code)
   return schoolBoard(row,scope,request.intent)
  }
  await db.exec(`reset role;insert into private.native_school_updates(id,office,request,topic,starts)
   values('${upcoming}','${office}','${id(27)}','match',now()+interval '2 days');set role authenticated`)
  await expect(plan(open)).rejects.toThrow(/permission denied/)
  await db.exec('reset role; set role service_role')
  await expect(plan(open,guardian,second)).rejects.toThrow('unavailable')
  const share={intent:'lineupConsent',enabled:true,revision:1,post:upcoming}
  const going={intent:'reply',answer:'going',post:upcoming,revision:0}
  for(const [who,scope] of [[guardian,first],[other,second],[other,third]])await ok(going,who,scope)
  await expect(plan(share,child,first)).rejects.toThrow('unavailable')
  expect((await plan(share,guardian,first)).planning).toEqual({kind:'family',consent:true,revision:1,ready:false})
  expect((await plan(open)).planning).toEqual({kind:'staff',players:[],pairs:[]})
  await plan(share,co,coLink)
  await plan(share,other,second)
  await plan(share,other,third)
  expect((await plan(open,child,first)).planning).toEqual({kind:'family',ready:true,consent:null,revision:1})
  expect((await plan(open)).planning).toMatchObject({players:[{handle:first,form:''},{handle:second,form:'WWLLL'},{handle:third,form:'WWLLL'}],
   pairs:[{a:second,b:third,won:2,lost:3}]})
  const save={intent:'saveLineup',squad:'jv',mode:'one',revision:0,post:upcoming,
   slots:[{court:1,player:first,partner:null},{court:10,player:second,partner:third}]}
  await expect(plan(save,guardian,first)).rejects.toThrow('unavailable')
  await ok({...going,revision:1,answer:'out'},other,third)
  await expect(plan(save)).rejects.toThrow('conflict')
  expect((await plan(open)).matches.detail?.lines).toEqual([])
  await ok({...going,revision:2},other,third)
  await expect(plan(share,other,third)).rejects.toThrow('conflict')
  await expect(plan(save)).rejects.toThrow('conflict')
  await plan({...share,revision:3},other,third)
  await ok({...allow,enabled:false},co,coLink)
  await ok(allow,co,coLink)
  await expect(plan(save)).rejects.toThrow('conflict')
  await plan(share,co,coLink)
  const rosterRead={intent:'squadRoster'}
  const eligibility={intent:'setSquad',revision:0,handles:[third],eligibility:'varsity'}
  await expect(plan(rosterRead,guardian,first)).rejects.toThrow('unavailable')
  await expect(plan(eligibility,child,first)).rejects.toThrow('unavailable')
  await expect(plan({...eligibility,handles:[second,id(556)]})).rejects.toThrow('conflict')
  expect((await plan(rosterRead)).roster).toMatchObject({revision:0,locked:false})
  expect((await plan(eligibility)).roster?.members.find(v=>v.handle===third)?.eligibility).toBe('varsity')
  await expect(plan(eligibility)).rejects.toThrow('conflict')
  await expect(plan(save)).rejects.toThrow('conflict')
  expect((await plan(open)).matches.detail?.lines).toHaveLength(0)
  await expect(plan({...lineup,post:upcoming,player:third,squad:'jv'})).rejects.toThrow('conflict')
  await plan({...eligibility,revision:1,eligibility:'jv',handles:[third,second,first]})
  const saved=await plan(save)
  expect(saved.matches.detail).toMatchObject({revision:1,lines:save.slots})
  expect((await plan(open,other,second)).matches.detail?.lines).toMatchObject([{court:10,player:null,partner:null}])
  await expect(plan(save)).rejects.toThrow('conflict')
  await expect(plan({...save,squad:'varsity',revision:1,slots:[{court:2,player:first,partner:null}]})).rejects.toThrow('conflict')
  const lock={intent:'lockLineup',post:upcoming,enabled:true,revision:1}
  const subIn={intent:'substitute',post:upcoming,line:saved.matches.detail!.lines[1].id,seat:'partner',handle:fourth,revision:1}
  await expect(plan(lock,guardian,first)).rejects.toThrow('unavailable')
  await expect(plan(subIn)).rejects.toThrow('conflict')
  await ok(going,other,fourth)
  await plan(share,other,fourth)
  expect((await plan(open,guardian,first)).courtNotices).toEqual([])
  const locked=await plan(lock)
  expect(locked.roster?.locked).toBe(true)
  expect(locked.courtReceipts).toHaveLength(3)
  expect(locked.courtReceipts.every(r=>!r.confirmed)).toBe(true)
  const inbox=await plan({intent:'overview'},guardian,first)
  const notice=inbox.courtNotices[0]
  expect(notice).toMatchObject({state:'assigned',confirmed:false,post:upcoming})
  const receipt={intent:'confirmCourt',post:upcoming,ticket:notice.ticket}
  await expect(plan(receipt,child,first)).rejects.toThrow('unavailable')
  await expect(plan(receipt,other,second)).rejects.toThrow('conflict')
  expect((await plan(receipt,guardian,first)).courtNotices[0].confirmed).toBe(true)
  expect((await plan(open,co,coLink)).courtNotices[0].confirmed).toBe(true)
  expect((await plan(open,child,first)).courtNotices[0].confirmed).toBe(true)
  const oldTicket=(await plan(open,other,second)).courtNotices[0].ticket
  await plan({...receipt,ticket:oldTicket},other,second)
  expect((await plan(open)).courtReceipts.filter(r=>r.confirmed)).toHaveLength(2)
  expect((await plan(open,other,fourth)).roster).toBeNull()
  await expect(plan(lock)).rejects.toThrow('conflict')
  await expect(plan({...subIn,revision:2})).rejects.toThrow('conflict')
  await expect(plan({...lineup,post:upcoming,player:fourth,court:4,revision:2})).rejects.toThrow('conflict')
  await expect(plan({...save,slots:[{court:4,player:fourth,partner:null}],revision:2})).rejects.toThrow('conflict')
  await expect(plan({intent:'removeLine',revision:2,line:subIn.line,post:upcoming})).rejects.toThrow('conflict')
  expect((await plan({...lock,revision:2,enabled:false})).roster?.locked).toBe(false)
  await expect(plan(receipt,guardian,first)).rejects.toThrow('conflict')
  await plan({...eligibility,handles:[fourth],revision:2,eligibility:'hold'})
  await expect(plan({...subIn,revision:3})).rejects.toThrow('conflict')
  await plan({...eligibility,handles:[fourth],revision:3,eligibility:'both'})
  await ok({...going,revision:3,answer:'out'},other,third)
  await expect(plan({...subIn,revision:3,handle:first})).rejects.toThrow('conflict')
  await expect(plan({...subIn,revision:3},other,fourth)).rejects.toThrow('unavailable')
  // The school server controls the check-in window, even on an unlocked lineup.
  expect((await plan(open)).arrivals).toEqual([])
  const check={intent:'arrival',line:subIn.line,post:upcoming,status:'late',mark:id(345)}
  await expect(plan(check)).rejects.toThrow('conflict')
  await db.exec(`reset role;update private.native_school_updates set starts=now()+interval '30 minutes' where id='${upcoming}';set role service_role`)
  const seats=(await plan(open)).arrivals
  expect(seats).toHaveLength(3)
  const lead=seats.find(a=>a.line===subIn.line&&a.seat==='player')!
  const partnerMark=seats.find(a=>a.seat==='partner')!.mark
  const familyView=(await plan(open,other,third)).arrivals
  expect(familyView).toEqual([{line:subIn.line,seat:'self',mark:partnerMark,status:'pending'}])
  const late={...check,mark:partnerMark}
  await expect(plan(late,other,second)).rejects.toThrow('conflict')
  await expect(plan(late,child,first)).rejects.toThrow('unavailable')
  expect((await plan(late,other,third)).arrivals[0].status).toBe('late')
  await expect(plan(late)).rejects.toThrow('conflict')
  const beforeSwap=await plan({...check,mark:lead.mark,status:'here'})
  expect(beforeSwap.matches.detail?.revision).toBe(3)
  expect(beforeSwap.arrivals.find(a=>a.seat==='partner')?.status).toBe('late')
  await expect(plan({...subIn,revision:3,mark:partnerMark})).rejects.toThrow('conflict')
  await expect(plan({...subIn,revision:3})).rejects.toThrow('conflict')
  const replaced=await plan({...subIn,revision:3,mark:beforeSwap.arrivals.find(a=>a.seat==='partner')!.mark})
  expect(replaced.arrivals.find(a=>a.seat==='partner')?.status).toBe('pending')
  expect(replaced.arrivals.find(a=>a.line===subIn.line&&a.seat==='player')?.status).toBe('here')
  expect((await plan(open,other,third)).arrivals).toEqual([])
  expect(replaced.matches.detail?.lines[1]).toMatchObject({court:10,player:second,partner:fourth,doubles:true,mode:'one'})
  expect((await plan(open,other,third)).matches.detail?.lines).toEqual([])
  expect((await plan(open,other,fourth)).matches.detail?.lines).toMatchObject([{court:10,player:null,partner:null}])
  const relocked=await plan({...lock,revision:4})
  expect(relocked.courtReceipts.filter(r=>r.confirmed)).toHaveLength(1)
  expect((await plan(open,guardian,first)).courtNotices[0]).toMatchObject({confirmed:true,ticket:notice.ticket})
  expect((await plan(open,other,second)).courtNotices[0]).toMatchObject({state:'changed',confirmed:false})
  await expect(plan({...receipt,ticket:oldTicket},other,second)).rejects.toThrow('conflict')
  expect((await plan(open,other,fourth)).courtNotices[0]).toMatchObject({state:'assigned',confirmed:false})
  const removed=(await plan(open,other,third)).courtNotices[0]
  expect(removed.state).toBe('removed')
  expect((await plan({...receipt,ticket:removed.ticket},other,third)).courtNotices[0].confirmed).toBe(true)
  const number={intent:'setJersey',revision:4,handle:first,jersey:17}
  await expect(plan(number,guardian,first)).rejects.toThrow('unavailable')
  const numbered=await plan(number)
  expect(numbered.roster?.members.find(m=>m.handle===first)).toMatchObject({jersey:17,eligibility:'jv'})
  await expect(plan(number)).rejects.toThrow('conflict')
  await expect(plan({...number,revision:5,handle:fourth})).rejects.toThrow('conflict')
  expect((await plan(open,guardian,first)).myJersey).toBe(17)
  expect((await plan(open,other,fourth)).myJersey).toBeNull()
  await plan({...number,revision:5,jersey:null})
  expect((await plan(open,guardian,first)).myJersey).toBeNull()
  const single=(await plan(open,guardian,first)).arrivals[0]
  const singleIn={...check,line:single.line,mark:single.mark,status:'here'}
  const arrived=await plan(singleIn,guardian,first)
  expect(arrived.courtNotices[0].confirmed).toBe(true)
  expect((await plan(open,child,first)).arrivals).toEqual([{seat:'self',line:single.line,status:'here',mark:null}])
  await expect(plan({...singleIn,mark:arrived.arrivals[0].mark},child,first)).rejects.toThrow('unavailable')
  await ok({...allow,enabled:false},co,coLink)
  expect((await plan(open,guardian,first)).arrivals).toEqual([])
  await expect(plan({...singleIn,mark:arrived.arrivals[0].mark},guardian,first)).rejects.toThrow('unavailable')
  expect((await plan(open,guardian,first)).courtNotices).toEqual([])
  await ok(allow,co,coLink)
  await expect(plan(receipt,guardian,first)).rejects.toThrow('conflict')
  expect((await plan(open,guardian,first)).arrivals[0].status).toBe('pending')
  await expect(plan({...singleIn,mark:arrived.arrivals[0].mark},guardian,first)).rejects.toThrow('conflict')
  expect((await plan(open,guardian,first)).courtNotices[0].confirmed).toBe(false)
  await db.exec(`reset role;update private.native_school_updates set starts=now()-interval '1 minute' where id='${upcoming}';set role service_role`)
  const scored=await plan({intent:'game',line:subIn.line,post:upcoming,side:'home',revision:5})
  expect(scored.roster?.locked).toBe(true)
  expect(scored.matches.detail?.lines[1].games).toBe('0')
  expect(scored.arrivals).toHaveLength(1)
  expect((await plan(open,other,second)).arrivals).toEqual([])
  await expect(plan({...check,mark:relocked.arrivals.find(a=>a.seat==='partner')!.mark})).rejects.toThrow('conflict')
  await plan({...lock,enabled:false,revision:6})
  await expect(plan({...subIn,revision:7})).rejects.toThrow('conflict')
  expect((await plan(open)).planning).toBeNull()
  await expect(plan(share,guardian,first)).rejects.toThrow('unavailable')
  // The other court can still check in while the first has games.
  const activeSingle={...singleIn,mark:scored.arrivals[0].mark,status:'out'}
  const unavailable=await plan(activeSingle,guardian,first)
  expect(unavailable.arrivals[0].status).toBe('out')
  const clear={...activeSingle,mark:unavailable.arrivals[0].mark,status:'pending'}
  expect((await plan(clear)).arrivals[0].status).toBe('pending')
  const latest={...singleIn,mark:(await plan(open)).arrivals[0].mark}
  await db.exec(`reset role;update private.native_school_updates set starts=now()-interval '7 hours' where id='${upcoming}';set role service_role`)
  expect((await plan(open)).arrivals).toEqual([])
  await expect(plan(latest,guardian,first)).rejects.toThrow('conflict')
  await db.exec(`reset role;update private.native_school_updates set starts=now(),cancelled=now() where id='${upcoming}';set role service_role`)
  await expect(plan(latest,guardian,first)).rejects.toThrow('unavailable')
  await ok({...allow,enabled:false},other,third)
  expect((await week()).pairs).toHaveLength(0)
  expect((await week()).form).toMatchObject([{handle:second}])
  expect((await week()).missed).toHaveLength(1)
  await ok({intent:'sharing',enabled:false},other,third)
  expect((await week()).missed).toHaveLength(0)
  await db.exec('reset role;update private.native_school_offices set can_run_matches=false')
  expect((await week()).finals).toHaveLength(0)
  await db.exec('update private.native_school_offices set can_run_matches=true,can_coach=false')
  expect((await week()).sessions).toHaveLength(0)
  await db.exec('update private.native_school_offices set suspended=true')
  await expect(week()).rejects.toThrow()
  await expect(season()).rejects.toThrow()
  expect(await send(read,child,first)).toBe('unavailable')
 }finally{await db.close()}
},45000)
