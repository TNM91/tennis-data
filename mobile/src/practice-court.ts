import {stLouisHittingClubs,type ExploreCourt} from '../../lib/hitting-clubs'
import {hittingPlanLocation} from './explore-court-catalog'

export const practiceCourtLabelLimit=40
export function practiceCourtLocation(club:ExploreCourt,label=''){
 const court=label.trim()
 return hittingPlanLocation(club)+(court?' · '+court:'')
}
export function practiceCourtFromLocation(location:string){
 for(const club of stLouisHittingClubs){
  const address=hittingPlanLocation(club)
  if(location===address)return {club,label:''}
  if(!location.startsWith(address+' · '))continue
  const label=location.slice(address.length+3)
  if(label&&label===label.trim()&&label.length<=practiceCourtLabelLimit&&!/[\r\n]/.test(label))return {club,label}
 }
}
export function practiceCourtDisplayLocation(location:string){
 const choice=practiceCourtFromLocation(location)
 return choice?choice.club.name+(choice.label?' · '+choice.label:''):location
}
