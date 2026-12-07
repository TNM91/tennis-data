import { CapacitorHttp } from '@capacitor/core'
import type { SupabaseClient } from '@supabase/supabase-js'
import { scenarioOwner,type ScenarioSend } from './captain-scenarios-data'
import { html } from './match-details'

export function openSandboxEntries(
  client:SupabaseClient,owner:string,kind:'league'|'tournament',id:string,current:()=>boolean,
  trigger:HTMLElement,close:(refresh:boolean)=>void,send:ScenarioSend=options=>CapacitorHttp.post(options),
) {
  const dialog=document.createElement('dialog'),title='sandbox-entries-'+crypto.randomUUID()
  dialog.className='captain-lineup-dialog competitions-dialog league-entry-dialog'
  dialog.setAttribute('aria-labelledby',title)
  let disposed=false,busy=false,attempted=false,notice=''
  const active=()=>!disposed&&current()
  const dispose=()=>{
    if(disposed)return
    disposed=true;dialog.remove();close(attempted)
    if(current()&&trigger.isConnected)trigger.focus({preventScroll:true})
  }
  const back=()=>{if(!busy)dispose();return true}
  const render=()=>{
    dialog.innerHTML='<header class="competition-header"><button type="button" class="secondary" data-sandbox-back'+
      (busy?' disabled':'')+'>Back</button></header><div class="competition-hero"><small>Private test</small><h2 id="'+title+
      '" tabindex="-1">Load sample participants?</h2></div><p>Add two confirmed entries and one request to review in this empty test '+kind+
      '. The names are fictional and stay inside this private test.</p><p>No invitations are sent.</p><p role="status" data-sandbox-status tabindex="-1">'+
      html(notice)+'</p><button type="button" data-sandbox-confirm'+(busy?' disabled':'')+'>'+
      (busy?'Loading sample participants…':attempted?'Check sample participants':'Load sample participants')+'</button>'
    dialog.querySelector('[data-sandbox-back]')?.addEventListener('click',back)
    const confirm=dialog.querySelector<HTMLButtonElement>('[data-sandbox-confirm]')
    confirm?.addEventListener('click',()=>{if(confirm.isConnected&&dialog.contains(confirm))void save()})
  }
  const save=async()=>{
    if(!active()||busy)return
    busy=true;notice='';render()
    try{
      const session=await scenarioOwner(client,owner,active)
      if(!active())return
      attempted=true
      const result=await send({
        url:'https://www.tenaceiq.com/api/mobile/first-party/sandbox/entries',method:'POST',
        headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json','Cache-Control':'no-store'},
        data:{kind,id},responseType:'json',disableRedirects:true,webFetchExtra:{cache:'no-store'},
        connectTimeout:12000,readTimeout:30000,
      })
      await scenarioOwner(client,owner,active)
      if(!active())return
      if(result.status===409&&result.data?.code==='not_empty')throw Error('This test already has entries or matches. Return to the organizer tools to continue.')
      if(result.status!==200||result.data?.ok!==true||result.data.scope!=='first-party'||
        result.data.owner!==owner||result.data.kind!==kind||result.data.id!==id||result.data.seeded!==true)
        throw Error('Could not confirm the sample entries. Check again to recover the same request.')
      dispose()
    }catch(error){
      if(!active()){dispose();return}
      notice=error instanceof Error && error.message==='This test already has entries or matches. Return to the organizer tools to continue.'
        ? error.message : attempted?'Could not confirm the sample entries. Check again to recover the same request.':'Sign in again to use this private test.'
    }finally{
      if(active()){busy=false;render();dialog.querySelector<HTMLElement>('[data-sandbox-status]')?.focus({preventScroll:true})}
    }
  }
  render();document.body.append(dialog);dialog.showModal();dialog.querySelector<HTMLElement>('h2')?.focus({preventScroll:true})
  dialog.addEventListener('cancel',event=>{event.preventDefault();back()})
  return {dispose,back,isOpen:()=>!disposed&&dialog.open}
}
