export const standardStatuses = ['healthy', 'warning', 'critical']
export const defaultTimeSpan = '7d'
export const timeSpans = [
  { value: '15m', label: 'Past 15 minutes', minutes: 15 },
  { value: '1h', label: 'Past hour', minutes: 60 },
  { value: '6h', label: 'Past 6 hours', minutes: 6 * 60 },
  { value: '24h', label: 'Past 24 hours', minutes: 24 * 60 },
  { value: '7d', label: 'Past 7 days', minutes: 7 * 24 * 60 },
  { value: '30d', label: 'Past 30 days', minutes: 30 * 24 * 60 },
  { value: '90d', label: 'Past 90 days', minutes: 90 * 24 * 60 },
]

export function statusLabel(status) {
  return status.charAt(0).toUpperCase() + status.slice(1)
}

export function statusTone(status) {
  const normalized = status.toLowerCase()
  return standardStatuses.includes(normalized) ? normalized : 'neutral'
}

export function utcInputValue(time = Date.now()) {
  return new Date(time).toISOString().slice(0, 19)
}

function parseUtcInput(value) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(value)) return null
  const date = new Date(value + 'Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, value.length) === value ? date : null
}

export function recentTimeRange(span = defaultTimeSpan, now = Date.now()) {
  const { minutes } = timeSpans.find(({ value }) => value === span)
  return { start: utcInputValue(now - minutes * 60_000), end: utcInputValue(now) }
}

export function validateTimeRange(range) {
  const start = parseUtcInput(range.start)
  const end = parseUtcInput(range.end)

  if (!start || !end) return { error: 'Enter a valid UTC start and stop time.' }
  if (start > end) return { error: 'Start time must be on or before stop time.' }
  return {
    period: {
      start: start.toISOString(),
      // Include fractional timestamps within the last second visible in the picker.
      end: end.toISOString().replace(/\.\d{3}Z$/, '.999999Z'),
    },
  }
}

export function validateEntry(fields) {
  const errors = {}
  const satelliteId = fields.satelliteId.trim()
  const status = fields.status.trim()
  const altitude = Number(fields.altitude)
  const velocity = Number(fields.velocity)
  const timestamp = parseUtcInput(fields.timestamp)

  if (!satelliteId) errors.satelliteId = 'Enter a satellite ID.'
  if (!timestamp) errors.timestamp = 'Enter a valid UTC date and time.'
  if (!Number.isFinite(altitude) || altitude <= 0) errors.altitude = 'Enter an altitude greater than zero.'
  if (!Number.isFinite(velocity) || velocity <= 0) errors.velocity = 'Enter a velocity greater than zero.'
  if (!status) errors.status = 'Choose a health status.'

  if (Object.keys(errors).length) return { errors }
  return { errors, entry: { satelliteId, timestamp: timestamp.toISOString(), altitude, velocity, status } }
}

export function visibleEntries(entries, filters, sort) {
  const satellite = filters.satellite.trim().toLowerCase()
  const satelliteIds = new Set(filters.satelliteIds)
  const statuses = new Set(filters.statuses)
  const start = Date.parse(filters.period.start)
  const end = Date.parse(filters.period.end)
  const filtered = entries.filter((entry) => {
    if (!entry.satelliteId.toLowerCase().includes(satellite)
      || (satelliteIds.size && !satelliteIds.has(entry.satelliteId))
      || (statuses.size && !statuses.has(entry.status.toLowerCase()))) return false
    const time = Date.parse(entry.timestamp)
    return start <= time && time <= end
  })
  const direction = sort.direction === 'ascending' ? 1 : -1
  return filtered.sort((first, second) => {
    if (sort.field === 'timestamp') {
      return direction * (Date.parse(first.timestamp) - Date.parse(second.timestamp))
    }
    return direction * (first[sort.field] - second[sort.field])
  })
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
})
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
  hourCycle: 'h23', timeZone: 'UTC',
})
const numberFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 21 })

export function formatTimestamp(timestamp) {
  const date = new Date(timestamp)
  return { date: dateFormat.format(date), time: timeFormat.format(date) }
}

export function formatNumber(value) {
  if (value < 0.0001 || value >= 1e9) return value.toExponential()
  return numberFormat.format(value)
}
