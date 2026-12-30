import {APP_STORY,PRODUCT_MOTTO} from '../../lib/product-story'
import {firstPartyBuild} from './build-scope'
import websiteUi from '../generated/website-ui.json'
import {accountLinksHtml} from './account-actions'
import {html} from './match-details'

const storageNotice='<p role="alert">Secure sign-in storage is unavailable. Close the app and try again. You can still explore public tennis.</p>'
const biometricEntry='<div class="biometric-login"></div>'
declare global {const TIQ_SCHOOLS_BETA:boolean}

export function welcomeHtml(storageUnavailable:boolean){
 return `<div class="native-welcome">
  <div class="native-entry-hero tab-hero tab-hero-court">
   <small class="stat-eyebrow">Your tennis, together</small>
   <h1 tabindex="-1">${html(PRODUCT_MOTTO)}</h1>
   <p>${html(APP_STORY.promise)}</p>
  </div>
  <div class="native-entry-list">
   ${typeof TIQ_SCHOOLS_BETA!=='undefined'&&TIQ_SCHOOLS_BETA?`<button type="button" class="secondary app-tool native-entry-featured" id="welcome-schools" aria-haspopup="dialog">
    <span class="app-tool-icon" aria-hidden="true">${websiteUi.icons.coach}</span>
    <span class="app-tool-copy"><strong>Try Schools demo</strong><span>Fictional team · No sign-in needed</span></span>
    <span aria-hidden="true">›</span>
   </button>`:''}
   <button type="button" class="secondary app-tool native-entry-featured" id="browse-public" aria-labelledby="welcome-explore-title" aria-describedby="welcome-explore-detail">
    <span class="app-tool-icon" aria-hidden="true">${websiteUi.icons.explore}</span>
    <span class="app-tool-copy"><strong id="welcome-explore-title">Explore without signing in</strong><span id="welcome-explore-detail">${firstPartyBuild?'Find courts, clubs and local leagues':'Players, teams, leagues and TIQ rankings'}</span></span>
    <span aria-hidden="true">›</span>
   </button>
   ${storageUnavailable?storageNotice:`<button type="button" class="secondary app-tool" id="welcome-signin" aria-labelledby="welcome-account-title" aria-describedby="welcome-account-detail">
    <span class="app-tool-icon" aria-hidden="true">${websiteUi.icons.account}</span>
    <span class="app-tool-copy"><strong id="welcome-account-title">Sign in or join free</strong><span id="welcome-account-detail">${html(APP_STORY.player)}</span></span>
    <span aria-hidden="true">›</span>
   </button>${biometricEntry}
   ${firstPartyBuild?`<details class="welcome-invite"><summary>Have an invite link?</summary>
    <form autocomplete="off" novalidate>
     <label>Paste your TenAceIQ link<input type="url" autocapitalize="none" autocomplete="off" spellcheck="false" aria-describedby="invite-help"></label>
     <p id="invite-help">Sign in or create a free account to open your invitation.</p>
     <p role="alert"></p><button type="submit" class="secondary">Continue with invite</button>
    </form></details>`:''}`}
  </div>
  ${accountLinksHtml}
 </div>`
}

export function signInHtml(storageUnavailable:boolean,message:string,email:string){
 return `<div class="native-welcome">
  <button type="button" class="secondary native-entry-back" id="welcome-back"><span aria-hidden="true">‹</span> Welcome</button>
  <div class="welcome-account">
   <h1 tabindex="-1">Sign in to TenAceIQ</h1>
   ${storageUnavailable?storageNotice:`<p>New here? Use an email code to create a free player account. Already play with us? Sign in with a code or password.</p>
    ${biometricEntry}
    <button type="button" class="secondary" id="email-sign-in">Create account or use an email code</button>
    <p class="welcome-password-label">Or sign in with your password</p>
    <form>
     <label>Email<input type="email" name="email" autocomplete="username" required value="${html(email)}"></label>
     <label>Password<input type="password" name="password" autocomplete="current-password" required></label>
     <p role="alert" tabindex="-1">${html(message)}</p>
     <button type="submit">Sign in</button>
    </form>
    <button type="button" class="secondary" id="forgot-password">Forgot password?</button>`}
  </div>
  ${accountLinksHtml}
 </div>`
}
