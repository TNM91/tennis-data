import {render} from './ui.js'
import views from './varsity-demo.json'
const roles=document.getElementById('roles')
function openRole(role){
 render(views[role])
 document.querySelector('#intro nav')?.remove()
 document.querySelector('#reporting')?.remove()
 if(role==='coach'){
  const menu=document.createElement('div')
  menu.className='tourMenu'
  const launch={
   'Practice Live':()=>document.querySelector('.eventItem [data-act=openLive]').click(),
   'Challenge ladder':()=>document.querySelector('[data-act=goLadder]').click(),
   'Doubles picks':()=>{
    const f=document.querySelector('form[data-action=dual]')
    f.closest('details').open=true
    if(!f.querySelector('[data-format=Doubles]'))f.querySelector('[data-line=Doubles]').click()
    f.querySelector('.suggestions').scrollIntoView({block:'center'})
   },
   'Match Day':()=>document.querySelector('.command').scrollIntoView({block:'start'}),
   'Player card':()=>{
    const picker=document.querySelector('[name=profilePlayer]')
    picker.value=views.athlete.me.id
    picker.dispatchEvent(new Event('change',{bubbles:true}))
    document.querySelector('.playerBadge').scrollIntoView({block:'start'})
   },
   'Awards night':()=>document.querySelector('[data-act=goAwards]').click()
  }
  for(const [title,open] of Object.entries(launch)){
   const b=document.createElement('button')
   b.textContent=title
   b.onclick=open
   menu.append(b)
  }
  document.querySelector('#intro').append(menu)
 }
 for(const b of roles.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.value===role))
 lockInputs()
 document.getElementById('status').textContent=''
 window.scrollTo(0,0)
}
function lockInputs(){
 for(const b of document.querySelectorAll('button[type=submit]:enabled')){
  b.disabled=true
  b.textContent+=' · Demo only'
 }
 for(const el of document.querySelectorAll('textarea,input[type=text],input[type=file]'))el.disabled=true
}
new MutationObserver(lockInputs).observe(document.getElementById('content'),{childList:true,subtree:true})
roles.addEventListener('click',e=>{if(e.target.matches('button'))openRole(e.target.value)})
document.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation()},true)
openRole('coach')
