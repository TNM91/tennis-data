import {check,venueText,correctPlace} from './interpret.mjs'

const needsReview=card=>['fix','possible','duplicate','link','change'].includes(card.state)
const status={new:'New',possible:'Check name',duplicate:'Duplicate',fix:'Check row',saved:'On file',link:'Check date',
  change:'Changed',approved:'Approved',same:'On file',held:'Protected',skipped:'Skipped',past:'Past'}
const side=m=>m.side==='home'?'Home':m.side==='away'?'Away':''
const dateText=new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const dateLabel=date=>/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))?dateText.format(new Date(date+'T12:00Z')):'Check date'
function when(m){
  const [hour,min]=m.time?.split(':')||[]
  const clock=min?(+hour%12||12)+':'+min+(+hour<12?' AM':' PM'):'Time TBD'
  return [side(m),dateLabel(m.date),clock].filter(Boolean).join(' · ')
}
const tally=(items,state)=>items.filter(c=>c.state===state).length
const plural=(n,label)=>n+' '+label+(n===1?'':'s')
const key=value=>value.trim().replace(/\s+/g,' ').toLowerCase()
const linkMaps=place=>{
  const q=encodeURIComponent(place)
  return `<div class="map-links"><a href="https://maps.apple.com/?q=${q}" target="_blank" rel="noopener noreferrer">Apple Maps ↗</a>
    <a href="https://www.google.com/maps/search/?api=1&amp;query=${q}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a></div>`
}

export function seasonDesk(draft,ui){
  const {$,team,show,esc,editRow,run,report,reset}=ui
  const api=team.setup
  const {roster,schedule,zone}=draft
  let tab=roster.length?'players':'matches',page=0
  const go=next=>{tab=next;page=0;render()}
  const act=(label,action,cls='')=>`<button class="${cls}" data-action="${action}">${esc(label)}</button>`
  function playerCard({row,state,note,player}){
    const {phone,email}=row.data
    const details=[email,phone].filter(Boolean).join(' · ')
    return `<h3>${esc(player||'Missing name')}</h3><p>${esc(note)}</p>
      ${['saved','skipped'].includes(state)?'':`<p class="hint">${esc(details||'No contact details selected')}</p>`}
      ${state==='possible'?act('Add as a different player','new'):''}`
  }
  function gameCard({match,previous,candidates,state,note},repeats){
    const count=previous?.counts?.reduce((a,b)=>a+b,0)
    return `<h3>${esc(match.opponent||'Missing opponent')}${repeats>1?` <span class="series">× ${repeats}</span>`:''}</h3>
      ${['change','approved'].includes(state)?`<div class="old"><b>On file</b><p>${esc(when(previous.match))}<br>${esc(previous.match.facility)}</p>
        ${count?`<p>${count} RSVP${count===1?'':'s'} kept</p>`:''}</div><b>From file</b>`:''}
      <p>${esc(when(match))}<br>${esc(match.facility||'Missing location')}</p>
      ${needsReview({state})?`<p class="warn">${esc(note)}</p>`:''}
      ${state==='link'?`<div class="options">${candidates.map((s,i)=>act('Move '+dateLabel(s.match.date),'move-'+i)).join('')}${act('Add as rematch','new')}</div>`:''}
      ${state==='change'?act('Approve update','approve','primary'):''}
      ${state==='approved'?act('Undo approval','undo'):''}`
  }
  function groups(games){
    const places=new Map()
    for(const {state,row} of games){
      const label=venueText(row.data)
      if(!label||['held','skipped','past'].includes(state))continue
      const id=key(label)
      if(!places.has(id)){
        const suggestions=api.courts(row.data.venue||label).filter(c=>key(c.name+', '+c.address)!==id)
        places.set(id,{label,suggestions,rows:[]})
      }
      places.get(id).rows.push(row)
    }
    return [...places.values()]
  }
  function locationCards(places){
    if(!places.length)return '<p>Add a location under Matches to see it here.</p>'
    return `<p class="hint">Check the pin before using a suggested St. Louis area venue. Maps opens with the place only.</p>
    ${places.map(({label,suggestions,rows},i)=>`<article class="season-card" data-index="${i}">
      <small>${rows.length} match${rows.length===1?'':'es'}</small><h3>${esc(label)}</h3>
      ${linkMaps(label)}
      ${suggestions.map((s,j)=>`<div class="candidate"><b>${esc(s.name)}</b><p>${esc(s.address)}</p>
        ${linkMaps(s.address)}${act('Use for '+rows.length+(rows.length===1?' match':' matches'),'place-'+j)}</div>`).join('')}
      ${act('Edit location','edit','plain')}</article>`).join('')}`
  }
  function render(focusRow){
    check(roster,'roster');check(schedule,'schedule')
    const plan=api.plan(roster,schedule,zone)
    const {cards,games,edits,players,missing,problems,limit}=plan
    const places=groups(games)
    const pending=edits.filter(e=>e.id).length
    const added=edits.length-pending
    const count=edits.length+players.length
    const unlinked=players.filter(c=>!c.phone&&!c.email).length
    const playing=games.filter(g=>!['skipped','past','held'].includes(g.state))
    const series=new Map()
    for(const {match} of playing){
      const name=key(match.opponent)
      if(name)series.set(name,(series.get(name)||0)+1)
    }
    const tabs=[...(cards.length?[['players','Players']]:[]),...(games.length?[['matches','Matches'],['courts','Courts']]:[]),['finish','Finish']]
    const firstIssue=cards.some(needsReview)?'players':'matches'
    const display=tab==='players'?cards:games
    const rank=c=>needsReview(c)?0:['approved','new'].includes(c.state)?1:['same','saved'].includes(c.state)?2:3
    const sorted=display.slice().sort((a,b)=>rank(a)-rank(b))
    if(focusRow){
      const position=sorted.findIndex(c=>c.row.number===focusRow)
      if(position>=0)page=Math.floor(position/8)
    }
    const pages=Math.ceil(sorted.length/8)
    const body=()=>{
      if(tab==='courts')return locationCards(places)
      if(tab==='finish')return `<article class="season-card">
        <small>Season launch</small><h3>${esc(team.name)}</h3>
        <p>${plural(players.length,'private contact')} · ${added} new match${added===1?'':'es'} · ${plural(pending,'update')}</p>
        <p>${count?'Teammates can see published dates. Contacts stay private. You choose whom to invite after saving.':'No changes to save. You can still open your team’s launch tools.'}</p>
        ${pending?'<hr><label class="check"><input type="checkbox" id="notify-changes">Send a private in-app update to eligible teammates who replied to each changed match.</label>':''}
        ${problems||limit?'':count?`<hr><label class="check"><input type="checkbox" id="season-confirm">I reviewed the names, dates and locations and can share these changes with this team.</label>
        <div class="buttons"><button class="primary" id="publish-season" disabled>${edits.length?'Save &amp; publish season':'Save roster'}</button></div>`:act('Open launch tools','tools','primary')}</article>`
      const summary=tab==='players'?
        [tally(cards,'saved')+' on file',plural(unlinked,'new player')+' without email or phone',tally(cards,'skipped')+' skipped']:
        [playing.filter(g=>g.match.side==='home').length+' home',playing.filter(g=>g.match.side==='away').length+' away',
          tally(games,'same')+' unchanged',tally(games,'past')+' past',tally(games,'held')+' protected',tally(games,'skipped')+' skipped']
      if(tab==='matches')summary.push(zone.replaceAll('_',' '))
      return `<p class="hint">${esc(summary.filter(s=>!s.startsWith('0 ')).join(' · '))}</p>
        ${tab==='matches'&&missing.length?`<details class="season-card"><summary>Missing dates · ${missing.length} kept</summary>
          <p>Check for cancellations in Team season. No dates will be removed.</p>
          ${missing.map(s=>`<p>${dateLabel(s.match.date)} · ${esc(s.match.opponent)}</p>`).join('')}</details>`:''}
        ${sorted.slice(page*8,page*8+8).map(({row,state,...rest},i)=>{
          const item={row,state,...rest}
          const muted=['past','skipped','same','saved','held'].includes(state)
          return `<article class="season-card" data-row="${row.number}" data-index="${page*8+i}" data-state="${state}" data-check="${needsReview(item)}">
            <div class="row"><small>${status[state]}</small><span>Row ${row.number}</span></div>
            ${tab==='players'?playerCard(item):gameCard(item,series.get(key(item.match.opponent)))}
            ${state==='held'?'<p>Managed in Match Day</p>':`<div class="buttons">
              ${state!=='skipped'?act('Edit','edit'):''}
              ${row.resolve?act('Reset choice','undo','plain'):''}
              ${state==='skipped'?act('Include','include'):muted?'':act(state==='possible'?'Same player · skip':'Skip','skip','plain')}</div>`}</article>`
        }).join('')}
        ${pages>1?`<div class="row">${page?act('Previous','prev'):''} <span>${page+1} / ${pages}</span> ${page+1<pages?act('More','more'):''}</div>`:''}`
    }
    const next=tabs[tabs.findIndex(([id])=>id===tab)+1]
    show(`<section class="season">
      <div class="season-board"><small>03 &nbsp; / &nbsp; Season review</small>
        <h2>${problems?plural(problems,'item')+' to review':limit?'Check team limits':count?'Ready to confirm':'Up to date'}</h2>
        <div class="metrics">${[[players.length,players.length===1?'New player':'New players'],[added,added===1?'New match':'New matches'],[pending,pending===1?'Update':'Updates']].map(([n,l])=>`<div><strong>${n}</strong><span>${l}</span></div>`).join('')}</div>
        ${limit?`<p class="warn">${esc(limit)} Skip rows to continue.</p>`:''}
        ${problems&&tab!==firstIssue?act('Review '+firstIssue+' →',firstIssue):''}
      </div>
      <nav aria-label="Season review">${tabs.map(([id,label])=>`<button data-action="${id}" aria-pressed="${id===tab}">${label}</button>`).join('')}</nav>
      ${body()}
      <div class="buttons">${next?act('Next · '+next[1]+' →',next[0],'primary'):''}${act('Start over','reset','plain')}</div>
    </section>`)
    if(focusRow)$(`[data-row="${focusRow}"]`)?.scrollIntoView({block:'center'})
    for(const button of $('.season').querySelectorAll('[data-action]'))button.onclick=()=>{
      const action=button.dataset.action
      if(action==='reset')return reset()
      if(action==='tools')return run(async()=>launch(await api.refresh(),ui))
      if(action==='prev'||action==='more'){page+=action==='more'?1:-1;return render()}
      if(tabs.some(([id])=>id===action))return go(action)
      const i=Number(button.closest('[data-index]').dataset.index)
      if(tab==='courts'){
        const group=places[i]
        if(action==='edit')return editRow('schedule',group.rows[0])
        const s=group.suggestions[Number(action.slice(6))]
        correctPlace(group.rows,{venue:s.name,address:s.address})
        for(const row of group.rows)delete row.approved
        return go('matches')
      }
      const {row,candidates}=sorted[i]
      if(action==='edit')return editRow(tab==='players'?'roster':'schedule',row)
      row.approved=action==='approve'
      if(action==='new')row.resolve='new'
      if(action.startsWith('move-'))row.resolve=candidates[Number(action.slice(5))].id
      if(['skip','include','undo'].includes(action)){row.skip=action==='skip';delete row.resolve}
      render(row.number)
    }
    if($('#season-confirm')){
      const confirm=$('#season-confirm'),publish=$('#publish-season')
      confirm.onchange=()=>{publish.disabled=!confirm.checked}
      publish.onclick=()=>run(async()=>{
        if(!confirm.checked)return
        const notify=!!$('#notify-changes')?.checked
        let result
        try{result=await api.apply(roster,schedule,zone,notify,true)}
        catch(error){
          if(error.message.startsWith('Use a smaller batch.')){render();report(error.message);return}
          show(`<section class="panel"><small>Season review</small><h2>Check the latest team data</h2>
            <p>We couldn’t confirm the save. Compare your draft again before retrying. Your row edits are still here.</p>
            <div class="buttons"><button id="recheck" class="primary">Compare again</button></div></section>`)
          $('#recheck').onclick=()=>run(async()=>{
            await api.refresh()
            for(const row of [...roster,...schedule]){delete row.approved;delete row.resolve}
            go(roster.length?'players':'matches')
          })
          return
        }
        launch(result,ui)
      })
    }
  }
  return {render}
}

function launch({roster,rows,notified=0},{team,$,show,esc,opt,exit,run,report,release}){
  release()
  const api=team.setup
  const joined=new Set(roster.joined.map(key))
  const contacts=roster.contacts.filter(c=>!joined.has(key(c.player)))
  show(`<section class="season">
    <div class="season-board"><small>04 &nbsp; / &nbsp; Season launch</small>
      <h2>${esc(team.name)}</h2><p>${plural(roster.contacts.length,'private contact')} · ${plural(rows.length,'team date')}</p>
      ${notified?`<p>${plural(notified,'in-app update')} sent</p>`:''}
    </div>
    ${api.canInvite&&contacts.length?`<article class="season-card"><h3>Invite a teammate</h3>
      <p>Choose a player to prepare a team link. You review and send it.</p>
      <label>Player<select id="invite-player">${opt('','Choose a player','')+contacts.map(p=>opt(p.id,p.player)).join('')}</select></label>
      <div class="buttons"><button id="share-invite" disabled>Share link</button><button id="mail-invite" hidden>Draft email</button></div>
      <button id="track-invite" hidden>Mark invited</button>
      <p id="invite-help">After sending, mark the player invited. Confirm connections in Team season → Captain center.</p>
    </article>`:''}
    ${rows.length?`<article class="season-card"><h3>Request availability</h3>
      <p>Check who still needs to reply before sending a reminder.</p>
      <label>Match<select id="availability-date">${rows.map(r=>opt(r.id,[dateLabel(r.match.date),side(r.match),r.match.opponent].filter(Boolean).join(' · '))).join('')}</select></label>
      <div class="buttons"><button id="availability">Review recipients</button></div>
    </article>
    <article class="season-card"><h3>Take your schedule with you</h3>
      <p>Export a copy or open Team season → Sync calendar for automatic updates.</p>
      <div class="buttons"><button id="export-season">Export calendar (.ics)</button></div>
    </article>`:''}
    <div class="buttons"><button class="primary" id="done">Back to team</button></div>
  </section>`)
  const handle=(action,text)=>run(async()=>{
    try{await action();$('#message').textContent=''}catch{report(text)}
  })
  if($('#invite-player')){
    const player=$('#invite-player')
    const sent=new Set()
    player.onchange=()=>{
      const person=contacts.find(p=>p.id===player.value)
      $('#mail-invite').hidden=!person?.email
      $('#share-invite').disabled=!person
      $('#track-invite').hidden=!person
      $('#track-invite').textContent=sent.has(player.value)?'Undo invited':'Mark invited'
      $('#invite-help').textContent=sent.has(player.value)?'Marked invited.':'Mark invited only after you send the link.'
    }
    $('#track-invite').onclick=()=>handle(async()=>{
      const id=player.value
      const invited=!sent.has(id)
      await api.markInvited(id,invited)
      if(invited)sent.add(id)
      else sent.delete(id)
      if(player.value!==id)return
      $('#track-invite').textContent=invited?'Undo invited':'Mark invited'
      $('#invite-help').textContent=invited?'Marked invited. Confirm the connection in Captain center once they join.':'Invitation status cleared.'
    },'Couldn’t update this player. Refresh the roster.')
    for(const mode of ['share','email'])$(mode==='share'?'#share-invite':'#mail-invite').onclick=()=>
      handle(()=>api.invite(player.value,mode),'Couldn’t prepare an invitation. Check the roster and team access.')
  }
  if(rows.length){
    $('#availability').onclick=()=>handle(()=>api.remind($('#availability-date').value,sent=>{
      if(sent)report('Reminder sent for this match.')
      $('#availability').focus({preventScroll:true})
    }),'Check the latest match in Team season.')
    $('#export-season').onclick=()=>handle(()=>api.calendar(),'Couldn’t export the calendar. Check the schedule and try again.')
  }
  $('#done').onclick=exit
}
