export interface SteamNewsItem {
  title?: unknown
  url?: unknown
  date?: unknown
}

export type CurrentDotaPatchSnapshot =
  | {
      state: 'known'
      version: string
      title: string
      publishedAt: string
      sourceUrl: string
      fetchedAt: string
      source: 'steam-news'
    }
  | {
      state: 'unknown'
      reason: string
      fetchedAt: string
      source: 'steam-news'
    }

export interface SteamNewsResponse {
  ok: boolean
  status: number
  json(): Promise<unknown>
}

export type SteamNewsFetcher = (url: string, signal: AbortSignal) => Promise<SteamNewsResponse>

const STEAM_NEWS_ENDPOINT = 'https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/'
const GAMEPLAY_PATCH_TITLE = /\bgameplay\s+(?:patch|update)\b/i
const PATCH_VERSION = /\b(\d+\.\d+[a-z]?)\b/i
const OFFICIAL_NEWS_HOSTS = new Set([
  'dota2.com',
  'www.dota2.com',
  'store.steampowered.com',
  'steamcommunity.com',
  'www.steamcommunity.com',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOfficialNewsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && OFFICIAL_NEWS_HOSTS.has(url.hostname.toLowerCase())
  } catch {
    return false
  }
}

/** Resolve the newest Valve gameplay-patch announcement, ignoring ordinary updates. */
export function resolveCurrentDotaPatch(
  newsItems: readonly SteamNewsItem[],
  fetchedAt = new Date().toISOString(),
): CurrentDotaPatchSnapshot {
  const candidates = newsItems.flatMap((item) => {
    if (
      typeof item.title !== 'string' ||
      !GAMEPLAY_PATCH_TITLE.test(item.title) ||
      !isOfficialNewsUrl(item.url) ||
      typeof item.date !== 'number' ||
      !Number.isSafeInteger(item.date) ||
      item.date <= 0
    ) {
      return []
    }
    const version = item.title.match(PATCH_VERSION)?.[1]?.toLowerCase()
    if (!version) return []
    const published = new Date(item.date * 1000)
    if (!Number.isFinite(published.getTime())) return []
    return [
      {
        version,
        title: item.title,
        sourceUrl: item.url,
        date: item.date,
        publishedAt: published.toISOString(),
      },
    ]
  })

  candidates.sort((left, right) => right.date - left.date)
  const latest = candidates[0]
  if (!latest) {
    return {
      state: 'unknown',
      reason:
        'Steam News returned no valid official Dota gameplay-patch announcement. Bug-fix updates are not treated as gameplay patch versions.',
      fetchedAt,
      source: 'steam-news',
    }
  }

  return {
    state: 'known',
    version: latest.version,
    title: latest.title,
    publishedAt: latest.publishedAt,
    sourceUrl: latest.sourceUrl,
    fetchedAt,
    source: 'steam-news',
  }
}

function extractSteamNewsItems(payload: unknown): SteamNewsItem[] | null {
  if (
    !isRecord(payload) ||
    !isRecord(payload.appnews) ||
    !Array.isArray(payload.appnews.newsitems)
  ) {
    return null
  }
  return payload.appnews.newsitems.filter(isRecord) as SteamNewsItem[]
}

/**
 * Fetch the latest public Steam News posts for Dota 2 (AppID 570).
 * A network/API/shape failure produces an explicit unknown snapshot; no stale
 * local version is silently substituted as the current patch.
 */
export async function fetchCurrentDotaPatch(
  fetcher: SteamNewsFetcher = (url, signal) => fetch(url, { signal }),
  fetchedAt = new Date().toISOString(),
): Promise<CurrentDotaPatchSnapshot> {
  const url = new URL(STEAM_NEWS_ENDPOINT)
  url.searchParams.set('appid', '570')
  url.searchParams.set('count', '30')
  url.searchParams.set('maxlength', '0')

  try {
    const response = await fetcher(url.toString(), AbortSignal.timeout(8_000))
    if (!response.ok) {
      return {
        state: 'unknown',
        reason: `Steam News request failed with HTTP ${response.status}.`,
        fetchedAt,
        source: 'steam-news',
      }
    }
    const items = extractSteamNewsItems(await response.json())
    if (!items) {
      return {
        state: 'unknown',
        reason: 'Steam News response did not contain appnews.newsitems.',
        fetchedAt,
        source: 'steam-news',
      }
    }
    return resolveCurrentDotaPatch(items, fetchedAt)
  } catch (error) {
    return {
      state: 'unknown',
      reason: error instanceof Error ? error.message : String(error),
      fetchedAt,
      source: 'steam-news',
    }
  }
}
