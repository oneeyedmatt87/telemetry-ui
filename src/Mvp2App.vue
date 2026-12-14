<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import SeriesPanel from './components/SeriesPanel.vue'
import SearchableMultiSelect from './components/SearchableMultiSelect.vue'
import ThemeMenu from './components/ThemeMenu.vue'
import { plotUrl, readPlotLocation, seriesParams } from './plotLocation.js'

const base = import.meta.env.VITE_TELEMETRY_API_URL || '/api'
const view = ref(readPlotLocation())
const draftStart = ref('')
const draftEnd = ref('')
const selectionByScid = ref({})
const catalogSearch = ref('')
const tableSearch = ref('')
const tableSort = ref({ field: 'timestamp', direction: 'descending' })
const tablePage = ref(1)
const account = ref(null)
const catalog = ref(null)
const series = ref([])
const username = ref('')
const password = ref('')
const authBusy = ref(true)
const loading = ref(false)
const error = ref('')
const rangeError = ref('')
const shareMessage = ref('')
const shareField = ref(null)
const shareVisible = ref(false)
let pending

function syncDraft() {
  draftStart.value = view.value.start.slice(0, -1)
  draftEnd.value = view.value.end.slice(0, -1)
  selectionByScid.value = view.value.selection.reduce((groups, key) => {
    const [scid, mnemonic] = key.split('/')
    if (!groups[scid]) groups[scid] = []
    groups[scid].push(mnemonic)
    return groups
  }, {})
  rangeError.value = ''
  shareMessage.value = ''
  shareVisible.value = false
}

const selection = computed(() => Object.entries(selectionByScid.value)
  .flatMap(([scid, names]) => names.map((name) => `${scid}/${name}`)))

function navigate(next) {
  window.history.pushState(null, '', plotUrl(next))
  view.value = next
  syncDraft()
}

function restoreLocation() {
  view.value = readPlotLocation()
  syncDraft()
}

const missingSeries = computed(() => view.value.selection.filter((key) => {
  const [scid, mnemonic] = key.split('/')
  return !catalog.value?.spacecraft[scid]?.includes(mnemonic)
}))

const filteredCatalog = computed(() => {
  const needle = catalogSearch.value.trim().toLocaleLowerCase()
  return Object.entries(catalog.value?.spacecraft ?? {}).map(([scid, names]) => ({
    scid,
    names: needle ? names.filter((name) => {
      const definition = catalog.value.mnemonics[name]
      const metadata = definition.kind === 'numeric'
        ? `${definition.unit} ${definition.sample_range?.join(' ') ?? ''}`
        : definition.values.join(' ')
      return `${scid} ${name} ${definition.kind} ${metadata}`.toLocaleLowerCase().includes(needle)
    }) : [],
  }))
})

function mnemonicOptions(names) {
  return names.map((name) => ({ value: name, label: name }))
}

const panels = computed(() => {
  const groups = new Map()
  for (const item of series.value) {
    const key = item.kind === 'numeric' ? 'unit/' + item.unit : item.scid + '/' + item.mnemonic
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        title: item.kind === 'numeric' ? 'Numeric telemetry' : item.scid + ' / ' + item.mnemonic,
        series: [],
      })
    }
    groups.get(key).series.push(item)
  }
  return [...groups.values()]
})

const tableRows = computed(() => {
  const needle = tableSearch.value.trim().toLocaleLowerCase()
  const rows = series.value.flatMap((item) => item.points.map(([timestamp, value]) => ({
    key: `${item.scid}/${item.mnemonic}/${timestamp}`,
    scid: item.scid,
    mnemonic: item.mnemonic,
    timestamp,
    iso: new Date(timestamp).toISOString(),
    value,
    unit: item.unit ?? '',
  }))).filter((row) => !needle
    || `${row.scid} ${row.mnemonic} ${row.value} ${row.unit}`.toLocaleLowerCase().includes(needle))

  const direction = tableSort.value.direction === 'ascending' ? 1 : -1
  rows.sort((left, right) => {
    const a = left[tableSort.value.field]
    const b = right[tableSort.value.field]
    const comparison = typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b))
    return comparison * direction
  })
  return rows
})

const tablePageSize = 50
const tablePageCount = computed(() => Math.max(1, Math.ceil(tableRows.value.length / tablePageSize)))
const pageRows = computed(() => tableRows.value.slice(
  (tablePage.value - 1) * tablePageSize,
  tablePage.value * tablePageSize,
))
const tableTooManyPoints = computed(() => series.value.some((item) => item.tooManyPoints))
const numberLabel = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 7 })

function sortTable(field) {
  tableSort.value = {
    field,
    direction: tableSort.value.field === field && tableSort.value.direction === 'ascending'
      ? 'descending' : 'ascending',
  }
  tablePage.value = 1
}

watch([view, tableSearch], () => { tablePage.value = 1 })
watch(tablePageCount, (count) => { tablePage.value = Math.min(tablePage.value, count) })

async function request(path, options = {}) {
  const headers = new Headers(options.headers)
  if (options.method === 'POST') headers.set('X-Telemetry-Request', '1')
  if (options.body) headers.set('Content-Type', 'application/json')
  const result = await fetch(base + path, { ...options, headers, cache: 'no-store' })
  if (!result.ok) {
    const body = await result.json().catch(() => null)
    const failure = new Error(
      typeof body?.detail === 'string' ? body.detail
        : result.status === 429 ? 'Too many sign-in attempts. Try again in a minute.'
          : 'Request failed (' + result.status + ').',
    )
    failure.status = result.status
    throw failure
  }
  return result.status === 204 ? null : result.json()
}

function forgetAccount() {
  pending?.abort()
  account.value = null
  catalog.value = null
  series.value = []
}

async function loadCatalog() {
  catalog.value = await request('/catalog')
  for (const scid of Object.keys(catalog.value.spacecraft)) {
    if (!selectionByScid.value[scid]) selectionByScid.value[scid] = []
  }
}

async function restoreAccount() {
  try {
    account.value = await request('/auth/session')
    await loadCatalog()
  } catch (failure) {
    forgetAccount()
    if (failure.status !== 401) error.value = failure.message
  } finally {
    authBusy.value = false
  }
}

async function signIn() {
  error.value = ''
  authBusy.value = true
  try {
    account.value = await request('/auth/login', {
      method: 'POST', body: JSON.stringify({ username: username.value, password: password.value }),
    })
    await loadCatalog()
  } catch (failure) {
    forgetAccount()
    error.value = failure.message
  } finally {
    password.value = ''
    authBusy.value = false
  }
}

async function signOut() {
  try {
    await request('/auth/logout', { method: 'POST' })
    forgetAccount()
    error.value = ''
  } catch (failure) {
    error.value = failure.message
  }
}

async function loadPlot() {
  pending?.abort()
  const controller = new AbortController()
  pending = controller
  series.value = []
  loading.value = false
  if (!account.value || !catalog.value || !['plot', 'table'].includes(view.value.view) || !view.value.selection.length) return
  const available = view.value.selection.filter((key) => !missingSeries.value.includes(key))
  if (!available.length) return
  loading.value = true
  error.value = ''
  try {
    const result = await request('/series?' + seriesParams({ ...view.value, selection: available }), {
      signal: controller.signal,
    })
    if (!controller.signal.aborted) series.value = result
  } catch (failure) {
    if (controller.signal.aborted) return
    if (failure.status === 401) forgetAccount()
    error.value = failure.message
  } finally {
    if (pending === controller) loading.value = false
  }
}

function applyPlot() {
  const start = Date.parse(draftStart.value + 'Z')
  const end = Date.parse(draftEnd.value + 'Z')
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
    rangeError.value = 'Enter UTC dates with an end time after the start.'
    return
  }
  const next = { view: view.value.view === 'table' ? 'table' : 'plot', start: new Date(start).toISOString(), end: new Date(end).toISOString(),
    selection: selection.value }
  if (plotUrl(next).href === window.location.href) loadPlot()
  else navigate(next)
}

function useLastHour() {
  const now = Date.now()
  draftStart.value = new Date(now - 3600_000).toISOString().slice(0, -1)
  draftEnd.value = new Date(now).toISOString().slice(0, -1)
}

async function share() {
  try {
    await navigator.clipboard.writeText(plotUrl(view.value).href)
    shareMessage.value = 'Link copied.'
  } catch {
    shareVisible.value = true
    requestAnimationFrame(() => shareField.value?.select())
  }
}

watch([view, catalog], loadPlot)
onMounted(() => {
  syncDraft()
  window.history.replaceState(null, '', plotUrl(view.value))
  window.addEventListener('popstate', restoreLocation)
  restoreAccount()
})
onUnmounted(() => {
  pending?.abort()
  window.removeEventListener('popstate', restoreLocation)
})
</script>

<template>
  <div class="mvp-shell">
    <header class="mvp-header">
      <ThemeMenu />
      <div v-if="account" class="mvp-actions">
        <span>{{ account.username }}</span>
        <button type="button" class="button secondary" @click="signOut">Sign out</button>
      </div>
    </header>

    <main>
      <template v-if="!account || !catalog">
        <form class="mvp-card mvp-login" @submit.prevent="signIn">
          <h1>Sign in</h1>
          <label>Username <input v-model="username" autocomplete="username" required maxlength="64"></label>
          <label>Password <input v-model="password" type="password" autocomplete="current-password" required maxlength="256"></label>
          <p v-if="error" role="alert">{{ error }}</p>
          <button class="button primary" :disabled="authBusy">Sign in</button>
        </form>
      </template>

      <template v-else>
        <nav class="mvp-tabs" aria-label="Telemetry views">
          <a :href="plotUrl({ ...view, view: 'catalog' })" :aria-current="view.view === 'catalog' ? 'page' : undefined"
            @click.prevent="navigate({ ...view, view: 'catalog' })">Catalog</a>
          <a :href="plotUrl({ ...view, view: 'plot' })" :aria-current="view.view === 'plot' ? 'page' : undefined"
            @click.prevent="navigate({ ...view, view: 'plot' })">Plots</a>
          <a :href="plotUrl({ ...view, view: 'table' })" :aria-current="view.view === 'table' ? 'page' : undefined"
            @click.prevent="navigate({ ...view, view: 'table' })">Table</a>
        </nav>
        <p v-if="error" role="alert" class="mvp-error">{{ error }}</p>

        <section v-if="view.view === 'catalog'" class="mvp-card">
          <h1>Telemetry catalog</h1>
          <label class="catalog-search">Filter catalog
            <input v-model="catalogSearch" type="search" placeholder="Type a mnemonic, unit, or value…" autocomplete="off">
          </label>
          <p v-if="!catalogSearch.trim()" class="catalog-result-count">Type to display matching mnemonics.</p>
          <p v-else class="catalog-result-count" aria-live="polite">
            {{ filteredCatalog.reduce((total, item) => total + item.names.length, 0) }} matching series
          </p>
          <template v-for="{ names, scid } in filteredCatalog" :key="scid">
            <div v-if="names.length">
              <h2>{{ scid }}</h2>
              <ul>
                <li v-for="name in names" :key="name">
                  {{ name }} · {{ catalog.mnemonics[name].unit ?? catalog.mnemonics[name].values.join(', ') }}
                </li>
              </ul>
            </div>
          </template>
        </section>

        <template v-else>
          <div class="mvp-title">
            <h1>{{ view.view === 'table' ? 'Telemetry table' : 'Telemetry plots' }}</h1>
            <div class="mvp-actions">
              <button type="button" class="button secondary" @click="share">Copy plot link</button>
              <span v-if="shareMessage" role="status">{{ shareMessage }}</span>
            </div>
          </div>
          <label v-if="shareVisible" class="mvp-share">Plot link
            <input ref="shareField" :value="plotUrl(view).href" readonly>
          </label>
          <form class="mvp-card mvp-filters" @submit.prevent="applyPlot">
            <fieldset>
              <legend>Shared time range (UTC)</legend>
              <div class="mvp-actions">
                <label>Start <input v-model="draftStart" type="datetime-local" step="0.001" required></label>
                <label>End <input v-model="draftEnd" type="datetime-local" step="0.001" required></label>
                <button type="button" class="button secondary" @click="useLastHour">Last hour</button>
              </div>
            </fieldset>
            <fieldset>
              <legend>Series ({{ selection.length }} / 12)</legend>
              <div class="mvp-series">
                <div v-for="(names, scid) in catalog.spacecraft" :key="scid" class="satellite-picker-row">
                  <SearchableMultiSelect
                    v-model="selectionByScid[scid]" :label="scid" :options="mnemonicOptions(names)"
                    :max-selections="12" :total-selected="selection.length"
                  />
                </div>
                <button class="button primary apply-view-button">Apply view</button>
              </div>
            </fieldset>
            <p v-if="rangeError" role="alert">{{ rangeError }}</p>
          </form>
          <p v-if="missingSeries.length" role="status">Unavailable series: {{ missingSeries.join(', ') }}</p>
          <template v-if="view.view === 'plot'">
            <p v-if="loading" role="status">Loading telemetry…</p>
            <p v-else-if="!view.selection.length">Select one or more series, then apply the view.</p>
            <SeriesPanel v-for="panel in panels" :key="panel.key" :title="panel.title" :series="panel.series"
              :start="Date.parse(view.start)" :end="Date.parse(view.end)" />
          </template>
          <section v-else class="mvp-card mvp-table-view" aria-labelledby="table-heading" :aria-busy="loading">
            <div class="mvp-table-tools">
              <h2 id="table-heading">Telemetry readings</h2>
              <label>Filter rows
                <input v-model="tableSearch" type="search" placeholder="SCID, mnemonic, value, or unit" autocomplete="off">
              </label>
            </div>
            <p v-if="loading" role="status">Loading telemetry…</p>
            <p v-else-if="tableTooManyPoints" role="status">This selection has too many readings for one query. Choose a shorter time range.</p>
            <p v-else-if="!view.selection.length">Select one or more series, then apply the view.</p>
            <div v-else-if="pageRows.length" class="mvp-reading-table-scroll" role="region" aria-label="Telemetry readings table">
              <table class="mvp-reading-table">
                <thead>
                  <tr>
                    <th scope="col" :aria-sort="tableSort.field === 'scid' ? tableSort.direction : 'none'">
                      <button type="button" @click="sortTable('scid')">SCID</button>
                    </th>
                    <th scope="col" :aria-sort="tableSort.field === 'mnemonic' ? tableSort.direction : 'none'">
                      <button type="button" @click="sortTable('mnemonic')">Mnemonic</button>
                    </th>
                    <th scope="col" :aria-sort="tableSort.field === 'timestamp' ? tableSort.direction : 'none'">
                      <button type="button" @click="sortTable('timestamp')">Timestamp (UTC)</button>
                    </th>
                    <th scope="col" :aria-sort="tableSort.field === 'value' ? tableSort.direction : 'none'">
                      <button type="button" @click="sortTable('value')">Value</button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in pageRows" :key="row.key">
                    <td>{{ row.scid }}</td>
                    <td>{{ row.mnemonic }}</td>
                    <td><time :datetime="row.iso">{{ row.iso }}</time></td>
                    <td>{{ typeof row.value === 'number' ? numberLabel.format(row.value) : row.value }}<template v-if="row.unit"> {{ row.unit }}</template></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p v-else>No matching telemetry readings in this time range.</p>
            <footer v-if="tableRows.length && !tableTooManyPoints" class="mvp-table-footer">
              <span>Showing {{ (tablePage - 1) * tablePageSize + 1 }}–{{ Math.min(tablePage * tablePageSize, tableRows.length) }} of {{ tableRows.length }} readings</span>
              <div class="mvp-actions">
                <button type="button" class="button secondary" :disabled="tablePage <= 1" @click="tablePage--">Previous</button>
                <span>Page {{ tablePage }} of {{ tablePageCount }}</span>
                <button type="button" class="button secondary" :disabled="tablePage >= tablePageCount" @click="tablePage++">Next</button>
              </div>
            </footer>
          </section>
        </template>
      </template>
    </main>
  </div>
</template>

<style scoped>
.mvp-shell { max-width: 1280px; padding: 24px clamp(16px, 4vw, 48px) 60px; margin: auto; }
.mvp-header, .mvp-title, .mvp-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; }
.mvp-header, .mvp-title { justify-content: space-between; }
.mvp-header { margin-bottom: 24px; }
.mvp-title { margin: 20px 0 12px; }
.mvp-tabs { display: flex; gap: 20px; border-bottom: 1px solid var(--border); }
.mvp-tabs a { display: block; color: inherit; padding: 10px 4px; text-decoration: none; }
.mvp-tabs a[aria-current] { border-bottom: 3px solid var(--primary); font-weight: 700; }
.mvp-card { display: grid; gap: 16px; border: 1px solid var(--border); border-radius: 12px; padding: 20px; margin-block: 12px; }
.mvp-login { max-width: 420px; margin: 8vh auto; }
.mvp-card h2 { font-size: .95rem; margin: 6px 0; }
.mvp-card fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
.mvp-card legend { font-weight: 650; margin-bottom: 8px; }
.mvp-card label, .mvp-share { display: grid; gap: 4px; }
.mvp-card input:not([type=checkbox]), .mvp-share input { min-width: 0; padding: 8px; }
.mvp-series { display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: start; gap: 12px 20px; }
.satellite-picker-row { min-width: 0; }
.apply-view-button { min-height: 42px; }
.mvp-table-view { overflow: hidden; }
.mvp-table-tools, .mvp-table-footer { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; }
.mvp-table-tools h2 { margin: 0; }
.mvp-table-tools label { min-width: min(100%, 320px); }
.mvp-reading-table-scroll { overflow-x: auto; }
.mvp-reading-table { width: 100%; border-collapse: collapse; font-size: .9rem; }
.mvp-reading-table th, .mvp-reading-table td { padding: 10px 12px; border-bottom: 1px solid var(--border); text-align: left; white-space: nowrap; }
.mvp-reading-table th button { padding: 0; border: 0; background: transparent; color: inherit; font: inherit; font-weight: 650; cursor: pointer; }
.mvp-reading-table tbody tr:hover { background: color-mix(in srgb, var(--primary) 7%, transparent); }
.mvp-table-footer { padding-top: 8px; color: var(--muted); }
.catalog-search { max-width: 520px; }
.catalog-result-count { margin: -8px 0; color: var(--muted); font-size: .9rem; }
.mnemonic-picker { position: relative; width: min(100%, 360px); }
.mnemonic-picker-trigger {
  width: 100%; min-height: 42px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 8px 11px; border: 1px solid var(--border); border-radius: 8px;
  background: var(--control); color: inherit; text-align: left; cursor: pointer;
}
.mnemonic-picker-trigger:focus-visible, .mnemonic-picker-menu input:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.mnemonic-picker-menu {
  position: absolute; z-index: 5; inset: calc(100% + 5px) 0 auto; padding: 8px;
  border: 1px solid var(--border); border-radius: 9px; background: var(--control);
  box-shadow: 0 10px 26px #090b1340;
}
.mnemonic-picker-menu > input { width: 100%; min-height: 38px; margin-bottom: 7px; }
.mnemonic-picker-options { max-height: 280px; overflow-y: auto; overscroll-behavior: contain; }
.mnemonic-picker-options label {
  display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 5px 7px; border-radius: 5px;
  cursor: pointer; overflow-wrap: anywhere;
}
.mnemonic-picker-options label:hover { background: color-mix(in srgb, var(--primary) 12%, transparent); }
.mnemonic-picker-options input { flex: none; accent-color: var(--primary); }
.mnemonic-picker-options p { padding: 8px; color: var(--muted); }
.mvp-filters > button { justify-self: start; }
.mvp-error { margin-block: 12px; }
@media (max-width: 620px) {
  .mvp-series { grid-template-columns: minmax(0, 1fr); }
  .apply-view-button { justify-self: start; }
}
</style>
