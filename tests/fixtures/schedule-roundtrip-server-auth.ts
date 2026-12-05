import type {PGlite} from '@electric-sql/pglite'
import {roundtripIds} from './schedule-roundtrip-db'
export {accountResponse,readAccountJson} from '../../lib/mobile-account-auth'

export type RoundtripBackend={db:PGlite;calls:{actor:string;action:string;resource:string}[]}
declare global {var scheduleRoundtripBackend:RoundtripBackend|undefined}
export async function verifiedAccount(request:Request){
 const actor=request.headers.get('authorization')?.match(/^Bearer roundtrip:([a-f0-9-]{36})$/)?.[1]
 return actor&&Object.values(roundtripIds).slice(0,3).includes(actor)?{user:{id:actor},token:'synthetic-only'}:null
}
export function accountClient(key:string){
 if(key!=='isolated-schedule-test-key')throw Error('No production database is allowed')
 return {rpc:(name:string,args:Record<string,unknown>)=>({retry:async(enabled:boolean)=>{
  if(enabled!==false||name!=='native_schedule_acknowledgement')throw Error('Unexpected RPC or retry')
  const state=globalThis.scheduleRoundtripBackend;if(!state)throw Error('No isolated backend')
  state.calls.push({actor:String(args.p_actor),action:String(args.p_action),resource:String(args.p_resource)})
  const data=await state.db.transaction(async tx=>{
   await tx.exec('set local role service_role')
   return (await tx.query<{result:unknown}>('select public.native_schedule_acknowledgement($1,$2,$3,$4,$5,$6) as result',[args.p_actor,args.p_source,args.p_resource,args.p_action,args.p_expected,JSON.stringify(args.p_scope)])).rows[0].result
  })
  return {data,error:null}
 }})}
}
