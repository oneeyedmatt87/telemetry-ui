<script setup>
import { ref } from 'vue'
import { CalendarRange } from '@lucide/vue'
import { timeSpans } from '../telemetry.js'
import TimeSpanPicker from './TimeSpanPicker.vue'

defineProps({
  range: { type: Object, required: true },
  span: { type: String, required: true },
  error: { type: String, default: '' },
})
const emit = defineEmits(['edit', 'span', 'range'])
const pickerMode = ref('')
const pickerButton = ref(null)
const startButton = ref(null)
const stopButton = ref(null)
const pickerButtons = { start: startButton, end: stopButton, range: pickerButton }

function togglePicker(mode) {
  pickerMode.value = pickerMode.value === mode ? '' : mode
}

function closePicker() {
  pickerButtons[pickerMode.value]?.value?.focus()
  pickerMode.value = ''
}

function selectRange(range) {
  emit('range', range)
  closePicker()
}
</script>

<template>
  <div class="time-range-filter">
    <span id="time-range-label" class="filter-label">Time range (UTC)</span>
    <div class="time-range-fields" role="group" aria-labelledby="time-range-label">
      <div class="form-field">
        <label for="time-span">Span</label>
        <select id="time-span" :value="span" @change="emit('span', $event.target.value)">
          <option v-for="option in timeSpans" :key="option.value" :value="option.value">{{ option.label }}</option>
          <option value="custom">Custom range</option>
        </select>
      </div>
      <div class="form-field">
        <label for="time-start">Start</label>
        <div class="themed-datetime">
          <input
            id="time-start" type="datetime-local" step="1" required :value="range.start"
            :aria-invalid="Boolean(error)" :aria-describedby="error ? 'time-range-error' : undefined"
            @input="emit('edit', 'start', $event.target.value)"
          />
          <button ref="startButton" class="icon-button" type="button" aria-label="Open Start calendar"
            :aria-expanded="pickerMode === 'start'"
            :aria-controls="pickerMode === 'start' ? 'inline-time-span-picker' : undefined" @click="togglePicker('start')">
            <CalendarRange :size="16" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div class="form-field">
        <label for="time-end">Stop</label>
        <div class="themed-datetime">
          <input
            id="time-end" type="datetime-local" step="1" required :value="range.end"
            :aria-invalid="Boolean(error)" :aria-describedby="error ? 'time-range-error' : undefined"
            @input="emit('edit', 'end', $event.target.value)"
          />
          <button ref="stopButton" class="icon-button" type="button" aria-label="Open Stop calendar"
            :aria-expanded="pickerMode === 'end'"
            :aria-controls="pickerMode === 'end' ? 'inline-time-span-picker' : undefined" @click="togglePicker('end')">
            <CalendarRange :size="16" aria-hidden="true" />
          </button>
        </div>
      </div>
      <button
        ref="pickerButton" type="button" class="button secondary time-span-select-button"
        :aria-expanded="pickerMode === 'range'"
        :aria-controls="pickerMode === 'range' ? 'inline-time-span-picker' : undefined"
        @click="togglePicker('range')"
      ><CalendarRange :size="16" aria-hidden="true" /> Select datetime span</button>
    </div>
    <p v-if="error" id="time-range-error" class="field-error" role="alert">
      {{ error }} Showing the last valid range.
    </p>

    <TimeSpanPicker v-if="pickerMode" :key="pickerMode" :range="range" :mode="pickerMode"
      @select="selectRange" @close="closePicker" />
  </div>
</template>
