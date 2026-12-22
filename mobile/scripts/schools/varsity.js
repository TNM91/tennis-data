import {render} from './ui.js'
import views from './varsity-demo.json'
const roles=document.getElementById('roles')
function openRole(role){
 render(views[role])
 document.querySelector('#intro nav')?.remove()
 document.querySelector('#reporting')?.remove()
 for(const b of roles.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.value===role))
 for(const b of document.querySelectorAll('button[type=submit]')){
  b.disabled=true
  b.textContent+=' · Demo only'
 }
 for(const el of document.querySelectorAll('textarea,input[type=text],input[type=file]'))el.disabled=true
 document.getElementById('status').textContent=''
 window.scrollTo(0,0)
}
roles.addEventListener('click',e=>{if(e.target.matches('button'))openRole(e.target.value)})
document.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation()},true)
openRole('coach')
