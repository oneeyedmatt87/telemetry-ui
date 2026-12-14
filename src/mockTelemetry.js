const storageKey = 'orbit.telemetry.v1'
const seedTime = Date.now()
const seed = [
  ['ATLAS-01', 60, 546.2, 7.59, 'healthy'],
  ['NOVA-03', 146, 612.8, 7.56, 'healthy'],
  ['KEPLER-07', 312, 408.4, 7.67, 'warning'],
  ['ORION-12', 454, 721.6, 7.49, 'critical'],
  ['ATLAS-02', 736, 551.7, 7.59, 'healthy'],
  ['VEGA-04', 888, 839.5, 7.43, 'healthy'],
  ['ATLAS-01', 1092, 545.9, 7.59, 'healthy'],
  ['NOVA-03', 1293, 613.2, 7.56, 'healthy'],
  ['KEPLER-07', 1507, 408.9, 7.66, 'warning'],
  ['ORION-12', 1644, 722.1, 7.49, 'healthy'],
  ['ATLAS-02', 1845, 551.4, 7.59, 'healthy'],
  ['VEGA-04', 2054, 839.2, 7.43, 'healthy'],
].map(([satelliteId, secondsAgo, altitude, velocity, status], index) => ({
  id: String(index + 1), satelliteId,
  timestamp: new Date(seedTime - secondsAgo * 1000).toISOString(),
  altitude, velocity, status,
}))

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json' },
})

export async function mockRequest(path, { method = 'GET', body } = {}) {
  await new Promise((resolve) => setTimeout(resolve, 240))
  const url = new URL(path, 'https://telemetry.invalid')
  const stored = localStorage.getItem(storageKey)
  const entries = stored === null ? seed : JSON.parse(stored)

  if (url.pathname === '/telemetry') {
    if (method === 'GET') {
      const satelliteId = url.searchParams.get('satelliteId')
      const status = url.searchParams.get('status')
      return json(entries.filter((entry) =>
        (!satelliteId || entry.satelliteId === satelliteId) && (!status || entry.status === status),
      ))
    }
    if (method === 'POST') {
      const entry = { ...JSON.parse(body), id: globalThis.crypto.randomUUID?.() ?? String(Date.now()) }
      localStorage.setItem(storageKey, JSON.stringify([...entries, entry]))
      return json(entry, 201)
    }
  }

  if (url.pathname === '/telemetry/bulk' && method === 'DELETE') {
    const parameters = [...url.searchParams]
    const [key, value] = parameters[0] ?? []
    const removeAll = key === 'all' && value === 'true'
    const satellite = key === 'satelliteId' ? value.trim() : ''
    if (parameters.length !== 1 || (!removeAll && !satellite)) {
      return json({ detail: 'Provide exactly one of satelliteId or all=true.' }, 422)
    }
    const remaining = removeAll ? [] : entries.filter((entry) => entry.satelliteId !== satellite)
    localStorage.setItem(storageKey, JSON.stringify(remaining))
    return json({ deleted: entries.length - remaining.length })
  }

  const match = /^\/telemetry\/([^/]+)$/.exec(url.pathname)
  if (method === 'DELETE' && match) {
    const remaining = entries.filter((entry) => entry.id !== decodeURIComponent(match[1]))
    if (remaining.length === entries.length) return json({ detail: 'Telemetry entry not found.' }, 404)
    localStorage.setItem(storageKey, JSON.stringify(remaining))
    return new Response(null, { status: 204 })
  }
  return json({ detail: 'Endpoint not found.' }, 404)
}
