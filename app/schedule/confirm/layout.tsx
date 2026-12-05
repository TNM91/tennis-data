import type {Metadata} from 'next'
import type {ReactNode} from 'react'
import {AuthProvider} from '@/app/components/auth-provider'
import shared from '../../chats/player-chats.module.css'

export const metadata:Metadata={title:'Schedule confirmation',description:'Review your current tennis schedule and confirm the details.',robots:{index:false,follow:false},referrer:'no-referrer',alternates:{canonical:'/schedule/confirm'},openGraph:{title:'Review your tennis schedule',description:'Sign in to TenAceIQ to review the current details.',url:'/schedule/confirm'}}
export default function ScheduleConfirmationLayout({children}:{children:ReactNode}){
 return <AuthProvider><main className={shared.page}>{children}</main></AuthProvider>
}
