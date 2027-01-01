import {openKickoff} from './season-kickoff.mjs'
import {invitePreview} from './team-roster.mjs'

const plural=(n,label)=>n+' '+label+(n===1?'':label.endsWith('match')?'es':'s')
const day=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',weekday:'short',timeZone:'UTC'})
const matchLabel=({row:{match}})=>[day.format(new Date(match.date+'T12:00Z')),match.opponent,
  match.side==='home'?'Home':match.side==='away'?'Away':''].filter(Boolean).join(' · ')
function coverageSummary(dates,target){
  const short=target?dates.filter(d=>d.available.length<target):[]
  const label=!dates.length?'No dates yet':!target?'Choose players per match':
    short.length?'Short on '+plural(short.length,'date'):'Every date covered'
  return {label,covered:!!dates.length&&!!target&&!short.length,items:short.length?[...short,...dates.filter(d=>d.available.length>=target)]:dates}
}

// Saving the import and refreshing the checklist are separate operations. A failed
// read must never offer to publish a successfully saved batch a second time.
export async function openReadiness(ui,reviewIds=[],receipt){
  const {team,$,show,esc,opt,exit,run,report}=ui
  const api=team.setup
  ui.release?.()
  let state,target,fromAlerts,kickoff=false
  const success=receipt?'Import saved':'Captain tools'
  let notice=receipt?.notified?plural(receipt.notified,'in-app update')+' sent':''
  const load=async()=>{
    show(`<section class="season"><div class="season-board"><small>${success}</small>
      <h2>Season readiness</h2><p role="status">Checking players and dates…</p></div></section>`)
    try{
      const data=await api.readiness()
      state=data.state;target=data.target;fromAlerts=data.fromAlerts
    }catch{
      show(`<section class="season"><div class="season-board"><small>${success}</small><h2>Season readiness</h2>
        <p>${receipt?'Your changes are saved. ':''}Couldn’t load the latest team details.</p>
        <div class="buttons"><button id="retry-ready" class="primary">Retry checklist</button>
        <button id="done">Back to team</button></div></div></section>`)
      $('#retry-ready').onclick=()=>run(load)
      $('#done').onclick=()=>exit()
      return
    }
    render()
  }
  const perform=(action,error)=>run(async()=>{
    try{await action();$('#message').textContent=''}catch{report(error)}
  })
  const pickDate=(items,selected)=>items.map(d=>opt(d.row.id,matchLabel(d),selected)).join('')
  const names=people=>people.map(m=>esc(m.name)).join(', ')
  const openDate=id=>exit(id)
  function render(expanded='',pick=''){
    const {dates,groups,contactCount,memberCount}=state
    const missing=[...groups.unsent,...groups.invited]
    const venues=dates.filter(d=>d.needsVenue)
    const awaiting=dates.filter(d=>d.awaiting.length)
    const own=dates.filter(d=>d.ownReplyNeeded)
    const coverage=coverageSummary(dates,target)
    const review=dates.filter(d=>reviewIds.includes(d.row.id))
    const section=(id,icon,title,summary,complete,content)=>`<details class="ready-step" id="ready-${id}" data-clear="${complete}" ${expanded===id?'open':''}>
      <summary><span class="ready-symbol" aria-hidden="true">${api.icons[icon]}</span>
        <span><strong>${title}</strong><span>${esc(summary)}</span></span></summary>
      <div class="ready-content">${content}</div></details>`
    if(kickoff&&!pick)pick=groups.unsent[0]?.id||''
    const players=missing.length?`
      <p>${groups.unsent.length} not invited · ${groups.invited.length} invited</p>
      <label>Roster player<select id="invite-player">${opt('','Choose a player',pick)+missing.map(p=>opt(p.id,p.player+(p.invited?' · Invited':''),pick)).join('')}</select></label>
      <div id="connection"></div>
      ${api.canInvite?`${invitePreview(api,esc)}<div class="buttons"><button id="share-invite" disabled>Share link</button><button id="mail-invite" hidden>Draft email</button></div>
      <button id="track-invite" hidden>Mark invited</button><p id="invite-help">Mark invited only after sending a link.</p>`:''}`:
      `<p>${contactCount?'All imported players are connected to team members.':'Choose a roster file to match players with teammates.'}</p>`
    if(kickoff){
      openKickoff(ui,{dates,players,notice,matchLabel,plural,needsInvites:missing.length>0,
        bind:()=>{if(missing.length)wirePlayers(missing,groups)},
        back:()=>{kickoff=false;return run(load)}})
      notice=''
      return
    }
    const roster=section('players','teams','Player connections',
      !contactCount?'No imported players':missing.length?plural(missing.length,'player')+' to connect':'All players connected',
      contactCount>0&&!missing.length,players)
    const courts=section('courts','explore','Courts & venues',
      venues.length?plural(venues.length,'date')+' to check':dates.length?'All dates have a venue':'No dates yet',
      dates.length>0&&!venues.length,venues.length?`<label>Match<select id="venue-date">${pickDate(venues)}</select></label><div id="venue-edit"></div>`:
      `<p>${dates.length?'Venue details are on file. Verify court numbers with the club.':'Add a schedule to check locations.'}</p>`)
    const replies=section('answers','inbox','Availability',
      awaiting.length?'Waiting on replies for '+plural(awaiting.length,'date'):own.length?'Your reply needed':!dates.length?'No dates yet':memberCount>1?'All replies received':'Invite teammates to reply',
      dates.length>0&&memberCount>1&&!awaiting.length&&!own.length,`
        ${awaiting.length?`<label>Match<select id="availability-date">${pickDate(awaiting)}</select></label>
        <p id="awaiting-names"></p>${api.free?'':'<button id="availability">Review recipients</button>'}`:
        `<p>${!dates.length?'Add matches to collect replies.':memberCount>1?'No teammates to remind.':'Connect your team to start collecting replies.'}</p>`}
        ${own.length?`<button id="own-reply">Reply for ${esc(matchLabel(own[0]))}</button>`:''}`)
    const lineup=section('lineup','matchup','Lineup coverage',coverage.label,coverage.covered,dates.length?`
       <label>Players per match<select id="ready-size">${opt('0','Choose',String(target))+Array.from({length:api.maxPlayers},(_,i)=>opt(String(i+1),String(i+1),String(target))).join('')}</select></label>
       <p class="hint">Only players who reply “In” count. <span id="target-note">${fromAlerts?'Using your alert target. ':''}</span>Changes here are a preview.</p>
       <label>Match<select id="lineup-date">${pickDate(coverage.items)}</select></label>
       <div id="coverage"></div>`:'<p>Add a match to preview your lineup needs.</p>')
    show(`<section class="season readiness">
      <div class="season-board">
        <small>${success}</small><h2>Season readiness</h2>
        <p>${plural(memberCount,'team member')} · ${plural(dates.length,'upcoming date')}</p>
        ${ui.rosterView?`<button id="saved-roster">Team roster · ${plural(contactCount,'contact')} ›</button>`:''}
        ${notice?`<p role="status" class="ready-result">${esc(notice)}</p>`:''}
        ${!api.free&&(missing.length||dates.length)?'<button class="primary" id="start-kickoff">Start season kickoff <span aria-hidden="true">›</span></button>':''}
      </div>
      ${review.length?`<article class="season-card"><h3>Check saved dates</h3>
        <p>Still scheduled. Review replies before cancelling.</p>
        ${review.map((d,i)=>`<button data-review-date="${i}">${esc(matchLabel(d))} ›</button>`).join('')}
      </article>`:''}
      <div class="checklist">${roster}${courts}${replies}${lineup}</div>
      <div class="buttons"><button id="refresh-ready">Refresh</button>
        ${dates.length?'<button id="export-season">Export calendar (.ics)</button>':''}
        <button id="done">Back to team</button></div>
    </section>`)
    notice=''
    if($('#saved-roster'))$('#saved-roster').onclick=ui.rosterView
    $('#done').onclick=()=>exit()
    if($('#start-kickoff'))$('#start-kickoff').onclick=()=>{kickoff=true;render()}
    $('#refresh-ready').onclick=()=>run(load)
    if(dates.length)$('#export-season').onclick=()=>perform(()=>api.calendar(),'Couldn’t export the calendar. Check the schedule and try again.')
    for(const button of $('.season').querySelectorAll('[data-review-date]')){
      button.onclick=()=>openDate(review[Number(button.dataset.reviewDate)].row.id)
    }
    if(missing.length)wirePlayers(missing,groups)
    if(venues.length)wireVenues(venues)
    if(own.length)$('#own-reply').onclick=()=>openDate(own[0].row.id)
    if(awaiting.length)wireReminders(awaiting)
    if(dates.length)wireLineup(coverage.items)
    if(expanded)$('#ready-'+expanded+' summary').scrollIntoView({block:'nearest'})
  }
  function wirePlayers(missing,groups){
    const player=$('#invite-player')
    const selected=()=>missing.find(c=>c.id===player.value)
    player.onchange=()=>{
      const person=selected()
      if(api.canInvite){
        $('#mail-invite').hidden=!person?.hasEmail
        $('#share-invite').disabled=!person
        $('#track-invite').hidden=!person
        $('#track-invite').textContent=person?.invited?'Undo invited':'Mark invited'
        $('#invite-help').textContent=person?.invited?'Invitation marked as sent.':'Mark invited only after sending a link.'
      }
      const panel=$('#connection')
      panel.innerHTML=''
      if(!person)return
      const matches=groups.suggestions(person)
      const rest=groups.available.filter(m=>!matches.includes(m))
      const label=m=>groups.available.some(other=>other!==m&&other.name===m.name)?m.name+' · '+m.id.slice(-4):m.name
      panel.innerHTML=groups.available.length?`<label>Already on the team?<select id="match-member">
        ${opt('','Choose a teammate','')+[...matches,...rest].map(m=>opt(m.id,(matches.includes(m)?'Suggested · ':'')+label(m),'')).join('')}
        </select></label><button id="connect-player" disabled>Confirm connection</button>`:'<p>No unlinked members yet.</p>'
      const member=$('#match-member')
      if(!member)return
      member.onchange=()=>{$('#connect-player').disabled=!member.value}
      $('#connect-player').onclick=()=>perform(async()=>{
        state=await api.connect(person.id,member.value)
        notice=person.player+' connected.'
        render('players')
      },'Couldn’t connect this player. Refresh to check the roster.')
    }
    player.onchange()
    if(!api.canInvite)return
    $('#track-invite').onclick=()=>perform(async()=>{
      const person=selected()
      if(!person)return
      state=await api.markInvited(person.id,!person.invited)
      if(kickoff)notice=person.player+(person.invited?' moved back to your invite list.':' marked invited.')
      render('players',kickoff&&!person.invited?'':person.id)
    },'Couldn’t update this player. Refresh the roster.')
    for(const mode of ['share','email'])$(mode==='share'?'#share-invite':'#mail-invite').onclick=()=>
      perform(()=>api.invite(player.value,mode),'Couldn’t prepare an invitation. Check the roster and team access.')
  }
  function wireVenues(venues){
    const picker=$('#venue-date')
    picker.onchange=()=>{
      const {row}=venues.find(d=>d.row.id===picker.value)
      const {facility,time}=row.match
      $('#venue-edit').innerHTML=`<p>On file · ${esc(facility||'Location missing')}</p>
        ${time?`<label>Venue and court<input id="ready-venue" maxlength="160" placeholder="Club name, court number" aria-describedby="venue-tip" value="${esc(facility)}"></label>
        <p class="hint" id="venue-tip">Enter the club or park name. Add a court number if you know it.</p>
        <label class="check"><input type="checkbox" id="venue-notify">Notify teammates who replied</label>
        <button class="primary" id="save-venue" disabled>Update location</button>`:
        '<p>Import a revised schedule with a time and venue for this match.</p>'}`
      if(!time)return
      const input=$('#ready-venue'),save=$('#save-venue')
      input.oninput=()=>{save.disabled=!api.canUpdateVenue(row,input.value)}
      save.onclick=()=>perform(async()=>{
        if(save.disabled)return
        const saved=await api.updateVenue(row,input.value,$('#venue-notify').checked)
        notice='Location saved. Replies kept.'+(saved.notified?' '+plural(saved.notified,'update')+' sent.':'')
        const updated=saved.rows.find(r=>r.id===row.id)
        const item=venues.find(d=>d.row.id===updated.id)
        item.row=updated;item.needsVenue=false
        render('courts')
      },'Couldn’t verify this update. Refresh before trying again.')
    }
    picker.onchange()
  }
  function wireReminders(items){
    const picker=$('#availability-date')
    picker.onchange=()=>{
      const {awaiting}=items.find(d=>d.row.id===picker.value)
      $('#awaiting-names').textContent='Awaiting · '+awaiting.map(m=>m.name).join(', ')
    }
    picker.onchange()
    if(api.free)return
    $('#availability').onclick=()=>perform(()=>api.remind(picker.value,sent=>{
      if(sent)report('Reminder sent for this match.')
      $('#availability')?.focus({preventScroll:true})
    }),'Check the latest match in Team season.')
  }
  function wireLineup(items){
    const picker=$('#lineup-date')
    let dates=state.dates,preview,singles=0,rotate=false,stale=false
    function update(){
      const coverage=coverageSummary(dates,target)
      $('#ready-lineup').dataset.clear=String(coverage.covered)
      $('#ready-lineup summary strong+span').textContent=coverage.label
      items=coverage.items
      picker.innerHTML=pickDate(items,picker.value)
      paint()
    }
    $('#ready-size').onchange=e=>{
      target=Number(e.target.value);fromAlerts=false
      $('#target-note').textContent=''
      update()
    }
    function paint(){
      if(stale){
        $('#ready-lineup').dataset.clear='false'
        $('#ready-lineup summary strong+span').textContent='Check replies again'
        $('#coverage').innerHTML='<p role="status">Refresh the checklist to check the latest replies.</p><button id="retry-lineup">Refresh checklist</button>'
        $('#retry-lineup').onclick=()=>run(load)
        return
      }
      const {row,available,maybe}=items.find(d=>d.row.id===picker.value)
      const need=Math.max(0,target-available.length)
      const showing=preview&&target
      const plan=showing?preview(row.id,target,singles,rotate):null
      const content=plan?.html??`<p><b>${available.length} in${!target?'':need?' · Need '+need+' more':' · Covered'}</b></p>
        ${available.length?`<p>${names(available)}</p>`:''}
        ${maybe.length?`<p>Maybe · ${names(maybe)}</p>`:''}`
      $('#coverage').innerHTML=`${content}
        ${target&&!api.free?`<button id="suggest-lineup" class="${showing?'':'primary'}">${showing?'Refresh lineup':'Suggest lineup'}</button>`:''}
        <button id="open-lineup-date">Open match${api.free?'':' &amp; reminders'}</button>`
      $('#open-lineup-date').onclick=()=>openDate(row.id)
      const carry=$('#coverage [data-hub=carry-lineup]')
      if(carry&&plan?.draft)carry.onclick=()=>run(async()=>{
        const moved=await api.activatePlan(plan.draft).catch(()=>null)
        if(!picker.isConnected)return
        if(moved){exit(undefined,plan.draft);return}
        stale=true;preview=undefined;paint()
        report(moved===false?'Match details or replies changed. Refresh your checklist.':
          'Couldn’t confirm the move. Reopen Next match to check the schedule.')
      })
      if(target&&!api.free)$('#suggest-lineup').onclick=()=>perform(async()=>{
        const fresh=await api.lineupDetails(row).catch(()=>null)
        if(!picker.isConnected)return
        if(!fresh){
          stale=true;preview=undefined;paint()
          $('#retry-lineup').scrollIntoView({block:'nearest'})
          return
        }
        dates=fresh.dates;preview=fresh.preview
        update()
        requestAnimationFrame(()=>{
          if(!picker.isConnected)return
          $('#coverage .lineup-summary')?.focus({preventScroll:true})
          $('#coverage').scrollIntoView({block:'start'})
        })
      },'Check the latest replies and schedule. Refresh the checklist to try again.')
    }
    $('#coverage').onchange=e=>{
      const doubles=e.target.matches('[data-doubles]')
      singles=doubles?target-2*Number(e.target.value):Number(e.target.value)
      paint()
      $('#coverage '+(doubles?'[data-doubles]':'[data-singles]'))?.focus({preventScroll:true})
    }
    $('#coverage').onclick=e=>{
      const choice=e.target.closest('[data-strategy]')
      if(!choice)return
      rotate=choice.dataset.strategy==='rotate'
      paint()
      $('#coverage [data-strategy][aria-pressed=true]')?.focus({preventScroll:true})
    }
    picker.onchange=paint
    paint()
  }
  await load()
}
