import {listedHittingClub} from '../../lib/hitting-clubs'
import {hittingClubOptions} from './hitting-club-picker'
import {readSavedCourts} from './explore-saved-courts'
import {practiceCourtFromLocation,practiceCourtLocation,practiceCourtLabelLimit} from './practice-court'
import {html} from './html'

export function practiceLocationPickerHtml(location:string,owner?:string){
 const choice=practiceCourtFromLocation(location)
 return `<div data-practice-location>
  <label>Club<select data-practice-club aria-label="Club"><option value="">Other location</option>${hittingClubOptions(readSavedCourts(owner),choice?.club.id||'')}</select></label>
  <label data-practice-court-label ${choice?'':'hidden'}>Court (optional)<input data-practice-court maxlength="${practiceCourtLabelLimit}" value="${html(choice?.label||'')}" placeholder="Court 3"></label>
  <p data-practice-club-address class="rating-context" ${choice?'':'hidden'}>${html(choice?.club.destination||'')}${choice?.club.accessNote?' · '+html(choice.club.accessNote):''}</p>
  <label data-practice-manual-location ${choice?'hidden':''}>Location<input name="facility" maxlength="300" value="${html(location)}" placeholder="Club, school or court address"></label>
 </div>`
}

/** Keep the canonical location in the existing form field and draft/save flow. */
export function bindPracticeLocationPicker(form:HTMLFormElement|null){
 if(!form)return
 const select=form.querySelector<HTMLSelectElement>('[data-practice-club]')
 const location=form.querySelector<HTMLInputElement>('input[name="facility"]')
 const court=form.querySelector<HTMLInputElement>('[data-practice-court]')
 const courtLabel=form.querySelector<HTMLElement>('[data-practice-court-label]')
 const manual=form.querySelector<HTMLElement>('[data-practice-manual-location]')
 const address=form.querySelector<HTMLElement>('[data-practice-club-address]')
 if(!select||!location||!court||!courtLabel||!manual||!address)return
 let previous=select.value,manualDraft=location.value
 const saveLocation=()=>location.dispatchEvent(new Event('input',{bubbles:true}))
 select.addEventListener('change',()=>{
  if(!previous)manualDraft=location.value
  const club=listedHittingClub(select.value)
  if(previous!==select.value)court.value=''
  courtLabel.hidden=!club;manual.hidden=Boolean(club);address.hidden=!club
  address.textContent=club?club.destination+(club.accessNote?' · '+club.accessNote:''):''
  location.value=club?practiceCourtLocation(club,court.value):manualDraft
  previous=select.value
  saveLocation()
 })
 court.addEventListener('input',()=>{
  const club=listedHittingClub(select.value)
  if(club){location.value=practiceCourtLocation(club,court.value);saveLocation()}
 })
}
