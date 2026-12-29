import type {ScorecardPractice} from './scorecard-practice'

export const setups={
 court:'Court · Solo',partner:'Court · With a partner',group:'Court · Four players',
 wall:'Practice wall · Solo',home:'At home · Solo'
} as const
export type SwapSetup=keyof typeof setups
export type DrillId=ScorecardPractice['cardId']
type Setup={focus:string;places:SwapSetup[];cue:string;fullOnly?:boolean}

// Only offer drills Calendar can save and reopen. Use a fresh, public drill
// instruction for a swap, never the old match notes or a coach's private cue.
export const menu:Record<DrillId,Setup>={
 'serve-target-call':{focus:'serve',places:['court'],cue:'Call your target before the toss. Count hits out of ten serves.'},
 'serve-target-ladder':{focus:'serve',places:['court'],cue:'Work through wide, body and T. Aim for six hits out of ten.'},
 'return-depth-lane':{focus:'return',places:['partner'],cue:'Pick a deep lane and count how many of ten returns land there.'},
 'doubles-return-first-move':{focus:'return',places:['group'],cue:'Call the return lane and count ten starts with your partner.'},
 'wall-rally-rhythm':{focus:'rally',places:['wall'],cue:'Mark a window on the wall. Count controlled contacts out of ten.'},
 'crosscourt-consistency':{focus:'rally',places:['partner'],cue:'Hold the diagonal. Count ten balls with time to recover.'},
 'split-step-rhythm':{focus:'movement',places:['home','court'],cue:'Use a clear space. Count ten balanced split steps and recoveries.'},
 'volley-ready-split':{focus:'net',places:['partner'],cue:'Split before the feed and keep ten first volleys compact.'},
 '30-30-pressure-game':{focus:'points',places:['partner'],cue:'Start at 30–30. Call your first two shots before each point.',fullOnly:true}
}
export const keys=Object.keys(menu) as DrillId[]
export const quickTip=(setup:Setup)=>'One round. '+setup.cue
export const quickTarget=(setup:Setup)=>'5 min · '+quickTip(setup)
