type Device=NonNullable<typeof import('../../mobile/src/recap-device').recapDevice>
type Request=Parameters<Device['schedule']>[0]
const query=new URL(location.href).searchParams
let listener:((event:unknown)=>void)|undefined
const state={
 permission:'prompt',requests:0,pending:[] as Request['notifications'],
 tap:()=>listener?.({notification:state.pending[0]})
}
Object.assign(window,{recapFixture:state})
const plugin={
 addListener:async(_:string,fn:typeof listener)=>{listener=fn;return {remove:async()=>{listener=undefined}}},
 getPending:async()=>({notifications:state.pending}),
 checkPermissions:async()=>({display:state.permission}),
 requestPermissions:async()=>{
  state.requests++
  state.permission=query.has('deny-reminder')?'denied':'granted'
  return {display:state.permission}
 },
 schedule:async({notifications}:Request)=>{
  for(const row of notifications)state.pending=[...state.pending.filter(item=>item.id!==row.id),row]
  return {notifications}
 },
 cancel:async()=>{state.pending=[]}
}
export const recapDevice=query.has('recap-reminder')?plugin as unknown as Device:undefined
