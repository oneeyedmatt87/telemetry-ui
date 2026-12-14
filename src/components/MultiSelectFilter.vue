<script setup>
import { onMounted, onUnmounted, ref, useId } from 'vue'
import { Check, ChevronDown } from '@lucide/vue'

const props = defineProps({
  label: { type: String, required: true },
  placeholder: { type: String, required: true },
  options: { type: Array, required: true },
  allLabel: { type: String, default: '' },
  inline: Boolean,
})
const selected = defineModel({ type: Array, required: true })
const id = useId()
const root = ref(null)
const trigger = ref(null)
const open = ref(false)

function closeOnOutsideClick(event) {
  if (!root.value.contains(event.target)) open.value = false
}

function closeOnFocusExit(event) {
  if (!props.inline && event.relatedTarget && !root.value.contains(event.relatedTarget)) open.value = false
}

function closeOnEscape(event) {
  if (!open.value) return
  event.preventDefault()
  event.stopPropagation()
  open.value = false
  trigger.value.focus()
}

onMounted(() => document.addEventListener('click', closeOnOutsideClick))
onUnmounted(() => document.removeEventListener('click', closeOnOutsideClick))
</script>

<template>
  <div ref="root" class="multi-filter" :class="{ 'inline-options': inline }"
    @focusout="closeOnFocusExit" @keydown.esc="closeOnEscape">
    <span :id="`${id}-label`" class="filter-label">{{ label }}</span>
    <button
      ref="trigger" type="button" class="multi-filter-trigger"
      :aria-expanded="open" :aria-controls="`${id}-options`"
      :aria-labelledby="`${id}-label ${id}-summary`"
      @click="open = !open"
    >
      <span :id="`${id}-summary`">
        {{ selected.length === 1 ? options.find((option) => option.value === selected[0])?.label
          : selected.length ? `${selected.length} selected` : placeholder }}
      </span>
      <ChevronDown :size="15" aria-hidden="true" />
    </button>
    <div
      v-show="open" :id="`${id}-options`" class="multi-filter-options"
      role="group" :aria-labelledby="`${id}-label`"
    >
      <button v-if="allLabel" type="button" class="multi-filter-all" :aria-pressed="!selected.length"
        @click="selected = []">
        <Check v-if="!selected.length" :size="16" aria-hidden="true" />
        {{ allLabel }}
      </button>
      <label v-for="option in options" :key="option.value">
        <input v-model="selected" type="checkbox" :value="option.value" />
        <span>{{ option.label }}</span>
      </label>
      <p v-if="!options.length">No options available</p>
    </div>
  </div>
</template>
