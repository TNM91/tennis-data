import {readFile} from 'node:fs/promises'

// Share repeated tags in the generated website templates. Keep smaller values
// (including every navigation icon) directly available to the launch screen.
export function nativeTemplateSource(ui){
  const compact={},immediate={},ids=new Map(),dictionary=[]
  for(const [name,group] of Object.entries(ui)){
    if(!group||typeof group!=='object'||name==='icons'||JSON.stringify(group).length<20000||
       !Object.values(group).every(value=>typeof value==='string')){
      immediate[name]=group
      continue
    }
    const table=Array.isArray(group)?[]:{}
    for(const [key,value] of Object.entries(group)){
      table[key]=value.split(/(?=<)/).map(tag=>{
        if(!ids.has(tag)){ids.set(tag,dictionary.length);dictionary.push(tag)}
        return ids.get(tag)
      })
    }
    compact[name]=table
  }
  // No runtime parsing, code evaluation, network or storage. Reconstruct only
  // the requested variant, then reuse the resulting string on the next visit.
  return `
    const ui=${JSON.stringify(immediate)}
    const parts=${JSON.stringify(dictionary)}
    for(const [name,rows] of Object.entries(${JSON.stringify(compact)})){
      const table=ui[name]=Array.isArray(rows)?[]:{}
      for(const [key,indices] of Object.entries(rows)){
        Object.defineProperty(table,key,{configurable:true,enumerable:true,get(){
          const value=indices.map(i=>parts[i]).join('')
          Object.defineProperty(table,key,{value,enumerable:true})
          return value
        }})
      }
    }
    export default ui
  `
}

export const nativeUiTemplates={
  name:'native-ui-templates',
  setup(builder){
    builder.onLoad({filter:/[\\/]generated[\\/]website-ui\.json$/},async ({path})=>({
      loader:'js',contents:nativeTemplateSource(JSON.parse(await readFile(path,'utf8'))),
    }))
  },
}
