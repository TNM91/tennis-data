import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {GameFormat} from './tiq-match-focus'

// The pre-match card and scorecard must describe the same opening play.
export const plays:Record<TiqSkillId,{warm:string;singles:string;doubles:string;next:string;pair:string;reset:string}>={
 serve:{warm:'Call wide or body. Hit two serves to each side, then two second serves.',
  singles:'Serve to the body and look for a forehand into the open court.',
  doubles:'Tell your partner the serve target and agree on a poach or stay.',
  next:'Recover inside the baseline on a short return. Stay back on a deep one.',
  pair:'If your partner crosses, cover the open half of the court.',
  reset:'At 30–30, pick your most reliable serve before you bounce the ball.'},
 return:{warm:'Block four returns deep, two off each wing. Split as the server hits.',
  singles:'Return through the middle with depth. Recover before the next shot.',
  doubles:'Return low crosscourt past the net player. Recover with your partner.',
  next:'Step in on a short second serve, then split as the server hits again.',
  pair:'Agree on a lob signal if the net player starts crossing early.',
  reset:'On a big return, shorten the backswing and aim well inside the lines.'},
 rally:{warm:'Build two crosscourt rallies of eight balls. Leave room above the net.',
  singles:'Build crosscourt. Change direction when a short ball lets you step in.',
  doubles:'Keep the ball low crosscourt until you can attack the middle together.',
  next:'Recover toward the open angle. Step up when the next ball lands short.',
  pair:'Follow a deep crosscourt ball forward together. Split before the reply.',
  reset:'When stretched, lift the ball deep and give yourself time to recover.'},
 movement:{warm:'Trade six gentle feeds. Split at contact and recover after each ball.',
  singles:'Recover toward the middle of the likely angles after each shot.',
  doubles:'Shift together toward the ball. Split as the opponent strikes it.',
  next:'Use small adjustment steps to make room for a full swing.',
  pair:'Call the switch on a lob and move across to cover the open side.',
  reset:'If you feel late, watch contact and time your split before chasing pace.'},
 net:{warm:'Trade four forehand and four backhand volleys with a compact stroke.',
  singles:'Approach down the line on a short ball and split before the pass.',
  doubles:'Close the middle together. Aim your first volley low at the feet.',
  next:'Follow your approach toward the line. Stay balanced for a lob.',
  pair:'Call the middle before the point. Cover the lob when your partner closes.',
  reset:'On a low volley, lift it deep and get balanced for the next ball.'},
 points:{warm:'Play two points from 30–30. Call your first two shots before each point.',
  singles:'Choose the serve or return target and where you want the next ball.',
  doubles:'Call the opening pattern with your partner before the first point.',
  next:'If the return takes away your planned shot, reset with depth.',
  pair:'Agree on a safe middle target if the first play breaks down.',
  reset:'At deuce, pause and name one reliable pattern before you step up.'}
}

// A player who wants a different opening can work on the same skill with
// a second, concrete pattern. Keep doubles calls distinct from singles.
export const alternatives:Record<TiqSkillId,Record<GameFormat,string>>={
 serve:{
  singles:'Serve wide, then play behind your opponent as they recover.',
  doubles:'Serve down the T. Have your partner look for the first volley in the middle.'},
 return:{
  singles:'Send the first two returns deep crosscourt. Aim well inside the sideline.',
  doubles:'If the net player crowds the net, lob the return over their backhand.'},
 rally:{
  singles:'Play deep through the middle to take away angles. Step in on the short ball.',
  doubles:'Dip the ball at the closer player’s feet. Move in together on a high reply.'},
 movement:{
  singles:'Recover with one crossover step after a wide ball, then split at contact.',
  doubles:'Move up with your partner on a deep ball. Stop and split before the reply.'},
 net:{
  singles:'Approach deep through the middle. Cover the easier pass down the line.',
  doubles:'Start one step off the net and look to cut off a floating crosscourt return.'},
 points:{
  singles:'Give yourself two crosscourt shots before looking for a change of direction.',
  doubles:'Pick one target between the opponents. Agree who takes the middle ball.'},
}

// These are practice instructions only. No match details or review answers
// need to travel with a drill when the player adds it to their calendar.
export function retryTarget(skill:TiqSkillId,format:GameFormat){
 const doubles=format==='doubles'
 switch(skill){
  case 'serve':return 'Call one large target. Hit ten second serves at an easy pace and count how many reach it.'
  case 'return':return doubles?
   'Block ten slower serves low crosscourt. Count returns that get past the net player.':
   'Shorten your backswing on ten slower serves. Count returns that land deep through the middle.'
  case 'rally':return 'Start closer to the wall at half pace. Keep five hits in a row on one side, then switch.'
  case 'movement':return 'Use ten predictable feeds. Split at contact and count how often you recover before the next feed.'
  case 'net':return doubles?
   'On ten easy feeds, call mine before contact. Count first volleys that stay low through the middle.':
   'Block ten easy volleys without a backswing. Count first volleys that reach one deep target.'
  case 'points':return doubles?
   'Start four points at 30–30. Agree on a safe first play with your partner and count how often you stick to it.':
   'Start four points at 30–30. Call a high-margin crosscourt target and count how often you stick to it.'
 }
}

export function practiceTarget(skill:TiqSkillId,format:GameFormat,answer:'best'|'work'){
 const pair=format==='doubles'
 const held=answer==='best'
 switch(skill){
  case 'serve':return held?
   pair?'Call wide or T and agree on a net move. Alternate targets for ten serves.':
    'Alternate body and wide serves. Call each target and count hits out of ten.':
   'Pick one big target for ten second serves. Call it before the toss and count how many land in.'
  case 'return':return held?
   pair?'Alternate deep crosscourt returns and low balls past the net player. Recover with your partner after each one.':
    'Alternate deep middle and crosscourt returns. Count how many of ten land beyond the service line.':
   pair?'Block ten returns low crosscourt. Use a short backswing and recover with your partner.':
    'Return ten serves deep through the middle. Split as the server hits and count balls past the service line.'
  case 'rally':return held?
   'Alternate two forehands and two backhands against the wall. Count how long you keep the rhythm.':
   'Slow the feed down. Build a run of five clean wall hits on each side before adding pace.'
  case 'movement':return held?
   pair?'Have a partner call left or right. Split at contact and recover together for ten reps.':
    'Vary the direction of ten feeds. Split at contact and recover before the next ball.':
   'Start with ten easy feeds to one side. Count each balanced split and recovery.'
  case 'net':return held?
   pair?'Alternate volleys through the middle and at the feet. Call the target before each of ten feeds.':
    'Alternate first volleys deep and short. Call the target and count hits out of ten.':
   pair?'Split as your partner feeds. Aim your first volley low through the middle. Count hits out of ten.':
    'Take ten easy volleys to one target. Split before the feed and keep the swing short.'
  case 'points':return held?
   pair?'Play from 30–30. Call two different opening patterns with your partner and alternate them.':
    'Start at 30–30. Alternate two opening patterns and count how often you follow the plan.':
   'Play four points from 30–30. Pick one safe target, pause and call it before each point.'
 }
}
