import {fixtureId} from './team-fixtures-contract'
import {maxTeamLineupCourts,readTeamLineupChange,type MatchLineupCourt} from './team-match-lineup-contract'

export const lineupAccessHeader = 'X-TiQ-Lineup-Access'

export type LineupAccess = {
  mode:'lead'|'captain'|'editor'
  managers:string[]
  stamp:string|null
  editor:string|null
  edited:string|null
  changes:number[]
}
export type LineupAccessChange =
  | {kind:'set';stamp:string|null;editor:string|null}
  | {kind:'save';stamp:string;expected:string|null;version:string;courts:MatchLineupCourt[]}

export function readLineupAccess(input:unknown):LineupAccess {
  const data=input as Partial<LineupAccess>|undefined
  if (!data || !['lead','captain','editor'].includes(data.mode??'') ||
    !Array.isArray(data.managers)||!data.managers.every(id=>fixtureId(id)) ||
    ![data.stamp,data.editor,data.edited].every(v=>v===null||fixtureId(v)) ||
    (data.mode==='editor'&&!data.editor) || (data.editor&&!data.stamp) || (data.edited&&!data.editor) ||
    (data.changes!==null&&(!Array.isArray(data.changes)||data.changes.length>maxTeamLineupCourts||
      data.changes.some(i=>!Number.isInteger(i)||i<1||i>maxTeamLineupCourts)))) throw Error('Invalid lineup access')
  return {mode:data.mode!,managers:data.managers,stamp:data.stamp!,editor:data.editor!,edited:data.edited!,changes:data.changes??[]}
}

export function readLineupAccessChange(value:unknown,revision:string):LineupAccessChange|null {
  if (!value || typeof value!=='object' || Array.isArray(value) || !fixtureId(revision)) return null
  const row=value as Record<string,unknown>
  const count=Object.keys(row).length
  const {kind,stamp,editor}=row
  if (kind==='set' && count===3 && (stamp===null||fixtureId(stamp)) && (editor===null||fixtureId(editor))) {
    return {kind,stamp,editor}
  }
  if (kind!=='save'||count!==5||!fixtureId(stamp)) return null
  const parsed=readTeamLineupChange({revision,expected:row.expected,version:row.version,courts:row.courts})
  return parsed ? {kind,stamp,expected:parsed.expected,version:parsed.version,courts:parsed.courts} : null
}
