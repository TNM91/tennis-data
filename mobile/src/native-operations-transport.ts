import {CapacitorHttp} from '@capacitor/core'
import type {ScenarioSend} from './captain-scenarios-data'
export const operationsSend:ScenarioSend=options=>options.method==='POST'?CapacitorHttp.post(options):CapacitorHttp.get(options)
