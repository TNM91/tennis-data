import {describe,expect,it} from 'vitest'
import type {TiqAssessment,TiqAnswers} from '../tiq-self-assessment'
import {tiqProgressTrend,tiqProgressTrendHtml} from '../../mobile/src/tiq-progress-trend'

const answers:TiqAnswers={serve:2,return:2,rally:2,movement:2,net:2,points:2}
const entry=(id:string,date:string,values:TiqAnswers=answers,createdAt='2026-11-20T12:00:00Z'):TiqAssessment=>({id,date,answers:values,createdAt,version:1})
describe('TiQ progress trend',()=>{
  it('orders by assessment date rather than upload time and leaves the loaded rows intact',()=>{
    const rows=[entry('latest','2026-11-19'),entry('first','2026-11-17',answers,'2026-11-22T12:00:00Z'),entry('middle','2026-11-18')]
    const trend=tiqProgressTrend(rows)!
    expect(trend.points.map(point=>point.entry.id)).toEqual(['first','middle','latest'])
    expect(rows.map(row=>row.id)).toEqual(['latest','first','middle'])
    expect([trend.first.x,trend.latest.x]).toEqual([32,308])
  })
  it('uses the fixed 1–10 range and the six skill answers, excluding optional format answers',()=>{
    const low={serve:0,return:0,rally:0,movement:0,net:0,points:0,'singles-build':3,'singles-cover':3} as const
    const high={serve:3,return:3,rally:3,movement:3,net:3,points:3,'singles-build':0,'singles-cover':0} as const
    const trend=tiqProgressTrend([entry('first','2026-11-17',low),entry('latest','2026-11-19',high)])!
    expect([trend.first.score,trend.latest.score,trend.change]).toEqual([1,10,9])
    expect([trend.first.y,trend.latest.y]).toEqual([116,12])
    expect([trend.comparison.higher,trend.comparison.same,trend.comparison.lower]).toEqual([6,0,0])
  })
  it('retains skill-level changes when the rounded total stays the same',()=>{
    const trend=tiqProgressTrend([entry('first','2026-11-17'),entry('latest','2026-11-19',{...answers,serve:3,return:1})])!
    expect(trend.change).toBe(0)
    expect([trend.comparison.higher,trend.comparison.same,trend.comparison.lower]).toEqual([1,4,1])
  })
  it('preserves same-day microseconds and refuses to invent an order for tied save instants',()=>{
    const first=entry('first','2026-11-19',answers,'2026-11-20T12:00:00.000001Z')
    const latest=entry('latest','2026-11-19',answers,'2026-11-20T06:00:00.000002-06:00')
    expect(tiqProgressTrend([latest,first])!.first.entry.id).toBe(first.id)
    expect(tiqProgressTrend([first,{...latest,createdAt:'2026-11-20T06:00:00.000001-06:00'}])).toBeNull()
  })
  it('omits a trend with insufficient, duplicate, malformed or unconfirmed input',()=>{
    const first=entry('first','2026-11-17'),latest=entry('latest','2026-11-19')
    for(const rows of [[],[first],[first,first],[first,{...latest,createdAt:'invalid'}],[first,{...latest,date:'2026-02-30'}],
      [first,{...latest,answers:{...answers,serve:4} as unknown as TiqAnswers}]])expect(tiqProgressTrend(rows)).toBeNull()
  })
  it('labels shared and partial coverage and supplies the accessible dated scores without account identifiers',()=>{
    const rows=[entry('private-row-id','2026-11-17'),entry('another-id','2026-11-19')]
    const markup=tiqProgressTrendHtml(rows,{shared:true,more:true,disabled:true})
    expect(markup).toContain('Only assessments shared with you are included.')
    expect(markup).toContain('Load earlier assessments below to extend this view.')
    expect(markup).toContain('Points follow assessment order.')
    expect(markup).toContain('View assessment scores')
    expect(markup).toContain('Nov 17, 2026 · TiQ 7/10')
    expect(markup).toContain('data-tiq-trend-compare disabled')
    expect(markup).not.toContain('private-row-id')
    expect(tiqProgressTrendHtml(rows.slice(0,1),{shared:false,more:false,disabled:false})).toBe('')
  })
})
