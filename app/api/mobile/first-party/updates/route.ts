import { accountClient, accountResponse, readAccountJson, verifiedAccount } from '@/lib/mobile-account-auth'
import { supabaseKey } from '@/lib/supabase-public-config'
import { confirmUpdatesRead, UPDATE_PAGE_SIZE, updateCategories, updateCursorFilter, validUpdateIds, type UpdateFilter } from '@/lib/native-updates-contract'
import {coachActivityHeader, coachActivityVersion} from '@/lib/coach-activity'
import {exhibitionHeader} from '@/lib/chat-exhibition'
import {groupPracticeAlertsHeader} from '@/lib/group-practice-contract'
import {seasonLineupsHeader} from '@/lib/team-season-lineups'
import {backupAlertsHeader} from '@/lib/match-lineup-backups'
import {boardHeader} from '@/lib/team-match-day'
import {scoreTitles} from '@/lib/match-score-alerts'
import {updateId} from '@/lib/native-updates-contract'

export const runtime = 'nodejs'
export const maxDuration = 30

const json = (body: object, status = 200) => accountResponse(
  { ...body, releaseScope: 'first-party' }, status, { 'Referrer-Policy': 'no-referrer' },
)
const denied = (status: number) => json({ ok: false }, status)
const source = 'native_first_party_updates'

export async function GET(request: Request) {
  try {
    const account = await verifiedAccount(request)
    if (!account) return denied(401)
    const params = new URL(request.url).searchParams
    const op = params.get('op') ?? 'list'
    if (op === 'score') {
      const notice = params.get('notice')
      if (!updateId(notice) || params.size !== 2 || request.headers.get(boardHeader) !== '1') return denied(400)
      const owner = account.user.id
      const {data,error} = await accountClient(supabaseKey, account.token).from(source)
        .select('id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at')
        .eq('id',notice).eq('recipient_profile_id',owner).eq('notification_type','schedule')
        .in('title',Object.values(scoreTitles)).like('href','/team-room?%&live=1').limit(1).retry(false)
      if (error || !Array.isArray(data) || data.some(r=>r.recipient_profile_id!==owner || r.id!==notice)) return denied(503)
      return json({ok:true,owner,rows:data})
    }
    const allowed = op === 'count' ? ['op'] : ['op', 'unread', 'category', 'before', 'id']
    if (!['list', 'count'].includes(op) || [...params.keys()].some(key => !allowed.includes(key) || params.getAll(key).length !== 1)) return denied(400)

    const owner = account.user.id, client = accountClient(supabaseKey, account.token)
    const coachActivity = request.headers.get(coachActivityHeader) === coachActivityVersion
    // Older clients cannot open group match links. Keep the badge and list in sync.
    const exhibitionAlerts = request.headers.get(exhibitionHeader) === '1'
    const groupPracticeAlerts = request.headers.get(groupPracticeAlertsHeader)==='1'
    const seasonLineups = request.headers.get(seasonLineupsHeader)==='1'
    const backupVersion = request.headers.get(backupAlertsHeader)
    const live = request.headers.get(boardHeader)==='1'
    const backupAlerts = backupVersion==='1'||backupVersion==='2'
    if (op === 'count') {
      let query = client.from(source).select('id', { head: true, count: 'exact' })
        .eq('recipient_profile_id', owner).is('read_at', null).retry(false)
      if (!coachActivity) query = query.not('href', 'like', '/coach?student=%')
      if (!exhibitionAlerts) query = query.not('href', 'like', '/chats?room=%&exhibition=%')
      if (!groupPracticeAlerts) query = query.not('href','like','/chats?room=%&practice=%')
      if (!seasonLineups) query = query.not('href','like','/team-room?%&seasonLineup=%')
      if (!backupAlerts) query = query.not('href','like','/team-room?%&backupPlan=%')
      if (!live) query = query.not('href','like','/team-room?%&live=1')
      if (backupVersion!=='2') query = query.not('href','like','/team-room?%&captainReview=%')
      const {count, error} = await query
      if (error || typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return denied(503)
      return json({ ok: true, owner, count })
    }

    const unread = params.get('unread') ?? '0'
    const category = (params.get('category') ?? 'all') as UpdateFilter['category']
    if (!['0', '1'].includes(unread) || !updateCategories.includes(category) || params.has('before') !== params.has('id')) return denied(400)
    let cursor = ''
    if (params.has('before')) {
      try { cursor = updateCursorFilter({ createdAt: params.get('before')!, id: params.get('id')! }) }
      catch { return denied(400) }
    }
    let query = client.from(source)
      .select('id,recipient_profile_id,notification_type,title,body,href,conversation_id,schedule_event_id,read_at,created_at')
      .eq('recipient_profile_id', owner)
    if (!coachActivity) query = query.not('href', 'like', '/coach?student=%')
    if (!exhibitionAlerts) query = query.not('href', 'like', '/chats?room=%&exhibition=%')
    if (!groupPracticeAlerts) query = query.not('href','like','/chats?room=%&practice=%')
    if (!seasonLineups) query = query.not('href','like','/team-room?%&seasonLineup=%')
    if (!backupAlerts) query = query.not('href','like','/team-room?%&backupPlan=%')
    if (!live) query = query.not('href','like','/team-room?%&live=1')
    if (backupVersion!=='2') query = query.not('href','like','/team-room?%&captainReview=%')
    if (unread === '1') query = query.is('read_at', null)
    if (category === 'other') query = query.in('notification_type', ['support', 'system'])
    else if (category !== 'all') query = query.eq('notification_type', category)
    if (cursor) query = query.or(cursor)
    const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
      .limit(UPDATE_PAGE_SIZE + 1).retry(false)
    if (error || !Array.isArray(data) || data.length > UPDATE_PAGE_SIZE + 1 || data.some(row => row.recipient_profile_id !== owner)) return denied(503)
    return json({ ok: true, owner, rows: data })
  } catch {
    return denied(503)
  }
}

export async function POST(request: Request) {
  try {
    const account = await verifiedAccount(request)
    if (!account) return denied(401)
    if (new URL(request.url).search) return denied(400)
    const body = await readAccountJson(request, 4096)
    if (!body || Object.keys(body).length !== 1 || !validUpdateIds(body.ids)) return denied(400)
    const ids = body.ids.map(id => id.toLowerCase())
    const owner = account.user.id, client = accountClient(supabaseKey, account.token)
    const { data, error } = await client.rpc('native_first_party_mark_updates_read', { p_ids: ids }).retry(false)
    if (error) return denied(error.code === 'P0001' ? 409 : 503)
    return json({ ok: true, owner, rows: confirmUpdatesRead(data, owner, ids) })
  } catch {
    return denied(503)
  }
}
