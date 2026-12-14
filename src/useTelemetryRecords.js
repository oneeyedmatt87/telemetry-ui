import { computed, nextTick, onUnmounted, reactive, ref, shallowRef, watch } from 'vue'
import { telemetryApi } from './api.js'
import { defaultTimeSpan, recentTimeRange, statusLabel, validateTimeRange, visibleEntries } from './telemetry.js'

const pageSize = 50

export function useTelemetryRecords() {
  const entries = shallowRef([])
  const serverPage = shallowRef(null)
  const offset = ref(0)
  const range = reactive(recentTimeRange())
  const timeSpan = ref(defaultTimeSpan)
  const rangeEdited = computed(() => timeSpan.value !== defaultTimeSpan)
  const rangeError = ref('')
  const filters = reactive({
    satellite: '', satelliteIds: [], statuses: [], period: validateTimeRange(range).period,
  })
  const sort = reactive({ field: 'timestamp', direction: 'descending' })
  const loading = ref(true)
  const loaded = ref(false)
  const loadError = ref('')
  let local = false
  let controller
  let filterTimer
  let lastLoadOptions

  const filtered = computed(() =>
    Boolean(filters.satellite.trim() || filters.satelliteIds.length || filters.statuses.length),
  )
  const localMatches = computed(() => visibleEntries(entries.value, filters, sort))
  const matched = computed(() => serverPage.value?.matched ?? localMatches.value.length)
  const total = computed(() => serverPage.value?.total ?? entries.value.length)
  const pageCount = computed(() => Math.max(1, Math.ceil(matched.value / pageSize)))
  const pageNumber = computed(() => 1 + Math.min(pageCount.value - 1, Math.floor(offset.value / pageSize)))
  const pageOffset = computed(() => (pageNumber.value - 1) * pageSize)
  const displayed = computed(() => {
    if (serverPage.value) return serverPage.value.records
    const start = pageOffset.value
    return localMatches.value.slice(start, start + pageSize)
  })
  const firstDisplayed = computed(() => displayed.value.length ? pageOffset.value + 1 : 0)
  const lastDisplayed = computed(() => displayed.value.length ? pageOffset.value + displayed.value.length : 0)
  const availableSatelliteIds = computed(() => serverPage.value?.satelliteIds
    ?? [...new Set(entries.value.map((entry) => entry.satelliteId))])
  const satelliteOptions = computed(() => [
    ...new Set([...availableSatelliteIds.value, ...filters.satelliteIds]),
  ].sort((first, second) => first.localeCompare(second)).map((value) => ({ value, label: value })))
  const statusOptions = computed(() => [
    ...new Set([...(serverPage.value?.statuses ?? entries.value.map((entry) => entry.status.toLowerCase())),
      ...filters.statuses]),
  ].sort((first, second) => first.localeCompare(second)).map((value) => ({ value, label: statusLabel(value) })))

  function cancelLoad() {
    clearTimeout(filterTimer)
    controller?.abort()
  }

  async function loadEntries(options = {}) {
    const { refresh = false, targetOffset = offset.value } = options
    lastLoadOptions = { refresh, targetOffset }
    cancelLoad()
    const pending = new AbortController()
    controller = pending
    loading.value = true
    loadError.value = ''
    try {
      const page = local ? null : await telemetryApi.page({
        filters, sort, limit: pageSize, offset: targetOffset,
        asOfId: refresh ? null : (serverPage.value?.asOfId ?? null),
      }, pending.signal)
      if (pending.signal.aborted) return
      if (page) {
        if (!Array.isArray(page.records)) throw new Error('The telemetry service did not return a valid page.')
        serverPage.value = page
        offset.value = page.offset
      } else {
        if (serverPage.value) throw new Error('The telemetry service did not return a page.')
        const result = await telemetryApi.list()
        if (pending.signal.aborted) return
        if (!Array.isArray(result)) throw new Error('The telemetry service did not return a list of entries.')
        local = true
        entries.value = result
      }
      loaded.value = true
    } catch (error) {
      if (!pending.signal.aborted) loadError.value = error.message
    } finally {
      if (!pending.signal.aborted) loading.value = false
    }
  }

  function changePage(number) {
    const targetOffset = (number - 1) * pageSize
    if (local) offset.value = targetOffset
    else return loadEntries({ targetOffset })
  }

  function retryLoad() {
    return loadEntries(lastLoadOptions)
  }

  function applyTimeRange() {
    const { period, error } = validateTimeRange(range)
    rangeError.value = error ?? ''
    if (period && (period.start !== filters.period.start || period.end !== filters.period.end)) {
      filters.period = period
    }
  }

  function setTimeRange(nextRange) {
    Object.assign(range, nextRange)
    timeSpan.value = 'custom'
    applyTimeRange()
  }

  function editTimeRange(field, value) {
    setTimeRange({ [field]: value })
  }

  function selectTimeSpan(span) {
    timeSpan.value = span
    if (span !== 'custom') return refreshEntries()
  }

  async function refreshEntries({ reload = true } = {}) {
    if (timeSpan.value !== 'custom') {
      Object.assign(range, recentTimeRange(timeSpan.value))
      applyTimeRange()
      await nextTick()
    }
    if (reload) await loadEntries({ refresh: true, targetOffset: 0 })
  }

  function resetTimeRange() {
    return selectTimeSpan(defaultTimeSpan)
  }

  watch([
    () => filters.satellite, () => filters.period, () => filters.satelliteIds, () => filters.statuses,
    () => sort.field, () => sort.direction,
  ], ([search, period], [previousSearch, previousPeriod]) => {
    if (local) {
      offset.value = 0
      return
    }
    cancelLoad()
    loading.value = true
    const debounce = search !== previousSearch || period !== previousPeriod
    filterTimer = setTimeout(() => loadEntries({ targetOffset: 0 }), debounce ? 180 : 0)
  })

  onUnmounted(cancelLoad)

  return {
    entries, serverPage, filters, sort, availableSatelliteIds, satelliteOptions, statusOptions,
    loading, loaded, loadError, filtered, displayed, firstDisplayed, lastDisplayed, matched, total,
    pageNumber, pageCount, loadEntries, retryLoad, changePage,
    range, timeSpan, rangeEdited, rangeError, editTimeRange, setTimeRange, selectTimeSpan, refreshEntries, resetTimeRange,
  }
}
