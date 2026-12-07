import {expect,it} from 'vitest'
import {sandboxCompetitionDb} from '../../tests/fixtures/sandbox-competition-db'

const id=(n:number)=>'71000000-0000-4000-8000-'+String(n).padStart(12,'0')

it('recovers recorded Sandbox receipts once, skips changed setups, and preserves the live purchase',async()=>{
  const fixture=await sandboxCompetitionDb({recover:false}),db=fixture.db
  const rpc=async(fn:string,args:unknown[])=>(await db.query<{result:Record<string,unknown>}>('select public.'+fn+' as result',args)).rows[0].result
  try{
    for(const n of [1,2,3,4]){
      await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())',[id(n),n+'@example.test'])
      await db.query("insert into profiles(id,email,role) values($1,$2,'member')",[id(n),n+'@example.test'])
    }
    const league=async(n:number,environment:string)=>{
      await rpc('save_native_league_draft($1,null,$2,$3)',[id(n),id(n+10),JSON.stringify({name:'Recovery season',format:'team',startsOn:'2099-06-01',weeks:4,location:'Sample club',timeZone:'UTC'})])
      expect(await rpc('native_league_checkout($1,$2,$3,$4,$5,$6)',[id(n),id(n+10),environment,'prepare',id(n+20),id(n+30)])).toMatchObject({state:'pending'})
    }
    const tournament=async(n:number)=>{
      const event=id(n+10),revision=id(n+30)
      await rpc('save_native_tournament_draft($1,null,$2,$3)',[id(n),event,JSON.stringify({name:'Recovery open',date:'2099-06-06',venue:'Sample club',division:'Singles',discipline:'singles',format:'round_robin'})])
      await rpc('prepare_native_tournament($1,$2)',[id(n),event])
      await rpc('save_native_tournament_settings($1,$2,null,$3,$4)',[id(n),event,revision,JSON.stringify({timeZone:'UTC',registrationClosesOn:'2099-06-04',divisions:[{id:id(n+40),name:'Singles',discipline:'singles',format:'round_robin'}]})])
      expect(await rpc('native_tournament_checkout($1,$2,$3,$4,$5,$6,$7)',[id(n),event,'Sandbox','prepare',id(n+20),revision,revision])).toMatchObject({state:'pending'})
    }
    await league(1,'Sandbox');await tournament(2);await league(3,'Production');await tournament(4)
    const live=await rpc('complete_native_league_purchase($1,$2,$3,$4,$5,$6,false)',[id(3),id(13),id(23),'Production','3003','2026-12-07T12:00:00Z'])
    expect(live).toMatchObject({state:'paid',publicId:expect.any(String)})
    // The exact stored state produced by the previous completion functions:
    // a verified paid Sandbox transaction, but no corresponding workspace.
    await db.query("update private.native_league_purchases set state='paid',transaction_id='3001',signed_at='2026-12-07T12:00:00Z' where owner_id=$1",[id(1)])
    await db.query("update private.native_tournament_purchases set status='paid',transaction_id=case when owner_id=$1 then '3002' else '3004' end,signed_at='2026-12-07T12:00:00Z'",[id(2)])
    await db.query('update private.native_tournament_setups set settings_revision=$1 where owner_id=$2',[id(99),id(4)])
    await fixture.migration('20261207000400_private_sandbox_recovery')
    const rows=(await db.query<{owner_id:string;public_id:string|null;is_public:boolean|null;native_purchase_environment:string|null}>(
      'select purchase.owner_id,purchase.public_id,item.is_public,item.native_purchase_environment from private.native_league_purchases purchase left join public.tiq_leagues item on item.id=purchase.public_id union all select purchase.owner_id,purchase.public_id,item.is_public,item.native_purchase_environment from private.native_tournament_purchases purchase left join public.tiq_tournaments item on item.id=purchase.public_id order by owner_id')).rows
    expect(rows).toEqual([
      {owner_id:id(1),public_id:expect.any(String),is_public:false,native_purchase_environment:'Sandbox'},
      {owner_id:id(2),public_id:expect.any(String),is_public:false,native_purchase_environment:'Sandbox'},
      {owner_id:id(3),public_id:live.publicId,is_public:true,native_purchase_environment:'Production'},
      {owner_id:id(4),public_id:null,is_public:null,native_purchase_environment:null},
    ])
    expect(await rpc('complete_native_league_purchase($1,$2,$3,$4,$5,$6,false)',[id(1),id(11),id(21),'Sandbox','3001','2026-12-07T12:00:00Z']))
      .toMatchObject({state:'paid',publicId:null,privateId:rows[0].public_id})
    expect(await rpc('complete_native_tournament_purchase($1,$2,$3,$4,$5,false,$6)',[id(2),id(22),'Sandbox','3002','2026-12-07T12:00:00Z',id(12)]))
      .toMatchObject({state:'paid',publicId:null,privateId:rows[1].public_id})
    expect((await db.query('select id from public.tiq_leagues')).rows).toHaveLength(2)
    expect((await db.query('select id from public.tiq_tournaments')).rows).toHaveLength(2)
    expect((await db.query('select id from public.internal_notifications')).rows).toEqual([])
  }finally{await fixture.close()}
},30000)
