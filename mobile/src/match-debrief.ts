import type {TiqSkillId} from '../../lib/tiq-assessment-skills'
import type {GameFormat} from './tiq-match-focus'

// Only a stable choice ID belongs in the device review. The drill and
// calendar receive the exercise, never the private answer or the score.
type Answer='best'|'work'
type Option={id:string;label:string;target:string;court:string}
type Pair=[Option,Option]
const pick=(id:string,label:string,target:string,court:string):Option=>({id,label,target,court})

export function debriefOptions(skill:TiqSkillId,format:GameFormat,answer:Answer):Pair{
 const held=answer==='best',pair=format==='doubles'
 switch(skill){
  case 'serve':return held?[
   pick('placement','Placement',pair?'Call wide or T with your partner. Alternate targets for ten serves and count hits.':'Alternate body and wide serves. Aim for seven called targets out of ten.',
    'Pick the spot before your first bounce. Commit to it through contact.'),
   pick('rhythm','Rhythm','Bounce twice, exhale and serve. Repeat the same routine on ten second serves and count how many land in.',
    'Take two bounces and exhale before each second serve.')
  ]:[
   pick('toss','Toss','Catch three tosses at full reach. Then hit ten second serves, restarting any toss that drifts.',
    'If the toss drifts, let it drop. Reset before you serve.'),
   pick('aim','Placement',pair?'Agree on one serve down the T. Hit ten second serves and count how many reach the inside half of the box.':'Aim ten second serves at the middle third of the service box. Count how many land in that lane.',
    pair?'Call a serve down the T. Give yourself room inside the line.':'Aim your second serve at the middle third of the box.')
  ]
  case 'return':return held?[
   pick('depth','Depth',pair?'Return ten serves deep crosscourt. Count how many land beyond the service line without a volley.':'Alternate deep middle and deep crosscourt. Count how many of ten returns land past the service line.',
    'Start with a deep crosscourt return beyond the service line.'),
   pick('timing','Timing','Have a partner vary serve speed. Split as they strike and count clean contacts on ten returns.',
    'Watch the server’s strings. Split as they make contact.')
  ]:[
   pick('late','Late contact','Start with a shorter backswing. Split at server contact and block ten returns out in front.',
    'Shorten the backswing. Meet the first return out in front.'),
   pick('short','Short returns',pair?'Block ten slower serves low crosscourt. Count returns that clear the net player and land deep.':'Aim through the middle with room over the net. Count how many of ten returns land beyond the service line.',
    'Give the first return more height and aim beyond the service line.')
  ]
  case 'rally':return held?[
   pick('rhythm','Rhythm','Hit ten steady wall balls, switching wings every two shots. Count how many switches keep the rally alive.',
    'Build the point with three steady crosscourt balls.'),
   pick('control','Control','Mark two targets on the wall. Alternate targets for ten shots without speeding up.',
    'Pick a big target and keep the same swing speed for two shots.')
  ]:[
   pick('rushed','Rushing','Move a step back from the wall. Let the ball bounce and build two relaxed runs of five hits.',
    'Give yourself a step of space. Wait for the bounce before you swing.'),
   pick('spacing','Spacing','Take a small adjustment step between wall hits. Count five contacts with room to swing on each side.',
    'Use small adjustment steps to leave room for your first groundstroke.')
  ]
  case 'movement':return held?[
   pick('split','Split step','Ask for ten feeds at different speeds. Count how often you land your split as the ball leaves the racket.',
    'Land your split just as the ball leaves their strings.'),
   pick('balance','Balance',pair?'Shift with your partner for ten feeds. Count balanced stops before each next ball.':'Recover from ten wide feeds. Count how often you stop in balance before the next ball.',
    'Recover in balance before your opponent hits again.')
  ]:[
   pick('first','First step','Start with ten gentle feeds. Split at contact and call the direction before your first step.',
    'Split at contact and push off as soon as you read the direction.'),
   pick('recover','Recovery',pair?'Take ten easy feeds with your partner. Move together and cover the middle before each next ball.':'Mark a recovery spot. Move back to it after each of ten feeds and split before the next shot.',
    pair?'Shift with your partner after the first shot. Cover the middle together.':'Recover toward the middle of their possible angles before the next ball.')
  ]
  case 'net':return held?[
   pick('touch','Touch','Alternate a short angle and a deep volley. Count how many of ten land in the called target.',
    'Keep a soft grip and angle the first easy volley into open court.'),
   pick('position','Position',pair?'Have a partner feed ten balls through the middle. Call the ball early, then volley low at the feet.':'Move in behind ten approaches. Split before each feed and direct the first volley into open space.',
    pair?'Call the middle ball early. Aim your first volley low at their feet.':'Close in behind your approach and split before the pass.')
  ]:[
   pick('height','High volleys','Block ten gentle feeds with a quiet racket. Count how many volleys clear the net and stay below waist height.',
    'Keep the racket quiet. Block the first high volley down into open court.'),
   pick('feet','Footwork','Split before the feed. Step through ten easy volleys and finish each one balanced.',
    'Split before the pass. Step through your volley and finish balanced.')
  ]
  case 'points':return held?[
   pick('pattern','Shot choice',pair?'Start four points at 30–30. Call a target and net move together, then count how often you follow the plan.':'Play four points at 30–30. Name the first two shots before each point and count how often you execute both.',
    pair?'At 30–30, agree on a target and a net move with your partner.':'At 30–30, choose your first two shots before you start.'),
   pick('routine','Routine','Play four points from deuce. Repeat your breathing routine before each point and count how often you stick to it.',
    'At deuce, exhale and repeat your usual routine before the next point.')
  ]:[
   pick('rush','Rushing','Play four points at 30–30. Exhale, name a safe target and pause before each point.',
    'At 30–30, pause for one breath and pick a big target.'),
   pick('risk','Shot selection',pair?'Start four points at 30–30. Agree on a safe first ball through the middle and call who covers the next shot.':'Play four points at 30–30. Start crosscourt and wait for a short ball before changing direction.',
    pair?'At 30–30, play through the middle and call the next ball early.':'Start crosscourt at 30–30. Wait for a short ball to change direction.')
  ]
 }
}

export function practiceDebrief(skill:TiqSkillId,format:GameFormat,answer:Answer,selection?:string){
 const choices=debriefOptions(skill,format,answer).map(choice=>({...choice,id:[skill,answer,choice.id].join('/')}))
 return {answer,choices,selected:choices.find(c=>c.id===selection)}
}
