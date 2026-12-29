import {it,expect,vi} from 'vitest'
import {createRecapReminders} from '../../mobile/src/recap-reminder'

type Alert={id:number;extra:{recap:string}}
function device(){
 let display='prompt',saved:string|null=null
 let tap:((event:{notification:Alert})=>void)|undefined
 const pending=new Map<number,Alert>()
 const plugin={
  addListener:async(_:string,callback:typeof tap)=>{tap=callback},
  checkPermissions:async()=>({display}),
  requestPermissions:vi.fn(async()=>({display:display='granted'})),
  schedule:vi.fn(async({notifications}:{notifications:Alert[]})=>{
   for(const row of notifications)pending.set(row.id,row)
  }),
  cancel:vi.fn(async({notifications}:{notifications:{id:number}[]})=>{
   for(const row of notifications)pending.delete(row.id)
  }),
  getPending:async()=>({notifications:[...pending.values()]})
 }
 const storage={getItem:()=>saved,removeItem:()=>{saved=null},setItem:(_:string,value:string)=>{saved=value}}
 const start=()=>createRecapReminders(plugin as unknown as Parameters<typeof createRecapReminders>[0],()=>storage)
 const service=start(),resume=vi.fn()
 void service.listen(resume)
 return {service,plugin,storage,pending,start,resume,tap:(notification:Alert)=>tap?.({notification}),
  alert:()=>[...pending.values()][0],block:()=>{display='denied'}}
}

it('asks only on opt-in and schedules one generic Sunday reminder in local time',async()=>{
 const {service,plugin,pending,alert,tap}=device()
 const user='owner-private'
 await service.setOwner(user)
 expect(await service.status(user)).toEqual({})
 expect(plugin.requestPermissions).not.toHaveBeenCalled()
 expect(await service.change(user,18)).toEqual({hour:18})
 const original=alert()
 expect(original).toMatchObject({isExactNotification:false,schedule:{on:{weekday:1,hour:18,minute:0,second:0}}})
 expect(Object.keys(original.extra)).toEqual(['recap'])
 expect(JSON.stringify(original)).not.toContain(user)
 await service.change(user,9)
 expect(await service.status(user)).toEqual({hour:9,denied:false})
 expect(plugin.requestPermissions).toHaveBeenCalledTimes(1)
 expect(pending.size).toBe(1)
 tap(original)
 expect(service.pendingOwner()).toBeUndefined()
 tap(alert())
 expect(service.pendingOwner()).toBe(user)
 service.consume()
 expect(service.pendingOwner()).toBeUndefined()
 const old=alert()
 await service.change(user,null)
 expect(pending.size).toBe(0)
 tap(old)
 expect(service.pendingOwner()).toBeUndefined()
})

it('routes a cold tap only to its owner and drops it on sign-out or a change of account',async()=>{
 const {service,alert,pending,start,tap}=device()
 await service.setOwner('player')
 await service.change('player',12)
 const old=alert()
 const fresh=start()
 await fresh.listen(()=>{})
 tap(old)
 await fresh.setOwner('player')
 expect(fresh.pendingOwner()).toBe('player')
 await fresh.setOwner('other')
 expect(pending.size).toBe(0)
 tap(old)
 expect(fresh.pendingOwner()).toBeUndefined()
 expect(await fresh.change('player',12)).toEqual({error:true})
 await fresh.change('other',20)
 await fresh.setOwner(null)
 expect(pending.size).toBe(0)
})

it('abandons an opt-in if the account changes while the permission sheet is open',async()=>{
 const {service,plugin,pending}=device()
 await service.setOwner('first')
 let finish!:()=>void
 const started=new Promise<void>(resolve=>{
  plugin.requestPermissions.mockImplementationOnce(()=>new Promise(done=>{
   finish=()=>done({display:'granted'})
   resolve()
  }))
 })
 const result=service.change('first',18)
 await started
 const next=service.setOwner('second')
 finish()
 await next
 expect(await result).toEqual({error:true})
 expect(plugin.schedule).not.toHaveBeenCalled()
 expect(pending.size).toBe(0)
})

it('rejects invalid times, respects denied permission and allows turning off a blocked reminder',async()=>{
 const {service,block,plugin,pending}=device()
 await service.setOwner('player')
 expect(await service.change('player',2)).toEqual({error:true})
 expect(plugin.requestPermissions).not.toHaveBeenCalled()
 await service.change('player',9)
 block()
 expect(await service.status('player')).toEqual({hour:9,denied:true})
 await service.change('player',null)
 expect(await service.change('player',18)).toEqual({denied:true})
 expect(plugin.requestPermissions).toHaveBeenCalledTimes(1)
 expect(pending.size).toBe(0)
})

it('cleans up an orphan after settings are lost without affecting another notification',async()=>{
 const {service,start,storage,pending}=device()
 await service.setOwner('player')
 await service.change('player',18)
 pending.set(2,{id:2,extra:{recap:'other'}})
 storage.removeItem()
 await start().setOwner('player')
 expect([...pending.keys()]).toEqual([2])
})

it('does not claim success if storage or the phone scheduler fails',async()=>{
 const {service,plugin,storage,pending}=device()
 await service.setOwner('player')
 plugin.schedule.mockRejectedValueOnce(Error())
 expect(await service.change('player',18)).toEqual({error:true})
 expect(storage.getItem()).toBeNull()
 storage.setItem=()=>{throw Error()}
 expect(await service.change('player',9)).toEqual({error:true})
 expect(plugin.schedule).toHaveBeenCalledTimes(1)
 expect(pending.size).toBe(0)
})
