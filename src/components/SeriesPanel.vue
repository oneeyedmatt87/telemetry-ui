<script setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  series: { type: Array, required: true },
  start: { type: Number, required: true },
  end: { type: Number, required: true },
})

const headingId = useId()
const inspectId = useId()
const viewport = ref(null)
const width = ref(760)
const inspect = ref(null)
let resizeObserver

onMounted(() => {
  if (typeof ResizeObserver === 'undefined') return
  resizeObserver = new ResizeObserver(([entry]) => {
    width.value = Math.max(240, Math.floor(entry.contentRect.width))
  })
  resizeObserver.observe(viewport.value)
})
onBeforeUnmount(() => resizeObserver?.disconnect())
watch(() => [props.start, props.end], () => { inspect.value = null })

const styles = [
  { color: 'light-dark(#434db9, #a6a7ff)', dash: '' },
  { color: 'light-dark(#8b3a10, #ffad82)', dash: '8 4' },
  { color: 'light-dark(#006c5a, #64dcba)', dash: '3 4' },
  { color: 'light-dark(#963c71, #fb9acf)', dash: '11 4 3 4' },
  { color: 'light-dark(#135f9e, #86cdff)', dash: '14 5' },
  { color: 'light-dark(#74600c, #f1d471)', dash: '6 3 2 3' },
  { color: 'light-dark(#514582, #b7abff)', dash: '2 3' },
  { color: 'light-dark(#a32334, #ff8e9a)', dash: '9 6 3 6' },
  { color: 'light-dark(#126574, #69d2e2)', dash: '12 3 2 3' },
  { color: 'light-dark(#59721f, #bbd879)', dash: '7 3' },
  { color: 'light-dark(#763ba8, #d7a0ff)', dash: '3 3 3 7' },
  { color: 'light-dark(#63534e, #d5bbb2)', dash: '18 6' },
]

const states = computed(() => props.series[0]?.kind === 'enum' ? props.series[0].values : null)
const lines = computed(() => props.series.map((series, index) => ({
  ...series,
  id: `${series.scid}/${series.mnemonic}`,
  label: `${series.scid} · ${series.mnemonic}`,
  style: styles[index % styles.length],
  points: series.points.filter(([time, value]) =>
    time >= props.start && time <= props.end
    && (states.value ? states.value.includes(value) : Number.isFinite(value)),
  ),
})))
const hasPoints = computed(() => lines.value.some(({ points }) => points.length > 0))
const unit = computed(() => states.value ? '' : props.series[0]?.unit)
const numberLabel = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 5 })
const formatValue = (value) => typeof value === 'number' ? numberLabel.format(value) : value
function axisLabel(value) {
  const magnitude = Math.abs(value)
  return magnitude >= 1e7 || (magnitude > 0 && magnitude < 1e-3)
    ? value.toExponential(2)
    : formatValue(value)
}

const bounds = computed(() => {
  if (states.value) {
    return { low: 0, high: Math.max(0, states.value.length - 1), scale: 1 }
  }
  let low = Infinity
  let high = -Infinity
  for (const { points } of lines.value) {
    for (const [, value] of points) {
      low = Math.min(low, value)
      high = Math.max(high, value)
    }
  }
  if (!hasPoints.value) return { low: 0, high: 1, scale: 1 }
  // Scale before subtraction so large finite values can still be plotted.
  const scale = Math.max(Math.abs(low), Math.abs(high), Number.MIN_VALUE)
  return { low: low / scale, high: high / scale, scale }
})

const plot = computed(() => {
  const labelLength = states.value?.reduce((maximum, label) => Math.max(maximum, label.length), 0) ?? 0
  const left = states.value ? Math.min(width.value * .34, Math.max(48, labelLength * 7 + 14)) : 76
  const bottom = states.value ? Math.max(160, states.value.length * 24 + 20) : 180
  return { left, right: width.value - 12, top: 16, bottom, height: bottom + 54 }
})
const duration = computed(() => Math.max(1, props.end - props.start))
function x(time) {
  const { left, right } = plot.value
  return left + (time - props.start) / duration.value * (right - left)
}
function y(value) {
  const { top, bottom } = plot.value
  const { low, high, scale } = bounds.value
  const normalized = states.value ? states.value.indexOf(value) : value / scale
  const ratio = high === low ? .5 : (normalized - low) / (high - low)
  return bottom - ratio * (bottom - top)
}

const yTicks = computed(() => {
  if (states.value) return states.value.map((value) => ({ value, label: value }))
  const { low, high, scale } = bounds.value
  const ratios = high === low ? [.5] : [0, .25, .5, .75, 1]
  return ratios.map((ratio) => {
    const value = (low * (1 - ratio) + high * ratio) * scale
    return { value, label: axisLabel(value) }
  })
})
const timeLabel = (time) => new Date(time).toISOString()
const xTicks = computed(() => {
  const positions = width.value < 520 ? [0, 1] : [0, .25, .5, .75, 1]
  const times = new Set(positions.map((position) => Math.round(props.start + position * duration.value)))
  return [...times].map((time) => {
    const [date, clock] = timeLabel(time).split('T')
    return {
      time, date, clock: duration.value >= 60_000 ? clock.slice(0, 5) : clock.slice(0, 12),
      anchor: time === props.start ? 'start' : time === props.end ? 'end' : 'middle',
    }
  })
})

function trace(points) {
  const commands = []
  for (const [time, value] of points) {
    const position = x(time).toFixed(2)
    const height = y(value).toFixed(2)
    if (!commands.length) commands.push(`M${position} ${height}`)
    else if (states.value) commands.push(`H${position}V${height}`)
    else commands.push(`L${position} ${height}`)
  }
  if (states.value && commands.length) commands.push(`H${plot.value.right}`)
  return commands.join(' ')
}

function readingNear(points, time) {
  let first = 0
  let end = points.length
  while (first < end) {
    const middle = (first + end) >>> 1
    if (points[middle][0] <= time) first = middle + 1
    else end = middle
  }
  const previous = points[first - 1]
  const next = points[first]
  if (states.value || !next) return previous
  if (!previous || time - previous[0] > next[0] - time) return next
  return previous
}

const inspectedTime = computed(() => inspect.value ?? props.end)
const readings = computed(() => lines.value.map((line) => ({
  ...line, reading: readingNear(line.points, inspectedTime.value),
})))
function inspectPointer(event) {
  const frame = event.currentTarget.getBoundingClientRect()
  const { left, right } = plot.value
  const pointer = (event.clientX - frame.left) * width.value / frame.width
  const fraction = Math.max(0, Math.min(1, (pointer - left) / (right - left)))
  inspect.value = Math.round(props.start + fraction * duration.value)
}
</script>

<template>
  <section class="series-panel" :aria-labelledby="headingId">
    <h2 :id="headingId">{{ title }}<span v-if="unit" class="unit"> · {{ unit }}</span></h2>
    <ul class="legend">
      <li v-for="line in readings" :key="line.id">
        <svg width="22" height="12" aria-hidden="true">
          <path d="M0 6H22" :stroke="line.style.color" :stroke-dasharray="line.style.dash" stroke-width="2" />
        </svg>
        <span>{{ line.label }}</span>
        <span v-if="line.tooManyPoints" class="legend-value">Narrow the range to view this series.</span>
        <span v-else-if="line.reading" class="legend-value">
          {{ formatValue(line.reading[1]) }}<template v-if="line.unit"> {{ line.unit }}</template>
          <time :datetime="timeLabel(line.reading[0])">{{ timeLabel(line.reading[0]) }}</time>
        </span>
        <span v-else class="legend-value">{{ line.points.length ? 'No earlier reading' : 'No readings' }}</span>
      </li>
    </ul>
    <div ref="viewport" class="plot-viewport">
      <p v-if="!hasPoints" class="empty-plot">
        {{ lines.some((line) => line.tooManyPoints) ? 'Choose a shorter time range.' : 'No readings in this time range.' }}
      </p>
      <template v-else>
        <svg
          class="series-chart" :viewBox="`0 0 ${width} ${plot.height}`" role="img"
          :aria-label="`${title} from ${timeLabel(start)} to ${timeLabel(end)}`"
          @pointerdown="inspectPointer" @pointermove="inspectPointer"
        >
          <g v-for="(tick, index) in yTicks" :key="index" class="chart-tick">
            <line :x1="plot.left" :x2="plot.right" :y1="y(tick.value)" :y2="y(tick.value)" />
            <text :x="plot.left - 8" :y="y(tick.value)" dominant-baseline="middle" text-anchor="end">
              <title>{{ tick.label }}</title>
              {{ states && tick.label.length > (plot.left - 14) / 7 ? tick.label.slice(0, Math.floor((plot.left - 14) / 7) - 1) + '…' : tick.label }}
            </text>
          </g>
          <g v-for="tick in xTicks" :key="tick.time" class="chart-tick">
            <line :x1="x(tick.time)" :x2="x(tick.time)" :y1="plot.top" :y2="plot.bottom" />
            <text :x="x(tick.time)" :y="plot.bottom + 18" :text-anchor="tick.anchor">
              {{ tick.date }}
              <tspan :x="x(tick.time)" dy="15">{{ tick.clock }} UTC</tspan>
            </text>
          </g>
          <g v-for="line in readings" :key="line.id" :stroke="line.style.color">
            <path
              :d="trace(line.points)" :stroke-dasharray="line.style.dash"
              stroke-width="2" fill="none" vector-effect="non-scaling-stroke"
            />
            <circle
              v-if="line.points.length === 1"
              :cx="x(line.points[0][0])" :cy="y(line.points[0][1])" r="3" :fill="line.style.color"
            />
            <circle
              v-if="inspect !== null && line.reading"
              :cx="x(line.reading[0])" :cy="y(line.reading[1])" r="4" :fill="line.style.color"
            />
          </g>
          <line
            v-if="inspect !== null" class="inspect-line" :x1="x(inspectedTime)" :x2="x(inspectedTime)"
            :y1="plot.top" :y2="plot.bottom"
          />
        </svg>
        <div class="inspect-control">
          <label :for="inspectId">Inspect time</label>
          <input
            :id="inspectId" type="range" :min="start" :max="end" :value="inspectedTime"
            :step="Math.max(1, Math.floor(duration / 1000))" :aria-valuetext="timeLabel(inspectedTime)"
            @input="inspect = Number($event.target.value)"
          />
          <output :for="inspectId">{{ timeLabel(inspectedTime) }}</output>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.series-panel {
  min-width: 0;
  padding: clamp(12px, 3vw, 24px);
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
}
h2 { font-size: 1rem; }
.unit, .legend-value, .empty-plot, .inspect-control { color: var(--muted); }
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: .5rem 1.5rem;
  padding: 0;
  list-style: none;
  font-size: .81rem;
}
.legend li { display: flex; flex-wrap: wrap; align-items: center; gap: .15rem .45rem; overflow-wrap: anywhere; }
.legend-value time { padding-inline-start: .25rem; font-variant-numeric: tabular-nums; }
.plot-viewport { width: 100%; overflow-x: auto; }
.empty-plot { padding-block: 1rem; }
.series-chart { display: block; width: 100%; min-width: 240px; }
.chart-tick line { stroke: var(--border); }
.chart-tick text { fill: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.inspect-line { stroke: var(--muted); stroke-dasharray: 4 4; pointer-events: none; }
.inspect-control { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .8rem; font-size: .75rem; }
.inspect-control input { flex: 1; min-width: 90px; accent-color: var(--accent); }
.inspect-control output { font-variant-numeric: tabular-nums; }
</style>
