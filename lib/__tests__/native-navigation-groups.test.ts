import {expect,it} from 'vitest'
import {coachPracticeNavigationTag,extendedNavigationTag,navigationGroupFilters} from '../../tests/fixtures/mobile-navigation-groups'

it('keeps the local default and Chromium all-group unfiltered',()=>{
 expect(navigationGroupFilters()).toEqual({})
 expect(navigationGroupFilters('all')).toEqual({})
})

it('partitions tagged coach/practice cases without matching a longer, unrelated tag',()=>{
 const general=navigationGroupFilters('general'),practice=navigationGroupFilters('coach-practice')
 expect(general.grep).toBeUndefined();expect(practice.grepInvert).toBeUndefined()
 const examples=[
  ['Captain reviews an assignment',false],
  ['Coach checks a practice '+coachPracticeNavigationTag,true],
  [coachPracticeNavigationTag+' Coach checks a practice',true],
  ['Other work '+coachPracticeNavigationTag+'-extra',false],
 ] as const
 for(const [title,tagged]of examples){
  expect(practice.grep!.test(title)).toBe(tagged)
  expect(general.grepInvert!.test(title)).toBe(tagged)
 }
})

it('sends only full extended tags to the single-worker group and keeps them out of both other groups',()=>{
 const extended=navigationGroupFilters('extended')
 for(const title of ['Recap '+extendedNavigationTag,extendedNavigationTag+' Recap','Player '+extendedNavigationTag+' recap']){
  expect(extended.grep!.test(title)).toBe(true)
  expect(navigationGroupFilters('general').grepInvert!.test(title)).toBe(true)
  expect(navigationGroupFilters('coach-practice').grep!.test(title)).toBe(false)
 }
 for(const title of ['Recap '+extendedNavigationTag+'-extra','Recap',coachPracticeNavigationTag])
  expect(extended.grep!.test(title)).toBe(false)
})

it('fails loudly on unknown or blank groups instead of silently changing coverage',()=>{
 for(const group of ['','general ','other'])expect(()=>navigationGroupFilters(group)).toThrow('Unknown native navigation test group')
})
