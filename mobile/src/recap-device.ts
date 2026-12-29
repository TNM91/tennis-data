import {Capacitor} from '@capacitor/core'
import {LocalNotifications} from '@capacitor/local-notifications'

export const recapDevice=Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable('LocalNotifications')?LocalNotifications:undefined
