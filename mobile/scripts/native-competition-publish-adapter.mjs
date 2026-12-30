import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

export function nativeCompetitionPublishAdapter(android,tournamentPractice){
 return {name:'native-competition-publish-platform',setup(builder){
  // The practice factory only defines a function. Let esbuild drop the
  // unused module initializer when the tournament desk has no practice CTA.
  const src=fileURLToPath(new URL('../src/',import.meta.url))
  if(tournamentPractice===false)builder.onResolve({filter:/^\.\/tournament-practice$/},args=>
   args.importer===resolve(src,'tournament-draft.ts')?{path:resolve(src,'tournament-practice.ts'),sideEffects:false}:null)
  builder.onResolve({filter:/^\.\/competition-publish$/},args=>android&&resolve(args.resolveDir)===fileURLToPath(new URL('../src/',import.meta.url)).replace(/[\\/]$/,'')?{path:fileURLToPath(new URL('../src/competition-publish-google.ts',import.meta.url))}:null)
 }}
}
