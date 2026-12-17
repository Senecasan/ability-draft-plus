import { describe, expect, it, vi } from 'vitest'
import {
  fetchCurrentDotaPatch,
  resolveCurrentDotaPatch,
  type SteamNewsFetcher,
} from '@core/domain/current-dota-patch'

describe('current Dota patch resolver', () => {
  const items = [
    {
      title: '7.42 Gameplay Update',
      url: 'https://www.dota2.com/newsentry/689773669992367212',
      date: 1794960000,
    },
    {
      title: 'Dota 2 Update - 12/7/2026',
      url: 'https://store.steampowered.com/news/app/570/view/bugfix',
      date: 1796688000,
    },
    {
      title: '7.42a Gameplay Patch',
      url: 'https://www.dota2.com/newsentry/689774670193362169',
      date: 1795478400,
    },
    {
      title: '7.41f Gameplay Patch',
      url: 'https://store.steampowered.com/news/app/570/view/older',
      date: 1790000000,
    },
  ]

  it('selects the newest gameplay patch announcement, not a later bug-fix post', () => {
    const patch = resolveCurrentDotaPatch(items, '2026-12-17T11:00:00.000Z')

    expect(patch).toMatchObject({
      state: 'known',
      version: '7.42a',
      title: '7.42a Gameplay Patch',
      sourceUrl: 'https://www.dota2.com/newsentry/689774670193362169',
      fetchedAt: '2026-12-17T11:00:00.000Z',
      source: 'steam-news',
    })
    if (patch.state !== 'known') throw new Error('Expected a known current patch.')
    expect(patch.publishedAt).toBe(new Date(1795478400 * 1000).toISOString())
  })

  it('returns unknown when no official gameplay patch announcement is present', () => {
    const patch = resolveCurrentDotaPatch(
      [
        {
          title: 'Dota 2 Update - 12/7/2026',
          url: 'https://store.steampowered.com/news/app/570/view/bugfix',
          date: 1796688000,
        },
        {
          title: '7.42a Gameplay Patch',
          url: 'https://malicious.example/patch',
          date: 1795478400,
        },
      ],
      '2026-12-17T11:00:00.000Z',
    )

    expect(patch).toMatchObject({
      state: 'unknown',
      source: 'steam-news',
      fetchedAt: '2026-12-17T11:00:00.000Z',
    })
  })

  it('ignores malformed dates, URLs and version labels', () => {
    const patch = resolveCurrentDotaPatch([
      {
        title: 'Gameplay Patch',
        url: 'https://www.dota2.com/newsentry/missing-version',
        date: 1795478400,
      },
      {
        title: '7.42b Gameplay Patch',
        url: 'https://www.dota2.com/newsentry/bad-date',
        date: Number.NaN,
      },
      {
        title: '7.42a Gameplay Patch',
        url: 'javascript:alert(1)',
        date: 1795478400,
      },
    ])

    expect(patch.state).toBe('unknown')
  })

  it('requests Dota 2 Steam News and resolves the official patch headline', async () => {
    const fetcher = vi.fn<SteamNewsFetcher>(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        appnews: {
          newsitems: [
            {
              title: '7.42a Gameplay Patch',
              url: 'https://www.dota2.com/newsentry/689774670193362169',
              date: 1795478400,
            },
          ],
        },
      }),
    }))

    const patch = await fetchCurrentDotaPatch(fetcher, '2026-12-17T11:00:00.000Z')

    expect(fetcher).toHaveBeenCalledOnce()
    const requestUrl = new URL(fetcher.mock.calls[0][0])
    expect(requestUrl.origin).toBe('https://api.steampowered.com')
    expect(requestUrl.pathname).toBe('/ISteamNews/GetNewsForApp/v2/')
    expect(requestUrl.searchParams.get('appid')).toBe('570')
    expect(requestUrl.searchParams.get('count')).toBe('30')
    expect(requestUrl.searchParams.get('maxlength')).toBe('0')
    expect(patch).toMatchObject({ state: 'known', version: '7.42a' })
  })

  it('returns unknown when Steam News is unavailable or malformed', async () => {
    const unavailable = await fetchCurrentDotaPatch(
      async () => ({ ok: false, status: 503, json: async () => ({}) }),
      '2026-12-17T11:00:00.000Z',
    )
    expect(unavailable).toMatchObject({
      state: 'unknown',
      reason: 'Steam News request failed with HTTP 503.',
    })

    const malformed = await fetchCurrentDotaPatch(
      async () => ({ ok: true, status: 200, json: async () => ({ appnews: { newsitems: 'bad' } }) }),
      '2026-12-17T11:00:00.000Z',
    )
    expect(malformed.state).toBe('unknown')

    const offline = await fetchCurrentDotaPatch(async () => {
      throw new Error('network offline')
    }, '2026-12-17T11:00:00.000Z')
    expect(offline).toMatchObject({
      state: 'unknown',
      reason: 'network offline',
    })
  })
})
