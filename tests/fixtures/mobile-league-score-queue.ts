import {readLeagueScoreChange,type LeagueScoreCard,type LeagueScoreFixture,type LeagueScoreChange} from '../../lib/native-league-score-contract'

export function createLeagueScoreQueue(owner:()=>string,coordinator:()=>boolean){
 const id=(n:number)=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0'),version='2026-11-13T12:00:00Z'
 const matches:LeagueScoreFixture[]=[
  {id:id(10),a:'Baseline Aces',b:'Rally Crew',date:'2026-11-10',time:'18:30'},
  {id:id(14),a:'Topspin Club',b:'Deuce Crew',date:'2026-11-11',time:'19:00'},
  {id:id(15),a:'Baseline Breakers',b:'Net Crew',date:'2026-11-12',time:'17:00'},
 ]
 const cards=new Map<string,LeagueScoreCard>(matches.map((match,index)=>[match.id,{revision:id(50+index),state:'pending',note:'',lines:[{format:'singles',score:'6-4, 6-3',winner:'A'}]}]))
 const state={order:matches.map(match=>match.id),allowed:true,failNextRead:false,duplicate:false,holdNextRead:false,release:()=>{},loseNextReply:false,reads:[] as (string|null)[],writes:[] as LeagueScoreChange[]}
 async function handle(url:URL,init?:RequestInit){
  const base={ok:true,releaseScope:'first-party',owner:owner(),leagueId:'league-one'},selected=url.searchParams.get('match')
  const unavailable=()=>Response.json({...base,ok:false,message:'Score review access changed.'},{status:403})
  if(init?.method!=='POST'){
   state.reads.push(selected)
   let response:Response
   if(state.failNextRead){state.failNextRead=false;response=Response.json({...base,ok:false},{status:503})}
   else if(!state.allowed||!coordinator())response=unavailable()
   else if(selected){const match=matches.find(match=>match.id===selected);response=match?Response.json({...base,desk:{match,card:cards.get(selected),fixtureVersion:version,canSubmit:false,canReview:true,thirdSetRule:'either',slots:cards.get(selected)!.lines.map((line,index)=>({label:(line.format==='singles'?'Singles ':'Doubles ')+(index+1),format:line.format}))}}):Response.json({...base,ok:false,message:'This scorecard is unavailable.'},{status:404})}
   else {const waiting=state.order.flatMap(id=>cards.get(id)?.state==='pending'?matches.filter(match=>match.id===id):[]);response=Response.json({...base,matches:state.duplicate&&waiting.length?[...waiting,waiting[0]]:waiting})}
   if(state.holdNextRead){state.holdNextRead=false;await new Promise<void>(resolve=>{state.release=resolve})}
   return response
  }
  const change=readLeagueScoreChange(JSON.parse(String(init.body)));state.writes.push(change)
  if(!state.allowed||!coordinator())return unavailable()
  const card=cards.get(change.matchId)
  if(!card||change.leagueId!=='league-one'||change.fixtureVersion!==version||change.action==='submit')return Response.json({...base,ok:false,message:'Scorecard changed.'},{status:409})
  if(card.revision===change.requestId)return Response.json({...base,matchId:change.matchId,card})
  if(card.revision!==change.revision||card.state!=='pending')return Response.json({...base,ok:false,message:'Scorecard changed.'},{status:409})
  const next:LeagueScoreCard={...card,revision:change.requestId,state:change.action==='approve'?'approved':'changes_requested',note:change.note};cards.set(change.matchId,next)
  if(state.loseNextReply){state.loseNextReply=false;throw Error('Synthetic lost score receipt')}
  return Response.json({...base,matchId:change.matchId,card:next})
 }
 return {state,matches,cards,handle}
}
