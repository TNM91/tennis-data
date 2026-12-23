export const workspacePicker='<div class="workspace-picker" role="group" aria-label="Workspace"><span aria-current="true">Personal</span><button type="button" data-app-destination="schools">Schools · Demo</button></div>'

export function openSchoolWorkspace(trigger:HTMLButtonElement,guest=false){
 if(document.querySelector('dialog[open]'))return
 const dialog=document.createElement('dialog')
 dialog.className='school-workspace'
 dialog.setAttribute('aria-label','Schools demo')
 dialog.innerHTML='<div class="workspace-picker" role="group" aria-label="Workspace"><button type="button" autofocus>Personal</button><span aria-current="true">Schools · Demo</span></div><iframe sandbox="allow-scripts" title="North Ridge High varsity demo" src="./schools.html#workspace"></iframe>'
 const position=window.scrollY
 if(guest)dialog.querySelector('button')!.textContent='Back'
 dialog.querySelector('button')!.onclick=()=>dialog.close()
 dialog.onclose=()=>{
  dialog.remove()
  if(trigger.isConnected){
   trigger.focus({preventScroll:true})
   window.scrollTo({top:position,behavior:'instant'})
  }
 }
 document.body.append(dialog)
 dialog.showModal()
}
