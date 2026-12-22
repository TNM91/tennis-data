import {esc,banner,readSchoolLogo,schoolTime} from './ui.js'
import {coachOnly,panel,select,action} from './program-shell.js'

const colors=['Royal','Pine','Crimson','Violet','Gold']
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
  '<label>School logo · PNG or JPEG up to 2 MB<input type="file" accept="image/png,image/jpeg"></label>'+
  '<p>Choose an authorized emblem without faces or student details. The image stays on this device until the demo reloads.</p>'+
  '<div hidden><label class="check"><input type="checkbox">I have permission to use this logo.</label></div>'+
  '<output aria-live="polite"></output>'+action('clear','Use initials')+action('apply','Apply to team & awards')
 const find=s=>host.querySelector(s)
 const photo=find('[type=file]'),consent=find('[type=checkbox]'),save=find('[data-program=apply]')
 const profile={...d.profile,custom:true},crest=find('.crestPreview')
 if(step)save.textContent='Next · Team size'
 let loading=false
 function draw(){
  profile.mascot=find('[name=mascot]').value.trim()
  for(const b of host.querySelectorAll('[data-color]'))b.setAttribute('aria-pressed',String(profile.palette===b.dataset.color))
  banner(crest,d,profile,true)
  consent.parentElement.parentElement.hidden=!photo.files.length
  find('[data-program=clear]').hidden=!profile.logo&&!photo.files.length
  save.disabled=loading||!!photo.files.length&&!consent.checked
 }
 find('[name=mascot]').oninput=draw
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

const types={weather:'Weather cancellation',bus:'Bus update',team:'Team announcement'}
export function familyPreview(d,share){
 if(!coachOnly(d))return
 const host=panel('Family updates')
 const events=d.events.filter(e=>!e.closed&&!e.started&&!e.cancelled)
 if(!events.length){host.textContent='No upcoming team events.';return}
 const find=q=>host.querySelector(q)
 host.innerHTML='<h2>Update the team</h2><p>Preview with the sample athlete and guardian. No messages leave the demo and the calendar stays unchanged.</p>'+
  select('type','Update',types,'weather')+select('fixture','Event',events.map(e=>e.title),0)+
  '<label class="busTime">New departure · Central<input type="time" value="14:30"></label>'+
  '<label>Team note<textarea maxlength="200" placeholder="Use fictional details only"></textarea></label>'+
  '<section class="practiceFocus"><small>Family preview · Confirmation requested</small><h3></h3><p></p></section>'+
  action('share','Add to demo Updates')
 const type=find('[name=type]'),fixture=find('[name=fixture]'),time=find('input'),note=find('textarea')
 function preview(){
  const event=events[+fixture.value]
  const bus=type.value==='bus'
  find('.busTime').hidden=!bus
  const title=types[type.value]+' · '+event.title
  const text=type.value==='weather'?'Cancelled due to weather. Please skip the trip.':
   bus&&time.value?'New departure · '+schoolTime(event.starts.slice(0,11)+time.value)+'.':''
  const body=['Scheduled for '+schoolTime(event.starts)+'.',text,note.value.trim()].filter(Boolean).join(' ')
  find('.practiceFocus h3').textContent=title
  find('.practiceFocus p').textContent=body
  find('button').disabled=bus&&!time.value||type.value==='team'&&!note.value.trim()
  return {title,body}
 }
 type.onchange=()=>{
  if(type.value==='bus'){
   const away=events.findIndex(e=>e.travel&&e.travel!=='No group travel')
   if(away>=0)fixture.value=String(away)
  }
  preview()
 }
 host.oninput=preview
 find('button').onclick=()=>{
  const {title,body}=preview()
  if(find('button').disabled)return
  host.closest('dialog').close()
  share(title,body)
 }
 preview()
}
