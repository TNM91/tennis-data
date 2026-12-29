// Resolve only the native picker. Leave the catalog available to unit tests
// and the desktop preview without fetching any media from a server.
/** @type {import('esbuild').Plugin} */
export const offlineTennisGifs={
  name:'offline-tennis-gifs',
  setup(builder){
    builder.onResolve({filter:/^\.\/chat-gif-library\.json$/},args=>{
      if(args.kind!=='dynamic-import')throw Error('Load the GIF catalog only when the picker opens.')
      return {path:'./tennis-gifs.js',external:true}
    })
  }
}
