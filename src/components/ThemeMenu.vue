<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { Check, ChevronDown, Monitor, Moon, Satellite, Sun } from '@lucide/vue'

const modes = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]
const storageKey = 'orbit.theme'
const menu = ref(null)
const trigger = ref(null)
const open = ref(false)
const mode = ref('system')

try {
  const stored = localStorage.getItem(storageKey)
  if (modes.some(({ value }) => value === stored)) mode.value = stored
} catch {}

watch(mode, (value) => {
  document.documentElement.dataset.theme = value
  try { localStorage.setItem(storageKey, value) } catch {}
}, { immediate: true, flush: 'sync' })

function closeOnOutsideClick(event) {
  if (!menu.value.contains(event.target)) open.value = false
}

function closeOnFocusExit(event) {
  if (event.relatedTarget && !menu.value.contains(event.relatedTarget)) open.value = false
}

function close() {
  if (!open.value) return
  open.value = false
  trigger.value.focus()
}

onMounted(() => document.addEventListener('pointerdown', closeOnOutsideClick))
onUnmounted(() => document.removeEventListener('pointerdown', closeOnOutsideClick))
</script>

<template>
  <div ref="menu" class="theme-menu" @focusout="closeOnFocusExit" @keydown.esc="close">
    <button
      ref="trigger" type="button" class="wordmark" :aria-expanded="open"
      aria-controls="theme-options" @click="open = !open"
    >
      <span class="brand-icon"><Satellite :size="20" aria-hidden="true" /></span>
      Orbit Ground Station
      <ChevronDown :size="14" aria-hidden="true" />
    </button>
    <div v-show="open" id="theme-options" class="theme-options" role="group" aria-label="Appearance">
      <button
        v-for="choice in modes" :key="choice.value" type="button" :aria-pressed="mode === choice.value"
        @click="mode = choice.value; close()"
      >
        <component :is="choice.icon" :size="16" aria-hidden="true" />
        {{ choice.label }}
        <Check v-if="mode === choice.value" :size="16" class="theme-check" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
