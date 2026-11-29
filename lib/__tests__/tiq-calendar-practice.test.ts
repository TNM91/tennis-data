import {expect,it} from 'vitest'
import {tiqSkills} from '../tiq-assessment-skills'
import {readScorecardPractice} from '../level-up/scorecard-practice'
import {LEVEL_UP_CARDS} from '../level-up/level-up-cards'

it.each(tiqSkills)('keeps the exact $skill drill and target when scheduling TiQ practice',skill=>{
 const focus={cardId:skill.drill.id,target:skill.target}
 expect(LEVEL_UP_CARDS.some(card=>card.id===focus.cardId)).toBe(true)
 expect(readScorecardPractice(focus)).toEqual(focus)
})
