import {Capacitor,registerPlugin} from '@capacitor/core'
import {Share,type ShareOptions,type ShareResult} from '@capacitor/share'

type InvitationCard=keyof typeof import('../../lib/invitation-cards.json')

type SelectedContact={name?:string|string[];tel?:string[];email?:string[]}
type ContactPicker={select:(fields:string[],options:{multiple:boolean})=>Promise<SelectedContact[]>}
const native=registerPlugin<{
 pick:()=>Promise<{contacts:SelectedContact[]}>
 draftText:(draft:{phone:string;message:string;card:InvitationCard})=>Promise<void>
 shareInvitation:(draft:{title:string;message:string;card:InvitationCard})=>Promise<ShareResult>
}>('TiqTeamContacts')
const webPicker=()=>(navigator as Navigator&{contacts?:ContactPicker}).contacts
const enabled=()=>Capacitor.isPluginAvailable('TiqTeamContacts')

export const canPickPlayers=()=>enabled()||!!webPicker()?.select
export const canTextPlayer=()=>enabled()
export const inviteText=(phone:string,message:string,card:InvitationCard)=>native.draftText({phone:phone.replace(/[^+0-9]/g,''),message,card})

// Keep the actual invitation in the text. A recipient can open it even if
// their messaging app omits the image. Never render private data into art.
export function shareInvitation(card:InvitationCard,options:ShareOptions){
 if(Capacitor.getPlatform()!=='ios'||!enabled())return Share.share(options)
 const message=[options.text,options.url].filter(Boolean).join('\n')
 return native.shareInvitation({title:options.title||'TenAceIQ',message,card})
}

export async function pickPlayers(){
 const clean=(items?:string[])=>[...new Set((items??[]).map(v=>v.trim()).filter(Boolean))]
 try{
  const selected=enabled()?(await native.pick()).contacts:await webPicker()?.select(['name','tel','email'],{multiple:true})
  if(!selected||selected.length>150)throw Error()
  return selected.map(c=>{
   const player=(Array.isArray(c.name)?c.name[0]:c.name)?.trim()||''
   const phones=clean(c.tel),emails=clean(c.email)
   return {player,phones,emails}
  })
 }catch(error){
  if(error instanceof Error&&error.name==='AbortError')return []
  throw Error('Choose up to 150 contacts or enter a player manually.')
 }
}
