<script setup>
import { reactive, ref, nextTick } from 'vue'
import { LoaderCircle } from '@lucide/vue'
import { standardStatuses, statusLabel, utcInputValue, validateEntry } from '../telemetry.js'

defineProps({ saving: Boolean, requestError: String })
const emit = defineEmits(['save', 'cancel'])
const form = ref(null)
const fields = reactive({ satelliteId: '', timestamp: utcInputValue(), altitude: '', velocity: '', status: '' })
const errors = ref({})

async function submit() {
  const result = validateEntry(fields)
  errors.value = result.errors
  if (result.entry) {
    emit('save', result.entry)
    return
  }
  await nextTick()
  form.value.elements.namedItem(Object.keys(errors.value)[0])?.focus()
}
</script>

<template>
  <form ref="form" class="entry-form" novalidate @submit.prevent="submit">
    <div class="form-field">
      <label for="new-satellite">Satellite ID</label>
      <input
        id="new-satellite" v-model="fields.satelliteId" name="satelliteId" placeholder="e.g. ATLAS-01"
        required autofocus :aria-invalid="Boolean(errors.satelliteId)"
        :aria-describedby="errors.satelliteId ? 'satellite-error' : undefined"
      />
      <small v-if="errors.satelliteId" id="satellite-error" class="field-error">{{ errors.satelliteId }}</small>
    </div>
    <div class="form-field">
      <label for="new-timestamp">Timestamp <span class="unit">UTC</span></label>
      <input
        id="new-timestamp" v-model="fields.timestamp" name="timestamp" type="datetime-local" step="1"
        required :aria-invalid="Boolean(errors.timestamp)"
        :aria-describedby="errors.timestamp ? 'timestamp-error' : undefined"
      />
      <small v-if="errors.timestamp" id="timestamp-error" class="field-error">{{ errors.timestamp }}</small>
    </div>
    <div class="field-pair">
      <div class="form-field">
        <label for="new-altitude">Altitude <span class="unit">km</span></label>
        <input
          id="new-altitude" v-model="fields.altitude" name="altitude" type="number" step="any"
          inputmode="decimal" placeholder="546.2" required :aria-invalid="Boolean(errors.altitude)"
          :aria-describedby="errors.altitude ? 'altitude-error' : undefined"
        />
        <small v-if="errors.altitude" id="altitude-error" class="field-error">{{ errors.altitude }}</small>
      </div>
      <div class="form-field">
        <label for="new-velocity">Velocity <span class="unit">km/s</span></label>
        <input
          id="new-velocity" v-model="fields.velocity" name="velocity" type="number" step="any"
          inputmode="decimal" placeholder="7.59" required :aria-invalid="Boolean(errors.velocity)"
          :aria-describedby="errors.velocity ? 'velocity-error' : undefined"
        />
        <small v-if="errors.velocity" id="velocity-error" class="field-error">{{ errors.velocity }}</small>
      </div>
    </div>
    <div class="form-field">
      <label for="new-status">Health status</label>
      <input
        id="new-status" v-model="fields.status" name="status" list="new-status-options"
        placeholder="Select or enter a status" required :aria-invalid="Boolean(errors.status)"
        :aria-describedby="errors.status ? 'status-error' : undefined"
      />
      <datalist id="new-status-options">
        <option v-for="status in standardStatuses" :key="status" :value="status">{{ statusLabel(status) }}</option>
      </datalist>
      <small v-if="errors.status" id="status-error" class="field-error">{{ errors.status }}</small>
    </div>
    <p v-if="requestError" class="field-error request-error" role="alert">{{ requestError }}</p>
    <div class="dialog-actions">
      <button class="button secondary" type="button" :disabled="saving" @click="emit('cancel')">Cancel</button>
      <button class="button primary" type="submit" :disabled="saving">
        <LoaderCircle v-if="saving" :size="16" class="spinner" />
        {{ saving ? 'Saving…' : 'Save entry' }}
      </button>
    </div>
  </form>
</template>
