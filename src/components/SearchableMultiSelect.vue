<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

const props = defineProps({
  label: { type: String, required: true },
  modelValue: { type: Array, required: true },
  options: { type: Array, required: true },
  maxSelections: { type: Number, default: Infinity },
  totalSelected: { type: Number, default: null },
})
const emit = defineEmits(['update:modelValue'])

const id = useId()
const root = ref(null)
const search = ref(null)
const open = ref(false)
const query = ref('')
const matches = computed(() => {
  const needle = query.value.trim().toLocaleLowerCase()
  return needle
    ? props.options.filter((option) => option.label.toLocaleLowerCase().includes(needle))
    : props.options
})
const selectedOptions = computed(() => props.options.filter((option) => props.modelValue.includes(option.value)))
const matchingOptions = computed(() => query.value.trim()
  ? matches.value.filter((option) => !props.modelValue.includes(option.value))
  : [])
const triggerText = computed(() => props.modelValue.length
  ? `${props.modelValue.length} selected`
  : 'Choose mnemonics')
const hasQuery = computed(() => query.value.trim().length > 0)

function setOpen(value) {
  open.value = value
  if (value) nextTick(() => search.value?.focus())
  else query.value = ''
}

function toggle(value) {
  const selected = props.modelValue.includes(value)
  const selectedCount = props.totalSelected ?? props.modelValue.length
  if (!selected && selectedCount >= props.maxSelections) return
  emit('update:modelValue', selected
    ? props.modelValue.filter((item) => item !== value)
    : [...props.modelValue, value])
}

function onDocumentPointer(event) {
  if (!root.value?.contains(event.target)) setOpen(false)
}

function onKeydown(event) {
  if (event.key === 'Escape' && open.value) {
    setOpen(false)
    event.preventDefault()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointer)
  document.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointer)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="root" class="mnemonic-picker">
    <button
      type="button" class="mnemonic-picker-trigger" :aria-expanded="open"
      :aria-controls="`mnemonic-options-${id}`" @click="setOpen(!open)"
    >
      <span>{{ label }} · {{ triggerText }}</span>
      <span aria-hidden="true">▾</span>
    </button>
    <div v-if="open" :id="`mnemonic-options-${id}`" class="mnemonic-picker-menu">
      <input
        ref="search" v-model="query" type="search" :aria-label="`Filter ${label} mnemonics`"
        placeholder="Type to filter…" autocomplete="off"
      >
      <div v-if="selectedOptions.length || hasQuery" class="mnemonic-picker-options">
        <p v-if="selectedOptions.length" class="mnemonic-picker-group-label">Selected</p>
        <label v-for="option in selectedOptions" :key="'selected-' + option.value">
          <input
            type="checkbox" :checked="modelValue.includes(option.value)"
            :disabled="!modelValue.includes(option.value) && (totalSelected ?? modelValue.length) >= maxSelections"
            @change="toggle(option.value)"
          >
          <span>{{ option.label }}</span>
        </label>
        <p v-if="hasQuery && matchingOptions.length" class="mnemonic-picker-group-label">Matches</p>
        <label v-for="option in matchingOptions" :key="option.value">
          <input
            type="checkbox" :checked="modelValue.includes(option.value)"
            :disabled="!modelValue.includes(option.value) && (totalSelected ?? modelValue.length) >= maxSelections"
            @change="toggle(option.value)"
          >
          <span>{{ option.label }}</span>
        </label>
        <p v-if="hasQuery && !matchingOptions.length">
          {{ selectedOptions.length ? 'No other mnemonics match.' : `No mnemonics match “${query}”.` }}
        </p>
      </div>
      <p v-else class="mnemonic-picker-hint">Type to filter mnemonics. Selected mnemonics appear here.</p>
    </div>
  </div>
</template>

<style scoped>
.mnemonic-picker-options label {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  min-height: 32px;
  padding: 6px 7px;
  border-radius: 5px;
  overflow-wrap: anywhere;
}
.mnemonic-picker-options label:hover { background: color-mix(in srgb, var(--primary) 12%, transparent); }
.mnemonic-picker-options label input { flex: none; margin-top: 2px; }
.mnemonic-picker-options label span { min-width: 0; }
.mnemonic-picker-options p { margin: 0; padding: 7px; color: var(--muted); }
.mnemonic-picker-options .mnemonic-picker-group-label { font-weight: 650; }
.mnemonic-picker-hint { margin: 0; padding: 7px; color: var(--muted); }
</style>
