import {scheduleConfirmationPath,scheduleConfirmationQuery} from './schedule-confirmation-link'

export type AuthEntryNextIntent = {
  label: string
  title: string
  body: string
}

export function getAuthEntryNextIntent(nextHref: string | null | undefined): AuthEntryNextIntent | null {
  const readableHref = decodeNextHref(nextHref)
  try {
    const url=new URL(readableHref,'https://tenaceiq.invalid')
    const params:Record<string,string|string[]>=Object.create(null)
    for(const key of new Set(url.searchParams.keys()))params[key]=url.searchParams.getAll(key).length===1?url.searchParams.get(key)!:url.searchParams.getAll(key)
    if(url.origin==='https://tenaceiq.invalid'&&url.pathname===scheduleConfirmationPath&&!url.hash&&scheduleConfirmationQuery(params))return {
      label:'Shared schedule',
      title:'Review your tennis schedule.',
      body:'After sign-in, open the shared practice or match and confirm the latest time and court.',
    }
  } catch { /* Other destinations retain their existing sign-in copy. */ }

  if (
    readableHref.includes('/tactics')
    && readableHref.includes('source=improve')
    && readableHref.includes('template=crosscourt')
  ) {
    const cardTitle = getReadableSearchParam(readableHref, 'cardTitle')

    if (cardTitle) {
      return {
        label: 'After access',
        title: `Build the ${cardTitle} proof board.`,
        body: `TenAceIQ keeps the ${cardTitle} My Lab proof path attached, then opens Tactical Studio with the crosscourt board ready.`,
      }
    }

    return {
      label: 'After access',
      title: 'Build the starter tactic board.',
      body: 'TenAceIQ keeps the Improve court path attached, then opens Tactical Studio with the crosscourt board ready.',
    }
  }

  return null
}

function decodeNextHref(nextHref: string | null | undefined) {
  if (!nextHref) return ''

  let readableHref = nextHref
  for (let pass = 0; pass < 3; pass += 1) {
    try {
      const decodedHref = decodeURIComponent(readableHref)
      if (decodedHref === readableHref) break
      readableHref = decodedHref
    } catch {
      break
    }
  }

  return readableHref
}

function getReadableSearchParam(readableHref: string, paramName: string) {
  const queryStart = readableHref.indexOf('?')
  if (queryStart < 0) return ''

  const hashStart = readableHref.indexOf('#', queryStart)
  const rawSearch = readableHref.slice(queryStart + 1, hashStart >= 0 ? hashStart : undefined)
  return new URLSearchParams(rawSearch).get(paramName)?.trim() ?? ''
}
