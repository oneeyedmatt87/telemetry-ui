<script setup>
import { computed } from 'vue'
import { ArrowDown, ArrowDownUp, ArrowUp, Satellite, Trash2 } from '@lucide/vue'
import { formatNumber, formatTimestamp, statusLabel, statusTone } from '../telemetry.js'

const props = defineProps({
  entries: { type: Array, required: true },
  sort: { type: Object, required: true },
  busy: Boolean,
})
const emit = defineEmits(['sort', 'remove'])
const rows = computed(() => props.entries.map((entry) => ({
  ...entry, utc: formatTimestamp(entry.timestamp),
})))

const sortableColumns = [
  { field: 'timestamp', label: 'Timestamp', unit: 'UTC' },
  { field: 'altitude', label: 'Altitude', unit: 'km' },
  { field: 'velocity', label: 'Velocity', unit: 'km/s' },
]
</script>

<template>
  <div class="compact-sort" role="group" aria-label="Sort telemetry">
    <span>Sort by</span>
    <button
      v-for="column in sortableColumns" :key="column.field" type="button" class="sort-button"
      :aria-pressed="sort.field === column.field"
      :aria-label="sort.field === column.field ? `${column.label}, ${sort.direction}` : column.label"
      @click="emit('sort', column.field)"
    >
      {{ column.label }}
      <ArrowUp v-if="sort.field === column.field && sort.direction === 'ascending'" :size="13" />
      <ArrowDown v-else-if="sort.field === column.field" :size="13" />
    </button>
  </div>
  <div class="table-scroll" role="region" aria-label="Telemetry table">
    <table role="table" aria-label="Telemetry records">
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Satellite ID</th>
          <th
            v-for="column in sortableColumns" :key="column.field" scope="col" role="columnheader"
            :aria-sort="sort.field === column.field ? sort.direction : undefined"
            :aria-label="`${column.label} (${column.unit})`"
          >
            <button type="button" class="sort-button" @click="emit('sort', column.field)">
              {{ column.label }} <span class="column-unit">{{ column.unit }}</span>
              <ArrowUp v-if="sort.field === column.field && sort.direction === 'ascending'" :size="14" class="sort-active" />
              <ArrowDown v-else-if="sort.field === column.field" :size="14" class="sort-active" />
              <ArrowDownUp v-else :size="13" />
            </button>
          </th>
          <th scope="col" role="columnheader">Health status</th>
          <th scope="col" role="columnheader" class="actions-cell"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <tr v-for="entry in rows" :key="entry.id" role="row">
          <th scope="row" role="rowheader">
            <span class="satellite-id"><Satellite :size="15" aria-hidden="true" /><span>{{ entry.satelliteId }}</span></span>
          </th>
          <td class="timestamp-cell" role="cell">
            <span class="compact-label" aria-hidden="true">Timestamp · UTC</span>
            <time :datetime="entry.timestamp" class="timestamp">
              {{ entry.utc.date }} <span>{{ entry.utc.time }}</span>
            </time>
          </td>
          <td class="numeric altitude-cell" role="cell">
            <span class="compact-label" aria-hidden="true">Altitude · km</span>{{ formatNumber(entry.altitude) }}
          </td>
          <td class="numeric velocity-cell" role="cell">
            <span class="compact-label" aria-hidden="true">Velocity · km/s</span>{{ formatNumber(entry.velocity) }}
          </td>
          <td class="status-cell" role="cell"><span class="status-pill" :class="statusTone(entry.status)"><i />{{ statusLabel(entry.status) }}</span></td>
          <td class="actions-cell" role="cell">
            <button
              type="button" class="icon-button delete-button"
              :aria-label="`Delete telemetry for ${entry.satelliteId} on ${entry.utc.date} at ${entry.utc.time} UTC`"
              :disabled="busy" @click="emit('remove', entry)"
            ><Trash2 :size="16" aria-hidden="true" /></button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
