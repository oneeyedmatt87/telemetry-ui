export function readPlotLocation(now = Date.now()) {
  const params = new URLSearchParams(window.location.search)
  const start = params.get('start')
  const end = params.get('end')
  const validRange = start && end && start.endsWith('Z') && end.endsWith('Z')
    && Number.isFinite(Date.parse(start)) && Date.parse(start) < Date.parse(end)
  return {
    view: ['catalog', 'table'].includes(params.get('view')) ? params.get('view') : 'plot',
    start: validRange ? new Date(start).toISOString() : new Date(now - 3600_000).toISOString(),
    end: validRange ? new Date(end).toISOString() : new Date(now).toISOString(),
    selection: [...new Set(params.getAll('series'))].slice(0, 12),
  }
}

export function plotUrl(state) {
  const url = new URL(window.location.href)
  url.searchParams.set('view', state.view)
  url.searchParams.set('start', state.start)
  url.searchParams.set('end', state.end)
  url.searchParams.delete('series')
  for (const series of state.selection) url.searchParams.append('series', series)
  return url
}

export function seriesParams(state) {
  const params = new URLSearchParams({ start: state.start, end: state.end })
  for (const series of state.selection) params.append('selection', series)
  return params
}
