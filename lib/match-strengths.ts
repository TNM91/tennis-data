import {fixtureId} from './team-fixtures-contract'
import {tiqSkills,type TiqSkillId} from './tiq-assessment-skills'
export const strengthHeader='X-TiQ-Match-Strength'
export type StrengthNote={reply:string;skill:TiqSkillId|null;version:string|null}
export type StrengthChange={reply:string;skill:TiqSkillId|null;expected:string|null;id:string}
export const isStrength=(value:unknown):value is TiqSkillId=>tiqSkills.some(s=>s.id===value)
export function strengthChange(value:unknown):StrengthChange|null{
 const c=value as StrengthChange
 if(!c||typeof c!=='object'||Object.keys(c).length!==4||!fixtureId(c.reply)||!fixtureId(c.id)||
  c.id===c.expected||c.expected!==null&&!fixtureId(c.expected)||c.skill!==null&&!isStrength(c.skill))return null
 return {id:c.id,reply:c.reply,skill:c.skill,expected:c.expected}
}
export function readStrength(value:unknown,reply:string):StrengthNote|undefined{
 const note=value as StrengthNote
 if(!note||note.reply!==reply||!fixtureId(reply)||note.version!==null&&!fixtureId(note.version)||
   note.skill!==null&&(!note.version||!isStrength(note.skill)))return
 return {reply,skill:note.skill,version:note.version}
}
