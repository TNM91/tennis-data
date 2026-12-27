import {extractCaptainPracticeFocus} from '../../lib/captain-practice-invite'

// Only these instructions can enter a practice draft. Evidence stays with the captain.
export const practicePlans={
 decider:{
  metric:'decider',title:'Match tiebreaks',minutes:15,
  drill:'Start at 6–6. Play to 10, win by two. Switch ends and repeat.',
 },
 pressure:{
  metric:'pressure',title:'30–30 pressure games',minutes:12,
  drill:'Play four games from 30–30. Alternate servers each game. Call your serve target before each point.',
 },
 pairs:{
  metric:'pairs',title:'Serve and first volley',minutes:10,
  drill:'Call the serve target and net move. Play four points, then swap roles with your partner.',
 },
 finish:{
  metric:'decider',title:'Close out the breaker',minutes:12,
  drill:'Start at 8–8. Pick a serve target and a safe first ball. Play to 10, win by two, then switch the starting server.',
 },
 returns:{
  metric:'pressure',title:'Break point returns',minutes:12,
  drill:'Start each game at 30–40. Return deep through the middle, then play the point out. Switch servers after each game.',
 },
 net:{
  metric:'pairs',title:'Move together',minutes:10,
  drill:'Start both partners at net. Feed a wide ball and shift together to cover the middle. Play four points, then swap ends.',
 },
} as const

export type PlanKey=keyof typeof practicePlans
export type TrainingGoal=typeof practicePlans[PlanKey]['metric']

export function teamPracticeFocus(key:string){
 if(!Object.hasOwn(practicePlans,key))return
 const plan=practicePlans[key as PlanKey]
 return `${plan.title} · ${plan.minutes} min\n${plan.drill}`
}

// Invitation formatting may change whitespace. Edited or custom instructions
// should never be treated as a drill just because they share a few keywords.
const normalize=(value:string)=>value.trim().replace(/\s+/g,' ')
const knownPlans=new Map((Object.keys(practicePlans) as PlanKey[]).map(key=>
 [normalize(teamPracticeFocus(key)!),key] as const))
export const savedPracticePlan=(notes:string)=>knownPlans.get(normalize(extractCaptainPracticeFocus(notes)))
