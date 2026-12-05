import './mobile-navigation'
import {openSyntheticLink} from './mobile-navigation-app'
import {navigationOwner,currentNavigationOwner,switchNavigationOwner} from './mobile-navigation-client'
import {openChatLink} from '../../mobile/src/chat-links'
import {scheduleConfirmationFixture} from './schedule-confirmation-data'
const fixture=scheduleConfirmationFixture(navigationOwner),original=window.fetch.bind(window)
let external=0
window.fetch=async(input,init)=>{
 const url=typeof input==='string'?input:input instanceof URL?input.href:input.url
 if(!new URL(url,location.origin).pathname.endsWith('/competitions/acknowledgement'))return original(input,init)
 const reply=await fixture.request(url,init?.method||'GET',init?.body?JSON.parse(String(init.body)):null,currentNavigationOwner())
 return Response.json(reply.data,{status:reply.status})
}
Object.assign(window,{scheduleFixture:{...fixture,open:openSyntheticLink,switchOwner:switchNavigationOwner,chat:(url:string)=>openChatLink(url,()=>true,async()=>{external++}),external:()=>external}})
