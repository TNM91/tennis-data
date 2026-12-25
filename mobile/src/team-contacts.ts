import {Capacitor,registerPlugin} from '@capacitor/core'
import {Share,type ShareOptions,type ShareResult} from '@capacitor/share'

type InvitationCard=keyof typeof import('../../lib/invitation-cards.json')

type SelectedContact={name?:string|string[];tel?:string[];email?:string[]}
type ContactPicker={select:(fields:string[],options:{multiple:boolean})=>Promise<SelectedContact[]>}
const native=registerPlugin<{
 pick:()=>Promise<{contacts:SelectedContact[]}>
 draftText:(draft:{phone:string;message:string;card:InvitationCard})=>Promise<void>
 shareInvitation:(draft:{title:string;message:string;card:InvitationCard;isLink:boolean})=>Promise<ShareResult>
}>('TiqTeamContacts')
const webPicker=()=>(navigator as Navigator&{contacts?:ContactPicker}).contacts
const enabled=()=>Capacitor.isPluginAvailable('TiqTeamContacts')

export const canPickPlayers=()=>enabled()||!!webPicker()?.select
export const canTextPlayer=()=>enabled()
export const inviteText=(phone:string,url:string,card:InvitationCard)=>native.draftText({phone:phone.replace(/[^+0-9]/g,''),message:url,card})

// The invitation URL supplies both the action and its preview. A free-form
// schedule or hitting plan carries details that must survive sharing intact.
export function shareInvitation(card:InvitationCard,options:ShareOptions){
 const {title,url,dialogTitle}=options
 const isLink=!!url?.startsWith('https://www.tenaceiq.com/')
 if(Capacitor.getPlatform()!=='ios'||!enabled())return Share.share(isLink?{title,url,dialogTitle}:options)
 const message=isLink?url!:[options.text,url].filter(Boolean).join('\n')
 return native.shareInvitation({title:title||'TenAceIQ',message,card,isLink})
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
