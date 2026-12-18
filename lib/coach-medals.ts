import type { SupabaseClient } from '@supabase/supabase-js'
export const coachMedals = {
  improvement: 'Most Improved',
  consistency: 'Consistency',
  sportsmanship: 'Sportsmanship',
  performance: 'Standout Performance',
} as const

export type CoachMedal = keyof typeof coachMedals
export const isCoachMedal = (value: unknown): value is CoachMedal =>
  typeof value === 'string' && Object.hasOwn(coachMedals, value)

export async function loadCoachMedals(db: SupabaseClient, owner: string) {
  const {data,error} = await db.from('coach_assignments')
    .select('id,status,title,medal:assignment_json->coachReview->>medal,awardedAt:assignment_json->coachReview->>awardedAt,reviewedAt:assignment_json->coachReview->>reviewedAt,coach_player_links!inner(player_user_id)')
    .eq('coach_player_links.player_user_id', owner)
    .in('status', ['completed', 'archived'])
    .not('assignment_json->coachReview->>medal', 'is', null)
    .order('updated_at', {ascending:false}).limit(51)
  if (error) throw error
  return data.flatMap(row => isCoachMedal(row.medal) && typeof row.title === 'string' ?
    [{medal: row.medal, title: row.title.slice(0,300),
      ...(row.awardedAt ? {awardedAt:row.awardedAt} : row.reviewedAt ? {reviewedAt:row.reviewedAt} : {}),
      ...(row.status==='completed' ? {assignmentId:row.id} : {})}] : [])
}
