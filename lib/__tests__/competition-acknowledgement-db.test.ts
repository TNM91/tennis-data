import type {ScheduleAcknowledgement} from '../native-schedule-acknowledgement'
import {projectScheduleChanges} from '../native-schedule-change-history'
import {PGlite} from '@electric-sql/pglite'
import {readFile} from 'node:fs/promises'
import {it,expect} from 'vitest'
const uuid = (n: number) => '11111111-1111-4111-8111-' + String(n).padStart(12, '0')
const [coordinator, captain, player, contact, unrelated, a, b, c, d, venue] = Array.from({length:10},(_,i)=>uuid(i+1))
const version = '2026-11-12T16:00:00Z'

it('retains exact schedule confirmations across reads, detects reschedules and keeps RSVP and private access separate',async()=>{
 const db=new PGlite()
 try{
    await db.exec(await readFile('lib/__tests__/fixtures/account-erasure-audited-schema.sql', 'utf8'))
    await db.exec(`
      create schema private;
      grant usage on schema private to authenticated;
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table public.account_deletion_requests(account_id uuid, status text);
      create table public.native_captain_court_results(fixture_id uuid);
      create view public.native_first_party_updates with (security_invoker=true) as
        select id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at
        from public.internal_notifications where false;
      grant select on public.native_first_party_updates, public.internal_notifications to authenticated;
    `)
    await db.exec(await readFile('supabase/migrations/20261113000400_native_first_party_league_schedule.sql', 'utf8'))
    // Keep dollar-quoted comparison strings consistent on Windows.
    for (const migration of [
      '20261113000600_native_league_score_review', '20261113000700_native_league_score_outcomes',
      '20261113000900_native_league_score_attention', '20261113001000_native_league_postponement',
    ]) await db.exec((await readFile('supabase/migrations/'+migration+'.sql', 'utf8')).replaceAll('\r\n', '\n'))
    await db.exec(`
      create function public.fixture_clock() returns trigger language plpgsql as $$begin new.updated_at=clock_timestamp();return new;end$$;
      create trigger fixture_clock before update on public.tiq_league_schedule_items for each row execute function public.fixture_clock();
    `)
    for (const id of [coordinator,captain,player,contact,unrelated]) {
      await db.query("insert into auth.users(id,email) values($1,$2)",[id,id+'@example.test'])
      await db.query("insert into profiles(id,email,role) values($1,$2,$3)",[id,id+'@example.test',id===coordinator?'admin':'member'])
    }
    await db.query(`insert into tiq_leagues (id,created_by_user_id,is_public,league_name,league_format,
      season_status,starts_on,ends_on,max_match_events,default_facility,default_match_time,updated_at)
      values ('tiq-native-league-11111111-1111-4111-8111-000000000090',$1,true,'City League','team','active',current_date,current_date+10,20,'Court Club','18:00',$2),
      ('singles',$1,true,'Singles League','individual','active',current_date,current_date+10,20,'Court Club','18:00',$2)`, [coordinator,version])
    await db.query(`insert into tiq_team_league_entries(id,league_id,team_name,entry_status,created_by_user_id) values
      ($1,'tiq-native-league-11111111-1111-4111-8111-000000000090','Aces','active',$5),($2,'tiq-native-league-11111111-1111-4111-8111-000000000090','Rallies','active',$6),($3,'tiq-native-league-11111111-1111-4111-8111-000000000090','Servers','active',$7),($4,'tiq-native-league-11111111-1111-4111-8111-000000000090','Returners','active',$7)`,
      [a,b,c,d,contact,player,unrelated])
    await db.query(`insert into team_profile_links(profile_user_id,team_name,league_name,source_type,source_record_id,status,team_roles) values
      ($1,'Aces','City League','tiq_entry',$2,'accepted',array['captain']),
      ($3,'Aces','Other League','tiq_entry',$2,'accepted',array['captain'])`, [captain,a,unrelated])
    await db.query("insert into calendar_venue_directory(id,facility_name,name_keys,street_address,city,state_code) values($1,'Court Club',array['court club'],'123 Main St','St. Louis','MO')",[venue])
    const date = (await db.query<{date:string}>('select (current_date+3)::text as date')).rows[0].date

    await db.exec('alter table public.account_deletion_requests add column automatic_consent boolean not null default false')
    await db.exec((await readFile('supabase/migrations/20261204000200_native_league_weather_delay.sql','utf8')).replaceAll('\r\n','\n'))
    const rpc=async(fn:string,args:unknown[])=>(await db.query<{result:Record<string,unknown>}>('select public.'+fn+' as result',args)).rows[0].result

    await db.exec('create table private.native_tournament_purchases(public_id text,environment text,status text,owner_id uuid,event_id uuid)')
    await db.exec('alter table public.tiq_tournament_entries add column if not exists native_registration jsonb not null default '+"'{}'::jsonb")
    // Load the real authorized plan reader/writer, without unrelated setup or entry-context migrations.
    const planSql=await readFile('supabase/migrations/20261114001600_native_tournament_draw_plan.sql','utf8')
    await db.exec('begin;'+planSql.slice(planSql.indexOf('create function private.native_tournament_plan_data')))
    await db.exec(await readFile('supabase/migrations/20261115000300_native_tournament_schedule_updates.sql','utf8'))
    await db.exec((await readFile('supabase/migrations/20261204000300_native_schedule_acknowledgements.sql','utf8')).replaceAll('\r\n','\n'))
    // The operations snapshot is tested with its full schema in the event-desk suite.
    await db.exec("create function private.native_event_operations_data(text) returns jsonb language sql stable as $$select jsonb_build_object('revision',md5('confirmation-test'))$$")
    await db.exec(`create function public.native_tournament_operations(p_owner uuid,p_event uuid) returns jsonb language sql security definer set search_path='' as $$
     select coalesce((select jsonb_build_object('revision',md5('confirmation-test'),'plan',jsonb_build_object('id',t.id,'divisions',
      (select jsonb_agg(jsonb_build_object('id',d.id)) from public.tiq_tournaments d where d.event_id=t.id)))
     from private.native_tournament_purchases p join public.tiq_tournaments t on t.id=p.public_id where p.owner_id=p_owner and p.event_id=p_event and p.status='paid' and t.created_by_user_id=p_owner),jsonb_build_object('code','missing'))$$`)
    await db.exec(await readFile('supabase/migrations/20261210000100_native_tournament_confirmations.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261210000300_native_schedule_change_history.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261211000100_native_schedule_requests.sql','utf8')).catch(error=>{throw Error(JSON.stringify({message:error.message,where:error.where,position:error.position,internalPosition:error.internalPosition,internalQuery:error.internalQuery}))})
    const requests=(actor:string,source:string,resource:string,action='read',data:object={},scope:object={})=>rpc('native_schedule_requests($1,$2,$3,$4,$5,$6)',[actor,source,resource,action,JSON.stringify(scope),JSON.stringify(data)])
    const ack=(actor:string,source:string,resource:string,action='read',expected:string|null=null,scope:object={})=>rpc('native_schedule_acknowledgement($1,$2,$3,$4,$5,$6)',[actor,source,resource,action,expected,JSON.stringify(scope)]).then(value=>value as unknown as ScheduleAcknowledgement&{code?:string;round:ScheduleAcknowledgement[]})
    const league='tiq-native-league-'+uuid(90)
    await db.exec('set role service_role')
    const match=await rpc('native_first_party_save_league_match($1,$2,$3,$4,null,null,$5,$6,$7,$8,$9,$10,90,false)',[coordinator,league,version,uuid(50),a,b,date,'18:00',venue,'3']) as unknown as {code:string;match:{id:string}}
    expect(match.code).toBe('saved')
    let state=await ack(captain,'league',match.match.id)
    expect(state).toMatchObject({canAcknowledge:true,acknowledged:false,manager:false,groups:[]})
    const original=await ack(captain,'league',match.match.id,'ack',state.revision)
    expect(original.acknowledged).toBe(true)
    expect((await ack(captain,'league',match.match.id,'ack',state.revision)).acknowledgedAt).toBe(original.acknowledgedAt)
    const managed=await ack(coordinator,'league',match.match.id)
    expect(managed.groups.find(g=>g.name==='Aces')?.acknowledged).toBe(true)
    expect(JSON.stringify(managed.groups)).not.toContain(captain)
    const historyRead=(actor:string,source:string,resource:string,scope:object={})=>rpc('native_schedule_acknowledgement_changes($1,$2,$3,$4,$5,$6)',[actor,source,resource,'read',null,JSON.stringify(scope)])
    expect((await historyRead(captain,'league',match.match.id))._changes).toMatchObject({records:[]})
    const requestIntent={action:'create',request:uuid(400),revision:state.revision,reason:'Our team cannot arrive before 7.',availability:'After 19:00'}
    const requested=await requests(captain,'league',match.match.id,'create',requestIntent)
    expect(requested).toMatchObject({receipt:uuid(400),requests:[{id:uuid(400),state:'pending',own:true,reason:requestIntent.reason}]})
    expect(await requests(captain,'league',match.match.id,'create',requestIntent)).toEqual(requested)
    expect(await requests(captain,'league',match.match.id,'create',{...requestIntent,reason:'Different retry'})).toEqual({code:'stale'})
    expect(await requests(captain,'league',match.match.id,'create',{...requestIntent,request:uuid(401)})).toEqual({code:'pending'})
    expect(await requests(unrelated,'league',match.match.id)).toEqual({code:'forbidden'})
    expect(await requests(player,'league',match.match.id)).toMatchObject({requests:[]})
    expect(await requests(captain,'league',league,'queue')).toEqual({code:'forbidden'})
    expect(await requests(coordinator,'league',league,'queue')).toMatchObject({requests:[{id:uuid(400),name:'Aces'}]})
    const pendingRequest=(requested.requests as {version:string}[])[0]
    const decision={action:'resolve',request:uuid(402),id:uuid(400),version:pendingRequest.version,revision:state.revision,reply:'Moved to the requested time.'}
    expect(await requests(coordinator,'league',match.match.id,'resolve',decision)).toEqual({code:'unchanged'})
    expect(await requests(player,'league',match.match.id,'decline',{...decision,action:'decline'})).toEqual({code:'forbidden'})
    expect((await ack(captain,'league',match.match.id)).acknowledged).toBe(true)
    const oldVersion=(await db.query<{version:string}>('select updated_at::text as version from public.tiq_league_schedule_items where id=$1',[match.match.id])).rows[0].version
    const moveArgs=[coordinator,league,version,uuid(51),match.match.id,oldVersion,a,b,date,'19:00',venue,'5','Rain delay']
    const move=()=>rpc('native_league_save_match_with_reason($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,90,false,$13)',moveArgs)
    expect(await move()).toMatchObject({code:'saved'})
    const revisedRequest=await requests(coordinator,'league',match.match.id)
    expect(revisedRequest).toMatchObject({requests:[{changed:true,state:'pending'}]})
    const resolvedIntent={...decision,revision:(revisedRequest.confirmation as ScheduleAcknowledgement).revision}
    expect(await requests(coordinator,'league',match.match.id,'resolve',resolvedIntent)).toMatchObject({receipt:uuid(402),requests:[{state:'resolved',reply:decision.reply}]})
    expect(await requests(coordinator,'league',match.match.id,'resolve',resolvedIntent)).toMatchObject({receipt:uuid(402),requests:[{state:'resolved'}]})
    expect(await requests(captain,'league',match.match.id)).toMatchObject({requests:[{state:'resolved',own:true}]})
    expect(await requests(coordinator,'league',league,'queue')).toMatchObject({requests:[]})
    expect(await requests(coordinator,'league',match.match.id,'read',{request:uuid(402)})).toMatchObject({receipt:uuid(402),requests:[{state:'resolved'}]})
    for(let index=0;index<7;index++){
     const create={...requestIntent,request:uuid(420+index),revision:resolvedIntent.revision}
     const saved=await requests(captain,'league',match.match.id,'create',create)
     const row=(saved.requests as {id:string;version:string}[]).find(item=>item.id===create.request)!
     expect(await requests(captain,'league',match.match.id,'withdraw',{action:'withdraw',request:uuid(430+index),id:row.id,version:row.version,revision:create.revision,reply:''})).toMatchObject({receipt:uuid(430+index)})
    }
    expect(await requests(captain,'league',match.match.id,'create',{...requestIntent,request:uuid(440),revision:resolvedIntent.revision})).toEqual({code:'rate_limited'})
    const moved=await historyRead(captain,'league',match.match.id)
    expect(projectScheduleChanges(moved._changes,moved as unknown as ScheduleAcknowledgement)).toMatchObject({available:true,baseline:'confirmed',comparison:{reason:'Rain delay',before:{time:'18:00',court:'3'},after:{time:'19:00',court:'5'}}})
    expect(await move()).toMatchObject({code:'saved'})
    expect((await historyRead(captain,'league',match.match.id))._changes).toMatchObject({records:[{reason:'Rain delay'}]})
    moveArgs[12]='Changed retry note';expect(await move()).toEqual({code:'stale'});moveArgs[12]='Rain delay'
    await db.exec('reset role')
    expect((await db.query<{value:string}>("select coalesce(current_setting('tenaceiq.schedule_change',true),'') as value")).rows[0].value).toBe('')
    // A failed transaction must not leave a pending predecessor or a phantom change.
    await db.exec('begin')
    await db.query("update tiq_league_schedule_items set scheduled_time='20:00' where id=$1",[match.match.id])
    await db.exec('rollback')
    expect((await db.query<{count:number}>('select count(*)::int as count from private.native_schedule_change_pending')).rows[0].count).toBe(0)
    expect((await db.query<{count:number}>("select count(*)::int as count from private.native_schedule_changes where source='league'")).rows[0].count).toBe(1)
    await db.exec('set role service_role')
    expect(await historyRead(unrelated,'league',match.match.id)).toEqual({code:'forbidden'})
    const delayContext=await rpc('native_league_weather_delay($1,$2,$3)',[coordinator,league,version])
    const delayIntent={source:'league',id:league,revision:delayContext.revision,request:uuid(52),minutes:30,matches:[match.match.id],notify:false,reason:'Courts drying'}
    const delay=()=>rpc('native_schedule_delay_with_reason($1,$2,$3,$4,$5,$6,$7,$8)',[coordinator,'league',league,version,delayContext.revision,uuid(52),JSON.stringify({intent:delayIntent}),'Courts drying'])
    expect(await delay()).toMatchObject({receipt:uuid(52)});expect(await delay()).toMatchObject({receipt:uuid(52)})
    const delayed=await historyRead(captain,'league',match.match.id)
    expect(delayed._changes).toMatchObject({records:[{reason:'Courts drying',before:{time:'19:00'},after:{time:'19:30'}},{reason:'Rain delay'}]})
    expect((await ack(coordinator,'league','round:'+league)).round).toHaveLength(1)
    expect((await ack(unrelated,'league',match.match.id)).code).toBe('forbidden')
    await db.exec('reset role')
    const room=uuid(91),practice=uuid(92),invite=uuid(93),person=uuid(94),privateLeague='Private team '+room
    await db.query("insert into internal_conversations(id,related_entity_type,related_entity_id,status,created_by_user_id) values($1,'team_room',concat_ws('__','practice aces',btrim(regexp_replace(lower($2),'[^a-z0-9]+',' ','g')),'4 5'),'open',$3)",[room,privateLeague,coordinator])
    for(const actor of [coordinator,player]){
      await db.query("insert into team_profile_links(profile_user_id,team_name,normalized_team_name,league_name,flight,source_type,source_record_id,status,team_roles) values($1,'Practice Aces','practice aces',$2,'4.5','tiq_entry',$3,'accepted',$4)",[actor,privateLeague,uuid(actor===coordinator?95:96),[actor===coordinator?'captain':'player']])
      await db.query("insert into internal_conversation_participants(conversation_id,profile_id) values($1,$2)",[room,actor])
    }
    await db.query("insert into internal_schedule_events(id,conversation_id,event_type,title,scheduled_date,scheduled_time,facility,status,created_by_user_id,metadata) values($1,$2,'captain_practice','Friday practice',$3,'18:00','City Courts','confirmed',$4,$5)",[practice,room,date,coordinator,JSON.stringify({teamName:'Practice Aces',leagueName:privateLeague,flight:'4.5',practiceEndTime:'19:00'})])
    await db.query('insert into captain_practice_invites(id,event_id,created_by_user_id) values($1,$2,$3)',[invite,practice,coordinator])
    await db.query("insert into captain_practice_invitees(id,invite_id,event_id,profile_id,player_name,normalized_name,response_status) values($1,$2,$3,$4,'Player','player','unanswered')",[person,invite,practice,player])
    await db.query("insert into captain_practice_invitees(invite_id,event_id,profile_id,player_name,normalized_name,response_status) values($1,$2,null,'Guest','guest','unanswered')",[invite,practice])
    await db.exec('set role service_role')
    state=await ack(player,'practice',practice)
    expect(state).toMatchObject({canAcknowledge:true})
    expect((await ack(player,'practice',practice,'ack',state.revision)).acknowledged).toBe(true)
    await db.exec('reset role')
    await db.query("update captain_practice_invitees set response_status='maybe',note='Private note' where id=$1",[person])
    await db.query("update internal_schedule_events set metadata=jsonb_set(metadata,'{practiceNotes}','\"New drills\"'),updated_at=clock_timestamp() where id=$1",[practice])
    await db.exec('set role service_role')
    expect((await ack(player,'practice',practice)).acknowledged).toBe(true)
    const staff=await ack(coordinator,'practice',practice)
    expect(staff.groups).toEqual([{name:'Guest',linked:false,acknowledged:false},{name:'Player',linked:true,acknowledged:true}])
    await db.exec('reset role')
    await db.query("update internal_schedule_events set scheduled_time='19:00',updated_at=clock_timestamp() where id=$1",[practice])
    await db.exec('set role service_role')
    expect(await ack(player,'practice',practice,'ack',state.revision)).toEqual({code:'stale'})
    state=await ack(player,'practice',practice)
    expect(state).toMatchObject({acknowledged:false,previouslyAcknowledged:true})
    expect((await ack(player,'practice',practice,'ack',state.revision)).acknowledged).toBe(true)
    await db.exec('reset role')
    const response=(await db.query<{response_status:string;note:string}>('select response_status,note from captain_practice_invitees where id=$1',[person])).rows[0]
    expect(response).toEqual({response_status:'maybe',note:'Private note'})
    await db.query('update team_profile_links set archived_at=clock_timestamp() where profile_user_id=$1 and league_name=$2',[player,privateLeague])
    await db.exec('set role service_role')
    expect(await ack(player,'practice',practice)).toEqual({code:'forbidden'})

    await db.exec('reset role')
    const rootId='tiq-native-event-'+uuid(110),divisionId='tiq-native-division-'+uuid(111),resource=divisionId+':r1-m1'
    await db.query("insert into tiq_tournaments(id,name,format,status,entrant_type,entrants,is_event,is_public,created_by_user_id,starts_on,results,schedule) values($1,'City Open','single_elimination','scheduled','players',array[]::text[],true,true,$2,$3,'{}','{}')",[rootId,coordinator,date])
    await db.query("insert into tiq_tournaments(id,name,format,status,entrant_type,entrants,is_event,event_id,is_public,created_by_user_id,starts_on,results,schedule) values($1,'Singles','single_elimination','scheduled','players',array['Player','Rival'],false,$2,true,$3,$4,'{}',$5)",[divisionId,rootId,coordinator,date,JSON.stringify({'r1-m1':{date,time:'10:00',court:'1'}})])
    await db.query("insert into private.native_tournament_purchases(public_id,environment,status,owner_id) values($1,'Production','paid',$2)",[rootId,coordinator])
    await db.query("insert into tiq_tournament_entries(id,tournament_id,submitted_by_user_id,player_name,status,native_registration) values($1,$2,$3,'Player','approved',$4)",[uuid(112),divisionId,player,JSON.stringify({version:'1',one:'Player',two:'',attested:true})])
    const scope=async()=>({version:(await db.query<{version:string}>('select updated_at::text as version from tiq_tournaments where id=$1',[divisionId])).rows[0].version,sides:['Player','Rival']})
    await db.query('update private.native_tournament_purchases set event_id=$1 where public_id=$2',[uuid(110),rootId])
    await db.query("update tiq_tournaments set event_details='{}',location_label='City Courts' where id=$1",[rootId])
    const batch=async(actor=coordinator,revision:string|null=null,selected:unknown=[{division:divisionId,match:'r1-m1',sides:['Player','Rival']}])=>{
     const expected=revision??(await db.query<{digest:string}>("select md5('confirmation-test') as digest")).rows[0].digest
     return rpc('native_tournament_confirmations($1,$2,$3,$4)',[actor,uuid(110),expected,JSON.stringify(selected)])
    }
    await db.exec('set role service_role')
    expect(await batch()).toMatchObject({matches:[{division:divisionId,match:'r1-m1',groups:[{name:'Player',state:'pending'},{name:'Rival',state:'unlinked'}]}]})
    expect(await batch(unrelated)).toEqual({code:'missing'})
    expect(await batch(coordinator,'0'.repeat(32))).toEqual({code:'stale'})
    expect(await batch(coordinator,null,[{division:divisionId,match:'r1-m1',sides:['Player','Other']}])).toEqual({code:'stale'})
    const duplicate={division:divisionId,match:'r1-m1',sides:['Player','Rival']}
    expect(await batch(coordinator,null,[duplicate,duplicate])).toEqual({code:'invalid'})
    let currentScope=await scope(),tournament=await ack(player,'tournament',resource,'read',null,currentScope)
    const tournamentIntent={action:'create',request:uuid(410),revision:tournament.revision,reason:'Work conflict.',availability:'After noon'}
    const tournamentRequested=await requests(player,'tournament',resource,'create',tournamentIntent,currentScope)
    expect(tournamentRequested).toMatchObject({requests:[{name:'Player',own:true,state:'pending'}]})
    const privateQueue=await requests(coordinator,'tournament',uuid(110),'queue')
    expect(privateQueue).toMatchObject({requests:[{resource,_sides:['Player','Rival']}],_draws:{[divisionId]:{entrants:['Player','Rival']}}})
    expect(await requests(contact,'tournament',resource,'read',{},currentScope)).toEqual({code:'forbidden'})
    const withdrawal={action:'withdraw',request:uuid(411),id:uuid(410),version:(tournamentRequested.requests as {version:string}[])[0].version,revision:tournament.revision,reply:''}
    expect(await requests(player,'tournament',resource,'withdraw',withdrawal,currentScope)).toMatchObject({requests:[{state:'withdrawn'}]})
    expect(await requests(player,'tournament',resource,'withdraw',withdrawal,currentScope)).toMatchObject({receipt:uuid(411)})
    const retryTournament={...tournamentIntent,request:uuid(412)}
    const secondTournament=await requests(player,'tournament',resource,'create',retryTournament,currentScope)
    const pendingTournament=(secondTournament.requests as {id:string;version:string}[]).find(r=>r.id===uuid(412))!
    const decline={action:'decline',request:uuid(413),id:uuid(412),version:pendingTournament.version,revision:tournament.revision,reply:'The court booking cannot move. Please contact the desk.'}
    expect(await requests(coordinator,'tournament',resource,'decline',decline,currentScope)).toMatchObject({requests:expect.arrayContaining([{id:uuid(412),state:'declined',reply:decline.reply}].map(value=>expect.objectContaining(value)))})
    expect((await ack(player,'tournament',resource,'read',null,currentScope)).acknowledged).toBe(false)
    expect(tournament.canAcknowledge).toBe(true)
    expect((await ack(player,'tournament',resource,'ack',tournament.revision,currentScope)).acknowledged).toBe(true)
    expect(await batch()).toMatchObject({matches:[{groups:[{name:'Player',state:'confirmed'},{name:'Rival',state:'unlinked'}]}]})
    expect((await ack(contact,'tournament',resource,'read',null,currentScope)).code).toBe('forbidden')
    await db.exec('reset role')
    await db.query("update tiq_tournaments set results=jsonb_build_object('another-match',jsonb_build_object('winner','Rival')),updated_at=clock_timestamp() where id=$1",[divisionId])
    await db.exec('set role service_role')
    currentScope=await scope()
    expect((await ack(player,'tournament',resource,'read',null,currentScope)).acknowledged).toBe(true)
    await db.exec('reset role')
    await db.query("update tiq_tournaments set schedule=jsonb_set(schedule,'{r1-m1,time}','\"11:00\"'),updated_at=clock_timestamp() where id=$1",[divisionId])
    await db.exec('set role service_role')
    currentScope=await scope()
    expect((await ack(player,'tournament',resource,'ack',tournament.revision,currentScope)).code).toBe('stale')
    tournament=await ack(player,'tournament',resource,'read',null,currentScope)
    expect(tournament).toMatchObject({acknowledged:false,previouslyAcknowledged:true})
    expect((await ack(coordinator,'tournament',resource,'read',null,currentScope)).groups).toEqual([{name:'Player',linked:true,acknowledged:false},{name:'Rival',linked:false,acknowledged:false}])
    const changed=await batch()
    expect(changed).toMatchObject({matches:[{groups:[{name:'Player',state:'changed'},{name:'Rival',state:'unlinked'}]}]})
    expect(JSON.stringify(changed)).not.toContain(player)
    expect(JSON.stringify(changed)).not.toContain('example.test')
    const history=await rpc('native_schedule_acknowledgement_changes($1,$2,$3,$4,$5,$6)',[player,'tournament',resource,'read',null,JSON.stringify(currentScope)])
    expect(history).toMatchObject({owner:player,source:'tournament',revision:tournament.revision,_changes:{available:true,owner:player,resource}})
    const evidence=history._changes as {records:{before:unknown;after:unknown}[]}
    expect(evidence.records.some(row=>JSON.stringify(row.before).includes('10:00')&&JSON.stringify(row.after).includes('11:00'))).toBe(true)
    expect(await rpc('native_schedule_acknowledgement_changes($1,$2,$3,$4,$5,$6)',[contact,'tournament',resource,'read',null,JSON.stringify(currentScope)])).toEqual({code:'forbidden'})
    const plan=await rpc('native_tournament_draw_plan($1,$2)',[coordinator,uuid(110)])
    const slotArgs=[coordinator,uuid(110),plan.revision,divisionId,'r1-m1',JSON.stringify({date,time:'11:30',court:'2'}),['Player','Rival'],'Courts drying']
    const savedSlot=await rpc('native_tournament_save_slot_with_reason($1,$2,$3,$4,$5,$6,$7,true,$8)',slotArgs)
    expect(savedSlot).not.toHaveProperty('code')
    currentScope=await scope()
    const annotated=await historyRead(player,'tournament',resource,currentScope)
    expect(projectScheduleChanges(annotated._changes,annotated as unknown as ScheduleAcknowledgement)).toMatchObject({available:true,comparison:{reason:'Courts drying',before:{time:'10:00'},after:{time:'11:30',court:'2'}}})
    expect(await rpc('native_tournament_save_slot_with_reason($1,$2,$3,$4,$5,$6,$7,true,$8)',[contact,...slotArgs.slice(1)])).toEqual({code:'missing'})
    await db.exec('reset role')
    const before=(await db.query<{count:number}>('select count(*)::int as count from private.native_schedule_acknowledgements')).rows[0].count
    await db.query("update tiq_tournaments set event_details=jsonb_build_object('venueName','','timeZone','') where id=$1",[rootId])
    await db.exec('set role service_role')
    // Empty venue/time-zone fields use the same fallback and canonical digest as a player confirmation.
    currentScope=await scope();tournament=await ack(player,'tournament',resource,'read',null,currentScope)
    await ack(player,'tournament',resource,'ack',tournament.revision,currentScope)
    expect(await batch()).toMatchObject({matches:[{groups:[{state:'confirmed'},{state:'unlinked'}]}]})
    await batch();await batch()
    await db.exec('reset role')
    expect((await db.query<{count:number}>('select count(*)::int as count from private.native_schedule_acknowledgements')).rows[0].count).toBe(before)
    const currentRequest=await requests(player,'tournament',resource,'read',{},await scope())
    const assignmentIntent={...tournamentIntent,request:uuid(450),revision:(currentRequest.confirmation as ScheduleAcknowledgement).revision}
    expect(await requests(player,'tournament',resource,'create',assignmentIntent,await scope())).toMatchObject({receipt:uuid(450)})
    await db.exec('reset role');await db.query("update tiq_tournaments set entrants=array['Player','Alternate'],updated_at=clock_timestamp() where id=$1",[divisionId]);await db.exec('set role service_role')
    const changedScope={...await scope(),sides:['Player','Alternate']},changedAssignment=await ack(player,'tournament',resource,'read',null,changedScope)
    const freshAssignment=await requests(player,'tournament',resource,'create',{...assignmentIntent,request:uuid(451),revision:changedAssignment.revision},changedScope)
    expect(freshAssignment).toMatchObject({receipt:uuid(451),requests:[{id:uuid(451),state:'pending'}]})
    await db.exec('reset role');await db.query("update tiq_tournaments set entrants=array['Player','Rival'],updated_at=clock_timestamp() where id=$1",[divisionId])
    await db.exec("update private.native_schedule_requests set state='withdrawn' where source='tournament' and state='pending'")
    // Fifty stale assignment rows must not hide the next current request.
    await db.query(`insert into private.native_schedule_requests(id,requester_id,organizer_id,source,resource,event_id,division_id,binding,sides,title,contact_name,schedule_digest,snapshot,reason,availability,last_action_id,last_action_actor,last_action_digest,requested_at)
     select ('11111111-1111-4111-8111-'||lpad((600+n)::text,12,'0'))::uuid,$1,$2,'tournament',$3,$4,$5,
      jsonb_build_array('Player',case when n=51 then 'Rival' else 'Outdated '||n end)::text,jsonb_build_array('Player',case when n=51 then 'Rival' else 'Outdated '||n end),
      'Player vs Rival','Player',$6,$7::jsonb,'Schedule conflict','',('11111111-1111-4111-8111-'||lpad((600+n)::text,12,'0'))::uuid,$1,md5('{}'),clock_timestamp()+make_interval(secs=>n)
     from generate_series(1,51) n`,[player,coordinator,resource,rootId,divisionId,tournament.revision,JSON.stringify(tournament.snapshot)])
    await db.exec('set role service_role')
    expect(await requests(coordinator,'tournament',uuid(110),'queue')).toMatchObject({more:true,next:uuid(650),requests:expect.any(Array)})
    expect(await requests(coordinator,'tournament',uuid(110),'queue',{after:uuid(650)})).toMatchObject({more:false,next:null,requests:[{id:uuid(651),_sides:['Player','Rival']}]})
    expect(await requests(coordinator,'tournament',uuid(110),'queue',{after:uuid(400)})).toEqual({code:'stale'})
    await db.exec('reset role')
    await db.query('insert into account_deletion_requests(account_id,automatic_consent) values($1,true)',[player])
    await db.exec('set role service_role')
    expect(await batch()).toMatchObject({matches:[{groups:[{state:'unlinked'},{state:'unlinked'}]}]})
    expect(await requests(player,'tournament',resource,'read',{},await scope())).toEqual({code:'missing'})
    expect(await requests(coordinator,'tournament',resource,'read',{},await scope())).toMatchObject({requests:[]})

    // Retention removes the oldest revisions without changing current access or inventing a baseline.
    await db.exec('reset role')
    for(let index=0;index<22;index++){
      const matchVersion=(await db.query<{v:string}>('select updated_at::text as v from tiq_league_schedule_items where id=$1',[match.match.id])).rows[0].v
      await db.exec('set role service_role')
      expect(await rpc('native_first_party_save_league_match($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,90,false)',[coordinator,league,version,uuid(200+index),match.match.id,matchVersion,a,b,date,'19:30',venue,String(index+1)])).toMatchObject({code:'saved'})
      await db.exec('reset role')
    }
    expect((await db.query<{count:number}>("select count(*)::int as count from private.native_schedule_changes where source='league'")).rows[0].count).toBe(20)
    await db.exec('set role service_role')
    expect((await historyRead(captain,'league',match.match.id))._changes).toMatchObject({limited:true})
    await db.exec('reset role')
    await db.query('delete from tiq_league_schedule_items where id=$1',[match.match.id])
    expect((await db.query<{count:number}>("select count(*)::int as count from private.native_schedule_changes where source='league'")).rows[0].count).toBe(0)
    expect((await db.query<{count:number}>("select count(*)::int as count from private.native_schedule_requests where source='league'")).rows[0].count).toBe(0)
    await db.exec('set role service_role')
    await expect(db.query('select * from private.native_schedule_requests')).rejects.toMatchObject({code:'42501'})

    await db.exec('reset role;set role authenticated')
    await expect(batch()).rejects.toMatchObject({code:'42501'})
    await expect(ack(player,'practice',practice)).rejects.toMatchObject({code:'42501'})
    await expect(db.query('select * from private.native_schedule_acknowledgements')).rejects.toMatchObject({code:'42501'})
    await expect(historyRead(player,'tournament',resource,currentScope)).rejects.toMatchObject({code:'42501'})
    await expect(move()).rejects.toMatchObject({code:'42501'})
    await expect(requests(captain,'league',match.match.id)).rejects.toMatchObject({code:'42501'})
    await expect(db.query('select * from private.native_schedule_requests')).rejects.toMatchObject({code:'42501'})
    for(const table of ['native_schedule_changes','native_schedule_change_contexts','native_schedule_change_pending'])await expect(db.query('select * from private.'+table)).rejects.toMatchObject({code:'42501'})
  }finally{await db.close()}
},30000)
