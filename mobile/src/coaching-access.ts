import {Browser} from './native-browser'
import {ACCOUNT_HELP_LINKS} from '../../lib/account-privacy'
import {nativeActionIcon} from './native-action-icons'
import './coaching-access.css'

// Deliberately independent of the other person's record, role or reason for losing contact.
export function coachingAccessCard(invite:boolean){
 return `<section class="coaching-access" aria-label="Coaching options">
   <div class="ca-label">${nativeActionIcon('profile')} Account check</div>
   <h3>Review your coaching access</h3>
   <p role="status">Private coaching is for adults. Both people need to complete the age check. ${invite?'Reopen the original invitation after checking your account.':'A conversation that has ended stays closed.'}</p>
   <button type="button" data-age-access>Check my account</button>
   <p class="ca-tip">Use your TenAceIQ email. If your age range is incorrect, contact support.</p>
   <div class="ca-family"><strong>Coaching for ages 13–17</strong>
    <p>Use Family links for supervised lessons. A guardian can review drills and coach feedback. Private messaging stays off.</p>
   </div>
   <button type="button" class="secondary" data-access-support>Get help</button>
   <p role="alert" data-access-error></p>
  </section>`
}

export function bindCoachingAccess(host:HTMLElement,current:()=>boolean){
 for(const [selector,url] of [
  ['[data-age-access]','https://www.tenaceiq.com/age-check'],
  ['[data-access-support]',ACCOUNT_HELP_LINKS.support],
 ]){
  const button=host.querySelector<HTMLButtonElement>(selector)
  if(!button)continue
  const error=host.querySelector<HTMLElement>('[data-access-error]')!
  button.onclick=async()=>{
   if(!current()||!button.isConnected||button.disabled)return
   button.disabled=true
   error.textContent=''
   try{await Browser.open({url})}
   catch{if(current()&&button.isConnected)error.textContent='Couldn’t open the page. Check your connection or email support@tenaceiq.com.'}
   finally{button.disabled=false}
  }
 }
}
