import { expect, it } from 'vitest'
import { googleEventWorkspace } from '../google-event-workspace'

const id='11111111-1111-4111-8111-111111111111'
for(const kind of ['league','tournament'] as const){
  const resource=(kind==='league'?'tiq-native-league-':'tiq-native-event-')+id
  it(kind+': separates Test workspace IDs from Production listings',()=>{
    expect(googleEventWorkspace({privateId:resource,publicId:null},'Test',kind)).toBe(resource)
    expect(googleEventWorkspace({publicId:resource,privateId:null},'Production',kind)).toBe(resource)
    expect(googleEventWorkspace({},'Test',kind)).toBeNull()
    expect(googleEventWorkspace({},'Production',kind)).toBeNull()
    expect(()=>googleEventWorkspace({publicId:resource},'Test',kind)).toThrow('google_invalid_workspace')
    expect(()=>googleEventWorkspace({privateId:resource},'Production',kind)).toThrow('google_invalid_workspace')
  })
  it(kind+': refuses URLs, another resource kind and malformed IDs',()=>{
    for(const value of ['https://example.test/'+resource,resource+'x','tiq-native-division-'+id,13,{},'']){
      expect(()=>googleEventWorkspace({privateId:value},'Test',kind)).toThrow('google_invalid_workspace')
    }
  })
}
