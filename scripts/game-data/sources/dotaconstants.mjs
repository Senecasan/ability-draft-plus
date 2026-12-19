const REPOSITORY = 'odota/dotaconstants'
const FILES = ['build/abilities.json', 'build/heroes.json', 'build/hero_abilities.json']
const TIMEOUT_MS = 30_000

async function requestJson(url, fetchImpl) {
  const response = await fetchImpl(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: 'application/vnd.github+json' },
  })
  if (!response.ok) throw new Error('Dotaconstants request failed (' + response.status + ')')
  return response.json()
}

export async function fetchLatestDotaconstantsRevision(fetchImpl = fetch) {
  const commit = await requestJson('https://api.github.com/repos/' + REPOSITORY + '/commits/master', fetchImpl)
  if (typeof commit.sha !== 'string' || !/^[a-f0-9]{40}$/i.test(commit.sha)) {
    throw new Error('GitHub did not return a full Dotaconstants commit SHA')
  }
  return commit.sha.toLowerCase()
}

export async function fetchDotaconstants(revision, fetchImpl = fetch) {
  if (typeof revision !== 'string' || !/^[a-f0-9]{40}$/i.test(revision)) {
    throw new Error('Dotaconstants revision must be a full 40-character SHA')
  }
  const files = {}
  await Promise.all(FILES.map(async (path) => {
    const url = 'https://raw.githubusercontent.com/' + REPOSITORY + '/' + revision + '/' + path
    const response = await fetchImpl(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error('Dotaconstants request failed (' + response.status + ') for ' + path)
    const content = await response.text()
    let data
    try {
      data = JSON.parse(content)
    } catch {
      throw new Error('Dotaconstants returned invalid JSON for ' + path)
    }
    files[path] = { content, data }
  }))
  return {
    revision: revision.toLowerCase(),
    sourceContents: Object.fromEntries(FILES.map((path) => [path, files[path].content])),
    abilities: files['build/abilities.json'].data,
    heroes: files['build/heroes.json'].data,
    heroAbilities: files['build/hero_abilities.json'].data,
  }
}