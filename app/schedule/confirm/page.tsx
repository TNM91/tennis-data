import {scheduleConfirmationQuery} from '@/lib/schedule-confirmation-link'
import ScheduleConfirmationEntry from './schedule-confirmation-entry'

export const dynamic='force-dynamic'
export default async function ScheduleConfirmationPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 return <ScheduleConfirmationEntry selection={scheduleConfirmationQuery(await searchParams)}/>
}
