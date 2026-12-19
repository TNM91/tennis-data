import {expect,it} from 'vitest'
import {summarize} from '../../mobile/src/practice-results'

const court=(...names:string[])=>({number:3,players:names.map(id=>({id,name:id}))})
it('counts both doubles partners, one point per tie and pairs independently of side order',()=>{
 const rounds=[[court('A','B','C','D')],[court('D','C','B','A')],[court('A','C','D','B')]]
 const result=summarize(rounds,{'1-3':{a:5,b:3},'2-3':{a:2,b:2}})
 expect(result.played).toBe(2)
 expect(result.pairs).toHaveLength(2)
 expect(result.pairs[0]).toMatchObject({wins:1,played:2})
 expect(result.rows[0]).toMatchObject({name:'A',points:3,ties:1,diff:2})
 expect(result.rows[3]).toMatchObject({name:'D',points:1,losses:1,diff:-2})
})
it('orders singles by game difference, skips unscored courts and excludes three-player rotations',()=>{
 const result=summarize([[court('A','B')],[court('A','B')],[court('A','B','C')],[court('C','D')]],
 {'1-3':{a:1,b:4},'2-3':{a:3,b:2},'3-3':{a:4,b:0}})
 expect(result.played).toBe(2)
 expect(result.rows.map(x=>x.name)).toEqual(['B','A'])
 expect(result.pairs).toHaveLength(0)
})
