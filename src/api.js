import { mockRequest } from './mockTelemetry.js'

const baseUrl = (import.meta.env.VITE_TELEMETRY_API_URL ?? '').replace(/\/+$/, '')
export const isMock = !baseUrl

async function request(path, options, optional = false) {
  let response
  try {
    response = await (isMock ? mockRequest(path, options) : fetch(baseUrl + path, options))
  } catch {
    throw new Error(isMock
      ? 'Could not access browser storage. Check that storage is enabled and try again.'
      : 'Could not reach the telemetry service. Check the connection and try again.')
  }

  if (optional && [404, 405, 422].includes(response.status)) return null
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = body?.detail
    if (path.startsWith('/telemetry/bulk?')
      && ([404, 405].includes(response.status)
        || (Array.isArray(detail) && detail.some(({ loc }) => loc?.join('.') === 'path.id')))) {
      throw new Error('The running telemetry service does not expose bulk delete.')
    }
    const validationMessage = Array.isArray(detail)
      ? detail.map(({ loc, msg }) => `${loc?.at(-1) ?? 'Entry'}: ${msg}`).join(' ')
      : detail
    throw new Error(typeof validationMessage === 'string'
      ? validationMessage
      : `The telemetry service returned an error (HTTP ${response.status}).`)
  }

  if (response.status === 204) return
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    throw new Error('The telemetry service did not return JSON. Check the API URL and proxy settings.')
  }
  return response.json()
}

export const telemetryApi = {
  list: () => request('/telemetry'),
  page: ({ filters, sort, limit, offset, asOfId }, signal) => {
    if (isMock) return Promise.resolve(null)
    const query = new URLSearchParams({
      sort: sort.field, direction: sort.direction, limit, offset, ...filters.period,
    })
    if (asOfId !== null) query.set('asOfId', asOfId)
    if (filters.satellite.trim()) query.set('satellite', filters.satellite.trim())
    for (const id of filters.satelliteIds) query.append('satelliteId', id)
    for (const status of filters.statuses) query.append('status', status)
    return request(`/telemetry/dashboard?${query}`, { signal }, true)
  },
  create: (entry) => request('/telemetry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  }),
  remove: (id) => request(`/telemetry/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  removeBulk: (satelliteId) => {
    const query = new URLSearchParams(satelliteId === null ? { all: 'true' } : { satelliteId })
    return request(`/telemetry/bulk?${query}`, { method: 'DELETE' })
  },
}
