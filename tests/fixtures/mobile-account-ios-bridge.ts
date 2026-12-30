export async function installAccountIosBridge(page:import('@playwright/test').Page){
 await page.addInitScript(()=>{
  const calls:string[]=[]
  const methods=(name:string,names:string[])=>({name,methods:names.map(name=>({name,rtype:'promise'}))})
  Object.assign(window,{accountNativeCalls:calls,CapacitorCustomPlatform:{name:'ios'},Capacitor:{PluginHeaders:[methods('TiqBiometricSignIn',['status','forget','cancel']),methods('TiqPurchases',['environment','addListener','removeListener','pending','restore','manage']),methods('CapacitorHttp',['get','post']),methods('SecureStorage',['setSynchronizeKeychain','internalGetItem','internalSetItem','internalRemoveItem','internalClearItemsWithPrefix','internalGetPrefixedKeys'])],nativePromise:async(plugin:string,method:string,options:{data?:unknown;url?:string;headers?:Record<string,string>})=>{
   calls.push(plugin+'.'+method)
   if(plugin==='SecureStorage')return method==='internalGetItem'?{data:''}:method==='internalGetPrefixedKeys'?{keys:[]}:{success:true}
   if(plugin==='TiqBiometricSignIn'&&method==='status')return {available:true,saved:false,forCurrentOwner:false,biometry:'faceID'}
   if(plugin==='TiqBiometricSignIn')return {}
   if(plugin==='TiqPurchases'&&method==='environment')return {environment:'Sandbox'}
   if(plugin==='TiqPurchases'&&method==='addListener')return 'synthetic-listener'
   if(plugin==='TiqPurchases'&&['removeListener','manage'].includes(method))return {}
   if(plugin==='TiqPurchases'&&['pending','restore'].includes(method))return {transactions:[]}
   if(plugin==='CapacitorHttp'&&(method==='get'||(method==='post'&&options.url?.endsWith('/api/mobile/family')))){
    if(options.url?.endsWith('/api/mobile/apple-purchases'))return {status:200,data:{ok:true,applePurchases:1,enabled:true,environment:'Sandbox',canPurchase:false,webAccess:false,activeProductId:'com.tenaceiq.app.captain.monthly',products:[{id:'com.tenaceiq.app.player.monthly'},{id:'com.tenaceiq.app.captain.monthly'}]},headers:{},url:options.url}
    const response=await window.fetch(options.url!,{headers:options.headers,method:method.toUpperCase(),body:method==='post'?JSON.stringify(options.data):undefined})
    return {status:response.status,data:await response.json(),headers:{},url:options.url}
   }
   throw Error('Unexpected fixture native call: '+plugin+'.'+method)
  }}})
 })
}
