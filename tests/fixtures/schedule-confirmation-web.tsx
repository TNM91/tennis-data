import {createRoot} from 'react-dom/client'
import ScheduleConfirmationEntry from '../../app/schedule/confirm/schedule-confirmation-entry'
import {scheduleConfirmationQuery} from '../../lib/schedule-confirmation-link'
import {scheduleConfirmationFixture} from './schedule-confirmation-data'
import {scheduleOwner,currentScheduleOwner,setScheduleOwner} from './schedule-confirmation-auth'
const fixture=scheduleConfirmationFixture(scheduleOwner),query=new URL(location.href).searchParams,params:Record<string,string|string[]>=Object.create(null)
for(const key of new Set(query.keys()))if(key!=='signed-out')params[key]=query.getAll(key).length===1?query.get(key)!:query.getAll(key)
const original=window.fetch.bind(window)
window.fetch=async(input,init)=>{
 const url=typeof input==='string'?input:input instanceof URL?input.href:input.url
 if(!new URL(url,location.origin).pathname.endsWith('/competitions/acknowledgement'))return original(input,init)
 const reply=await fixture.request(url,init?.method||'GET',init?.body?JSON.parse(String(init.body)):null,currentScheduleOwner()||'')
 return Response.json(reply.data,{status:reply.status})
}
Object.assign(window,{scheduleFixture:{...fixture,setOwner:setScheduleOwner,owner:scheduleOwner}})
createRoot(document.querySelector('#app')!).render(<ScheduleConfirmationEntry selection={scheduleConfirmationQuery(params)}/>)
