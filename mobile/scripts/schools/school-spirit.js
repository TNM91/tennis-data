import {esc,banner,readSchoolLogo,schoolTime} from './ui.js'
import {coachOnly,panel,select,action} from './program-shell.js'
import {scheduleTypes,scheduleChange,departureChange,venues} from './schedule-change.mjs'
import {travelClock} from './personal-week.mjs'
import {editPhoto,showPhoto} from './school-photo.js'

const colors=['Royal','Pine','Crimson','Violet','Gold']
export function teamIdentity(d){
 document.body.classList.remove(...colors)
 if(colors.includes(d.profile.palette))document.body.classList.add(d.profile.palette)
 const banner=document.querySelector('#schoolBanner')
 banner.classList.add('schoolHero')
 showPhoto(banner,d.profile)
 if(coachOnly(d)){
  const edit=document.createElement('button')
  edit.type='button'
  edit.className='editCrest'
  edit.setAttribute('aria-label','Edit school identity')
  edit.innerHTML='<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4 16L16 4l4 4L8 20H4zM13 7l4 4" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
  edit.onclick=()=>document.querySelector('[data-board=identity]').click()
  banner.append(edit)
 }
}
export function decorateAwards(d,root){
 if(!d.profile.custom)return
 for(const cert of root.querySelectorAll('.diploma')){
  const badge=document.createElement('div')
  badge.className='school awardMark '+d.profile.palette
  const logo=document.querySelector('#schoolBanner canvas')
  if(logo){
   const copy=logo.cloneNode()
   copy.getContext('2d').drawImage(logo,0,0)
   badge.append(copy)
  }
  badge.append(d.profile.mascot||d.school)
  cert.prepend(badge)
 }
}
export function identity(d,apply,step){
 if(!coachOnly(d))return
 const host=step??panel('Team identity')
 host.innerHTML='<h2>School colors &amp; crest</h2><div class="crestPreview"></div>'+
  '<label>Team name or mascot<input name="mascot" maxlength="32" autocomplete="off" placeholder="Falcons" value="'+esc(d.profile.mascot)+'"></label>'+
  '<div class="schoolColors">'+colors.map(c=>action('color',c,'class="school '+c+'" data-color="'+c+'"')).join('')+'</div>'+
  select('crest','Crest frame',{classic:'Varsity',round:'Round badge'},d.profile.crest??'classic')+
  '<label>School logo · PNG or JPEG up to 2 MB<input type="file" accept="image/png,image/jpeg"></label>'+
  '<p>Choose an authorized emblem without faces or student details. The image stays on this device until the demo reloads.</p>'+
  '<div hidden><label class="check"><input type="checkbox">I have permission to use this logo.</label></div>'+
  '<output aria-live="polite"></output>'+action('clear','Use initials')+action('cover','Add home court photo')+action('apply','Apply to team & awards')
 const find=s=>host.querySelector(s)
 const photo=find('[type=file]'),consent=find('[type=checkbox]'),save=find('[data-program=apply]')
 const profile={...d.profile,custom:true},crest=find('.crestPreview')
 if(step)save.textContent='Next · Team size'
 let loading=false
 function draw(){
  profile.mascot=find('[name=mascot]').value.trim()
  profile.crest=find('[name=crest]').value
  for(const b of host.querySelectorAll('[data-color]'))b.setAttribute('aria-pressed',String(profile.palette===b.dataset.color))
  banner(crest,d,profile,true)
  showPhoto(crest,profile)
  find('[data-program=cover]').textContent=profile.cover?'Change home court photo':'Add home court photo'
  consent.parentElement.parentElement.hidden=!photo.files.length
  find('[data-program=clear]').hidden=!profile.logo&&!photo.files.length
  save.disabled=loading||!!photo.files.length&&!consent.checked
 }
 find('[name=mascot]').oninput=draw
 find('[name=crest]').onchange=draw
 consent.onchange=draw
 photo.onchange=async()=>{
  const file=photo.files[0]
  consent.checked=false
  loading=!!file
  profile.logo=d.profile.logo
  draw()
  if(!file)return
  const status=find('output')
  status.textContent='Preparing preview…'
  try{
   const logo=await readSchoolLogo(file)
   if(photo.files[0]!==file)return
   profile.logo=logo
   status.textContent='Logo ready for review.'
  }catch{
   if(photo.files[0]!==file)return
   photo.value=''
   status.textContent='Choose a valid PNG or JPEG up to 2 MB.'
  }
  loading=false
  draw()
 }
 host.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.program==='cover')return editPhoto(profile,draw)
  if(b.dataset.color)profile.palette=b.dataset.color
  if(b.dataset.program==='clear'){
   photo.value=''
   loading=false
   profile.logo=''
   find('output').textContent=''
  }
  if(b===save&&!save.disabled){
   if(!step)host.closest('dialog').close()
   return apply(profile)
  }
  draw()
 }
 draw()
}

const types={...scheduleTypes,bus:'Bus update',team:'Team announcement'}
export function familyPreview(d,share,selected,update){
 if(!coachOnly(d))return
 const host=panel('Family updates')
 const events=d.events.filter(e=>!e.closed&&!e.started&&!e.cancelled)
 if(!events.length){host.textContent='No upcoming team events.';return}
 const find=q=>host.querySelector(q)
 host.innerHTML='<h2>Update the team</h2><p>Review the change with the sample athlete and guardian. No messages leave this demo.</p>'+
  select('type','Update',types,'weather')+select('fixture','Event',events.map(e=>e.title),0)+
  '<div class="tripTimes"><label class="busTime">Leave school · CT<input type="time" value="14:30"></label>'+
  '<label>Back at school · CT<input type="time" name="returnAt"></label></div>'+
  '<label class="newTime">New date and time · Central<input name="when" type="datetime-local"></label>'+
  '<div class="newVenue">'+select('venue','New venue',venues,0)+'</div>'+
  '<label>Team note<textarea maxlength="200" placeholder="Use fictional details only"></textarea></label>'+
  '<section class="practiceFocus"><small>Family preview · Confirmation requested</small><h3></h3><p></p></section>'+
  '<output role="status"></output>'+action('share','Add to demo Updates')
 const type=find('[name=type]'),fixture=find('[name=fixture]'),time=find('input'),note=find('textarea')
 const when=find('[name=when]'),place=find('[name=venue]'),back=find('[name=returnAt]')
 if(selected&&events.includes(selected))fixture.value=String(events.indexOf(selected))
 if(update&&Object.hasOwn(types,update))type.value=update
 function reset(){
  const event=events[+fixture.value]
  when.value=event.starts
  back.value=event.returnAt?.slice(11)??''
  time.value=event.departure?.slice(11)??new Date(Math.max(Date.parse(event.starts+'Z')-90*60000,Date.parse(event.starts.slice(0,10)+'T00:00Z'))).toISOString().slice(11,16)
  place.value=String(event.venue===venues.at(-1)?0:venues.length-1)
 }
 reset()
 fixture.onchange=()=>{reset();preview()}
 function preview(){
  const event=events[+fixture.value]
  const bus=type.value==='bus'
  find('.tripTimes').hidden=!bus
  find('.newTime').hidden=type.value!=='reschedule'
  find('.newVenue').hidden=type.value!=='move'
  const scheduled=Object.hasOwn(scheduleTypes,type.value)
  const {change,error}=scheduled?scheduleChange(d,event,type.value,when.value,venues[+place.value]):bus?departureChange(d,event,time.value,back.value):{}
  const title=types[type.value]+' · '+event.title
  const text=type.value==='weather'?'Cancelled due to weather. Please skip the trip.':
   change?.departure?((change.previous===change.departure?'Departure':'New departure')+' · '+schoolTime(change.departure)+'. '+
    (change.returnAt?'Back at school around '+travelClock(change.returnAt)+' CT.':'Return time pending.')):change?'Now '+schoolTime(change.starts)+' · '+change.venue+'.':''
  const body=[(scheduled?'Previously ':'Scheduled for ')+schoolTime(event.starts)+' · '+event.venue+'.',text,note.value.trim()].filter(Boolean).join(' ')
  find('.practiceFocus h3').textContent=title
  find('.practiceFocus p').textContent=body
  find('output').textContent=error||(bus?'The return time is optional. Changing either time resets guardian reviews and pickup plans. Player replies and lineups stay in place.':scheduled?'Updates all demo calendars. Previous replies and reminders reset.'+(event.kind==='Dual'?' Lineup picks clear for fresh availability.':'')+(event.departure?' Set new trip times after this change.':''):'')
  find('button').textContent=scheduled?(type.value==='weather'?'Cancel event & notify':'Update calendar & notify'):'Add to demo Updates'
  find('button').disabled=!!error||bus&&!time.value||type.value==='team'&&!note.value.trim()
  return {title,body,change}
 }
 type.onchange=()=>{
  if(type.value==='bus'){
   const away=events.findIndex(e=>e.travel==='School bus')
   if(away>=0){fixture.value=String(away);reset()}
  }
  preview()
 }
 host.oninput=preview
 find('button').onclick=()=>{
  const {title,body,change}=preview()
  if(find('button').disabled)return
  host.closest('dialog').close()
  share(title,body,change)
 }
 preview()
}
