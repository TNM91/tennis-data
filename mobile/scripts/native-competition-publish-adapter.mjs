import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

export function nativeCompetitionPublishAdapter(android){
 return {name:'native-competition-publish-platform',setup(builder){
  builder.onResolve({filter:/^\.\/competition-publish$/},args=>android&&resolve(args.resolveDir)===fileURLToPath(new URL('../src/',import.meta.url)).replace(/[\\/]$/,'')?{path:fileURLToPath(new URL('../src/competition-publish-google.ts',import.meta.url))}:null)
 }}
}
