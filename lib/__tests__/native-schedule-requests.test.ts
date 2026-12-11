import {it,expect} from 'vitest'
import {readScheduleRequestWrite,requestCompetition,readScheduleRequestView} from '../native-schedule-requests'
const id='10000000-0000-4000-8000-000000000001',revision='1'.repeat(32)
it('requires concise reasons and exact reviewed intent, rather than accepting an account or automatic schedule action',()=>{
 const value={action:'create',request:id,revision,reason:'  Work conflict  ',availability:' After 6 pm '}
 expect(readScheduleRequestWrite(value)).toEqual({...value,reason:'Work conflict',availability:'After 6 pm'})
 for(const extra of [{reason:''},{reason:'x'.repeat(301)},{availability:'x'.repeat(201)},{reason:'Private\nmessage'},{owner:id},{action:'approve'}])expect(()=>readScheduleRequestWrite({...value,...extra})).toThrow()
})
it('requires an exact request version and an organizer reply for a decision',()=>{
 const value={action:'resolve',request:id,id,version:'2026-12-10T00:00:00Z',revision,reply:'Moved to 7 pm.'}
 expect(readScheduleRequestWrite(value)).toEqual(value)
 for(const extra of [{reply:''},{version:'invalid'},{revision:'stale'},{notify:true}])expect(()=>readScheduleRequestWrite({...value,...extra})).toThrow()
 expect(readScheduleRequestWrite({...value,action:'withdraw',reply:''})).toMatchObject({action:'withdraw'})
})
it('keeps practice and synthetic league IDs out of this league/tournament workflow',()=>{
 expect(requestCompetition('league','tiq-native-league-'+id)).toEqual({source:'league',id:'tiq-native-league-'+id})
 expect(requestCompetition('tournament',id)).toEqual({source:'tournament',id})
 for(const [source,resource] of [['practice',id],['league',id],['tournament','tiq-native-event-'+id]])expect(()=>requestCompetition(source,resource)).toThrow()
})
it('does not turn an unavailable or malformed queue into an empty request count',()=>{
 const value={owner:id,source:'league',resource:'tiq-native-league-'+id,queue:true,requests:[],more:false,next:null,receipt:null,canRequest:false}
 expect(readScheduleRequestView(value,id,'league',value.resource,true).requests).toEqual([])
 for(const extra of [{owner:'other'},{requests:null},{more:undefined},{canRequest:true},{more:true,next:null},{more:false,next:id}])expect(()=>readScheduleRequestView({...value,...extra},id,'league',value.resource,true)).toThrow()
 expect(readScheduleRequestView({...value,more:true,next:id},id,'league',value.resource,true)).toMatchObject({more:true,next:id})
})
