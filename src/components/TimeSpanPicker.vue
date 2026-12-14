<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { formatTimestamp, utcInputValue, validateTimeRange } from '../telemetry.js'

const props = defineProps({
  range: { type: Object, required: true },
  mode: { type: String, default: 'range' },
})
const emit = defineEmits(['select', 'close'])

const dayMs = 86_400_000
const weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const quickTimes = Array.from({ length: 12 }, (_, index) => `${String(index * 2).padStart(2, '0')}:00`)
const dateKey = (day) => new Date(day).toISOString().slice(0, 10)
const dateLabel = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
})
const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const initialValue = props.mode === 'end' ? props.range.end : props.range.start
const initialDay = Date.parse(`${initialValue.slice(0, 10)}T00:00:00Z`)
const focusedDay = ref(Number.isFinite(initialDay) ? initialDay : Math.floor(Date.now() / dayMs) * dayMs)
const timeInput = ref(null)
const calendar = ref(null)
const pendingDate = ref(null)
const selectedTime = ref('')
const start = ref('')
const error = ref('')
const choosingStop = computed(() => props.mode === 'end' || Boolean(start.value))
const highlightedDate = computed(() => (props.mode === 'range' ? start.value : initialValue).slice(0, 10))
const pickedStart = computed(() => start.value ? formatTimestamp(`${start.value}Z`) : null)

const month = computed(() => {
  const date = new Date(focusedDay.value)
  date.setUTCDate(1)
  return date
})
const days = computed(() => {
  const nextMonth = new Date(month.value)
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1)
  return Array.from({ length: (nextMonth - month.value) / dayMs }, (_, index) => {
    const day = month.value.getTime() + index * dayMs
    return { day, key: dateKey(day), number: index + 1 }
  })
})

function moveMonth(offset) {
  const target = new Date(month.value)
  target.setUTCMonth(target.getUTCMonth() + offset)
  focusedDay.value = target.getTime()
}

async function moveFocus(event, day) {
  const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
  if (!(event.key in offsets)) return
  event.preventDefault()
  const target = day + offsets[event.key] * dayMs
  const year = new Date(target).getUTCFullYear()
  if (year < 1 || year > 9999) return
  focusedDay.value = target
  await nextTick()
  focusDay()
}

function focusDay() {
  calendar.value?.querySelector(`[data-date="${dateKey(focusedDay.value)}"]`)?.focus()
}

async function chooseDate(date) {
  focusedDay.value = date.day
  pendingDate.value = date
  selectedTime.value = utcInputValue().slice(11)
  error.value = ''
  await nextTick()
  timeInput.value?.focus()
}

async function chooseTime() {
  if (!pendingDate.value) return
  const endpoint = `${pendingDate.value.key}T${selectedTime.value}`
  const range = { start: start.value || endpoint, end: endpoint }
  const result = validateTimeRange(range)
  error.value = result.error ?? ''
  if (result.error) return

  if (props.mode !== 'range') {
    emit('select', { [props.mode]: endpoint })
    return
  }

  if (start.value) {
    emit('select', range)
    return
  }

  start.value = endpoint
  pendingDate.value = null
  await nextTick()
  focusDay()
}

function chooseQuickTime(time) {
  selectedTime.value = time
  return chooseTime()
}

onMounted(focusDay)
</script>

<template>
  <section id="inline-time-span-picker" class="inline-time-span-picker" :class="{ 'has-time-selection': pendingDate }"
    aria-labelledby="span-picker-title"
    @keydown.esc.stop.prevent="emit('close')">
    <div class="span-calendar-panel">
      <span id="span-picker-title" class="filter-label" aria-live="polite">
        {{ choosingStop ? 'Choose Stop date' : 'Choose Start date' }}
      </span>
      <p v-if="pickedStart" class="span-start-marker" aria-live="polite">
        <strong>Start</strong> {{ pickedStart.date }} {{ pickedStart.time.slice(0, 8) }} UTC
      </p>
      <div class="span-calendar-heading">
        <button type="button" class="icon-button" aria-label="Previous month" @click="moveMonth(-1)"
          :disabled="month.getUTCFullYear() === 1 && month.getUTCMonth() === 0">
          <ChevronLeft :size="17" aria-hidden="true" />
        </button>
        <span id="span-calendar-month" aria-live="polite">{{ monthLabel.format(month) }}</span>
        <button type="button" class="icon-button" aria-label="Next month" @click="moveMonth(1)"
          :disabled="month.getUTCFullYear() === 9999 && month.getUTCMonth() === 11">
          <ChevronRight :size="17" aria-hidden="true" />
        </button>
      </div>
      <div ref="calendar" class="span-calendar" role="group" aria-labelledby="span-calendar-month">
        <span v-for="weekday in weekdays" :key="weekday" aria-hidden="true">{{ weekday }}</span>
        <button
          v-for="date in days" :key="date.key" type="button" :data-date="date.key"
          :style="date.number === 1 ? { gridColumnStart: month.getUTCDay() + 1 } : undefined"
          :tabindex="date.day === focusedDay ? 0 : -1" :aria-label="dateLabel.format(date.day)"
          :aria-pressed="highlightedDate === date.key || pendingDate?.key === date.key"
          @keydown="moveFocus($event, date.day)" @click="chooseDate(date)"
        >{{ date.number }}</button>
      </div>
    </div>
    <form v-if="pendingDate" class="span-time-selection" novalidate @submit.prevent="chooseTime">
      <p class="span-selected-date">{{ dateLabel.format(pendingDate.day) }}</p>
      <div class="span-quick-times" role="group" aria-label="UTC time shortcuts">
        <button
          v-for="time in quickTimes" :key="time" type="button" class="button secondary"
          @click="chooseQuickTime(time)"
        >{{ time }}</button>
      </div>
      <div class="form-field">
        <label for="span-time">{{ choosingStop ? 'Stop time (UTC)' : 'Start time (UTC)' }}</label>
        <input
          id="span-time" ref="timeInput" v-model="selectedTime" type="time" step="1" required
          :aria-invalid="Boolean(error)" :aria-describedby="error ? 'span-time-error' : undefined" @input="error = ''"
        />
      </div>
      <button type="submit" class="button primary">Set time</button>
      <p v-if="error" id="span-time-error" class="field-error" role="alert">{{ error }}</p>
    </form>
  </section>
</template>
