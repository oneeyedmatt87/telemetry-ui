<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import {
  AlertCircle, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Database, ListFilter, LoaderCircle,
  Plus, RefreshCw, Search, Trash2, X,
} from '@lucide/vue'
import TelemetryForm from './components/TelemetryForm.vue'
import TelemetryTable from './components/TelemetryTable.vue'
import MultiSelectFilter from './components/MultiSelectFilter.vue'
import TimeRangeFilter from './components/TimeRangeFilter.vue'
import ThemeMenu from './components/ThemeMenu.vue'
import BulkDelete from './components/BulkDelete.vue'
import { isMock, telemetryApi } from './api.js'
import { formatTimestamp, visibleEntries } from './telemetry.js'
import { useTelemetryRecords } from './useTelemetryRecords.js'

const {
  entries, serverPage, filters, sort, availableSatelliteIds, satelliteOptions, statusOptions,
  loading, loaded, loadError, filtered, displayed, firstDisplayed, lastDisplayed, matched, total,
  pageNumber, pageCount, loadEntries, retryLoad, changePage,
  range, timeSpan, rangeEdited, rangeError, editTimeRange, setTimeRange, selectTimeSpan, refreshEntries, resetTimeRange,
} = useTelemetryRecords()
const notice = ref('')
const dialog = ref(null)
const activeDialog = ref('')
const deleteTarget = ref(null)
const mutationError = ref('')
const saving = ref(false)
const addButton = ref(null)
const tableHeading = ref(null)
const pageInput = ref(pageNumber.value)
const countFormat = new Intl.NumberFormat('en-US')

watch([pageNumber, pageCount], ([number]) => { pageInput.value = number })

async function jumpToPage() {
  const number = pageInput.value
  if (loading.value || saving.value || !Number.isInteger(number) || number < 1 || number > pageCount.value) return
  if (number !== pageNumber.value) await changePage(number)
  pageInput.value = pageNumber.value
}

function clearFilters() {
  filters.satellite = ''
  filters.satelliteIds = []
  filters.statuses = []
  if (rangeEdited.value) resetTimeRange()
}

function sortBy(field) {
  const sameField = sort.field === field
  sort.direction = sameField && sort.direction === 'ascending' ? 'descending' : 'ascending'
  sort.field = field
}

async function openDialog(mode, entry = null) {
  activeDialog.value = mode
  deleteTarget.value = entry
  mutationError.value = ''
  notice.value = ''
  await nextTick()
  dialog.value.showModal()
}

function hideDialog() {
  dialog.value.close()
  activeDialog.value = ''
  deleteTarget.value = null
}

function closeDialog() {
  if (!saving.value) hideDialog()
}

function cancelDialog(event) {
  event.preventDefault()
  closeDialog()
}

async function saveEntry(payload) {
  if (saving.value) return
  saving.value = true
  mutationError.value = ''
  try {
    const created = await telemetryApi.create(payload)
    hideDialog()
    if (!serverPage.value) entries.value = [...entries.value, created]
    await refreshEntries({ reload: Boolean(serverPage.value) })
    notice.value = visibleEntries([created], filters, sort).length
      ? `Telemetry entry added for ${created.satelliteId}.`
      : `Telemetry entry added for ${created.satelliteId}. Adjust the filters to view it.`
  } catch (error) {
    mutationError.value = error.message
    return
  } finally {
    saving.value = false
  }
  await nextTick()
  addButton.value?.focus()
}

async function deleteEntry() {
  if (saving.value) return
  saving.value = true
  mutationError.value = ''
  const target = deleteTarget.value
  try {
    await telemetryApi.remove(target.id)
    hideDialog()
    if (serverPage.value) await loadEntries()
    else entries.value = entries.value.filter((entry) => entry.id !== target.id)
    notice.value = `Telemetry entry deleted for ${target.satelliteId}.`
    await nextTick()
    tableHeading.value?.focus()
  } catch (error) {
    mutationError.value = error.message
  } finally {
    saving.value = false
  }
}

async function bulkDeleted({ all, satelliteIds, deleted }) {
  if (serverPage.value) await refreshEntries()
  else {
    const removedIds = new Set(satelliteIds)
    entries.value = all ? [] : entries.value.filter((entry) => !removedIds.has(entry.satelliteId))
  }
  notice.value = `Deleted ${deleted} telemetry ${deleted === 1 ? 'record' : 'records'}.`
}

onMounted(loadEntries)
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <ThemeMenu />
      <span class="source-pill"><i />{{ isMock ? 'Mock data' : 'Telemetry API' }}</span>
    </div>
  </header>

  <main class="workspace">
    <section class="page-heading" aria-labelledby="page-title">
      <div>
        <h1 id="page-title">Satellite Telemetry</h1>
        <p>Review, filter, and manage satellite telemetry records.</p>
      </div>
      <button
        ref="addButton" class="button primary add-button" type="button" :disabled="loading || !loaded || saving"
        @click="openDialog('add')"
      ><Plus :size="18" aria-hidden="true" /> Add entry</button>
    </section>

    <section class="records-panel" aria-labelledby="records-heading" :aria-busy="loading">
      <div class="panel-heading">
        <div class="panel-title">
          <span class="panel-icon"><Database :size="18" aria-hidden="true" /></span>
          <h2 id="records-heading" ref="tableHeading" tabindex="-1">Telemetry records</h2>
        </div>
        <div class="panel-actions">
          <button type="button" class="button secondary refresh-button" :disabled="loading || saving"
            @click="refreshEntries()">
            <RefreshCw :size="15" aria-hidden="true" :class="{ spinner: loading }" /> Refresh
          </button>
          <BulkDelete :satellite-ids="availableSatelliteIds" :disabled="loading || saving || !total"
            @opened="notice = ''" @deleted="bulkDeleted" />
        </div>
      </div>

      <div class="filter-bar">
        <div class="form-field satellite-filter">
          <label for="satellite-filter">Search satellite ID</label>
          <div class="input-icon">
            <Search :size="16" aria-hidden="true" />
            <input id="satellite-filter" v-model="filters.satellite" type="search" placeholder="Search ID" />
          </div>
        </div>
        <MultiSelectFilter
          class="id-filter" v-model="filters.satelliteIds" label="Satellite IDs"
          placeholder="All satellites" :options="satelliteOptions"
        />
        <MultiSelectFilter
          class="status-filter" v-model="filters.statuses" label="Health statuses"
          placeholder="All statuses" :options="statusOptions"
        />
        <button v-if="filtered || rangeEdited" type="button" class="button plain clear-button" @click="clearFilters">
          <X :size="15" aria-hidden="true" /> Clear filters
        </button>
        <TimeRangeFilter :range="range" :span="timeSpan" :error="rangeError"
          @edit="editTimeRange" @span="selectTimeSpan" @range="setTimeRange" />
      </div>

      <div v-if="loadError" class="load-error" role="alert">
        <AlertCircle :size="19" />
        <span>{{ loadError }}</span>
        <button type="button" class="button secondary" @click="retryLoad">Retry</button>
      </div>
      <div v-if="loading && !loaded" class="empty-state" role="status">
        <LoaderCircle :size="25" class="spinner" /> <p>Loading telemetry…</p>
      </div>
      <template v-else-if="loaded">
        <TelemetryTable v-if="displayed.length" :entries="displayed" :sort="sort" :busy="loading || saving"
          @sort="sortBy" @remove="openDialog('delete', $event)" />
        <div v-else class="empty-state">
          <ListFilter v-if="total > 0" :size="25" />
          <Database v-else :size="25" />
          <p>{{ total > 0 ? 'No matching telemetry records' : 'No telemetry records yet' }}</p>
          <span>{{ total > 0 ? 'Try a different time range, satellite ID, or health status.' : 'Use Add entry to create the first record.' }}</span>
        </div>
        <div class="panel-footer">
          <span class="display-range" aria-live="polite">
            Showing {{ countFormat.format(firstDisplayed) }}<template v-if="firstDisplayed !== lastDisplayed">–{{ countFormat.format(lastDisplayed) }}</template>
            of {{ countFormat.format(matched) }} {{ matched === 1 ? 'record' : 'records' }}
          </span>
          <nav v-if="pageCount > 1" class="pagination" aria-label="Telemetry pages">
            <div class="page-arrows">
              <button type="button" class="icon-button" aria-label="First page" :disabled="pageNumber === 1 || loading || saving"
                @click="changePage(1)"><ChevronsLeft :size="17" aria-hidden="true" /></button>
              <button type="button" class="icon-button" aria-label="Previous page" :disabled="pageNumber === 1 || loading || saving"
                @click="changePage(pageNumber - 1)"><ChevronLeft :size="17" aria-hidden="true" /></button>
              <button type="button" class="icon-button" aria-label="Next page" :disabled="pageNumber === pageCount || loading || saving"
                @click="changePage(pageNumber + 1)"><ChevronRight :size="17" aria-hidden="true" /></button>
              <button type="button" class="icon-button" aria-label="Last page" :disabled="pageNumber === pageCount || loading || saving"
                @click="changePage(pageCount)"><ChevronsRight :size="17" aria-hidden="true" /></button>
            </div>
            <span class="sr-only" aria-live="polite">Page {{ pageNumber }} of {{ pageCount }}</span>
            <form class="page-jump" @submit.prevent="jumpToPage">
              <label for="page-number">Page</label>
              <input id="page-number" v-model.number="pageInput" type="number" inputmode="numeric" min="1"
                :max="pageCount" step="1" required aria-describedby="page-limit" :disabled="loading || saving" />
              <span id="page-limit">of {{ countFormat.format(pageCount) }}</span>
              <button type="submit" class="button secondary" :disabled="loading || saving">Go</button>
            </form>
          </nav>
        </div>
      </template>
    </section>

    <div class="notice-region" role="status">
      <p v-if="notice" class="notice">{{ notice }}</p>
    </div>

    <dialog ref="dialog" aria-labelledby="dialog-title" @cancel="cancelDialog">
      <div class="dialog-heading">
        <h2 id="dialog-title">{{ activeDialog === 'delete' ? 'Delete telemetry entry?' : 'Add telemetry entry' }}</h2>
        <button type="button" class="icon-button" aria-label="Close dialog" :disabled="saving" @click="closeDialog">
          <X :size="18" aria-hidden="true" />
        </button>
      </div>
      <TelemetryForm v-if="activeDialog === 'add'" :saving="saving" :request-error="mutationError"
        @cancel="closeDialog" @save="saveEntry" />
      <div v-else-if="activeDialog === 'delete'" class="delete-dialog">
        <p>
          Remove the <strong>{{ deleteTarget.satelliteId }}</strong> record from
          {{ formatTimestamp(deleteTarget.timestamp).date }} at {{ formatTimestamp(deleteTarget.timestamp).time }} UTC.
        </p>
        <p v-if="mutationError" class="field-error" role="alert">{{ mutationError }}</p>
        <div class="dialog-actions">
          <button type="button" class="button secondary" :disabled="saving" autofocus @click="closeDialog">Cancel</button>
          <button type="button" class="button danger" :disabled="saving" @click="deleteEntry">
            <component :is="saving ? LoaderCircle : Trash2" :size="16" :class="{ spinner: saving }" />
            {{ saving ? 'Deleting…' : 'Delete entry' }}
          </button>
        </div>
      </div>
    </dialog>
  </main>
</template>
