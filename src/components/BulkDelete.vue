<script setup>
import { computed, nextTick, ref } from 'vue'
import { LoaderCircle, Trash2 } from '@lucide/vue'
import MultiSelectFilter from './MultiSelectFilter.vue'
import { telemetryApi } from '../api.js'

const props = defineProps({
  satelliteIds: { type: Array, required: true },
  disabled: Boolean,
})
const emit = defineEmits(['deleted', 'opened'])
const choices = computed(() => props.satelliteIds.map((id) => ({ value: id, label: id })))
const selected = ref([])
const scopeDialog = ref(null)
const confirmDialog = ref(null)
const confirmed = ref(false)
const deleting = ref(false)
const error = ref('')

function openScope() {
  selected.value = []
  emit('opened')
  scopeDialog.value.showModal()
}

async function openConfirmation() {
  confirmed.value = false
  error.value = ''
  scopeDialog.value.close()
  await nextTick()
  confirmDialog.value.showModal()
}

async function cancelConfirmation() {
  if (deleting.value) return
  confirmDialog.value.close()
  await nextTick()
  scopeDialog.value.showModal()
}

async function deleteSelected() {
  if (!confirmed.value || deleting.value) return
  const ids = [...selected.value]
  const all = !ids.length
  const completed = []
  let deleted = 0
  error.value = ''
  deleting.value = true
  try {
    // The bulk endpoint commits one exact SCID or the full collection per request.
    for (const id of all ? [null] : ids) {
      const result = await telemetryApi.removeBulk(id)
      deleted += result.deleted
      if (id !== null) completed.push(id)
    }
    confirmDialog.value.close()
    emit('deleted', { all, satelliteIds: completed, deleted })
  } catch (failure) {
    if (completed.length) {
      selected.value = ids.slice(completed.length)
      emit('deleted', { all: false, satelliteIds: completed, deleted })
    }
    confirmed.value = false
    error.value = failure.message
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <button type="button" class="button secondary bulk-delete-trigger" :disabled="disabled"
    aria-haspopup="dialog" @click="openScope">
    <Trash2 :size="15" aria-hidden="true" /> Bulk delete
  </button>

  <dialog ref="scopeDialog" aria-labelledby="bulk-scope-title">
    <div class="dialog-heading"><h2 id="bulk-scope-title">Bulk delete telemetry</h2></div>
    <div class="delete-dialog bulk-delete-form">
      <p>Choose which spacecraft IDs to delete across all dates and health statuses.</p>
      <MultiSelectFilter
        v-model="selected" label="SCIDs" placeholder="All SCIDs" all-label="All SCIDs" :options="choices" inline
      />
      <div class="dialog-actions bulk-delete-actions">
        <button type="button" class="button danger" @click="openConfirmation">Delete</button>
        <button type="button" class="button secondary" @click="scopeDialog.close()">Cancel</button>
      </div>
    </div>
  </dialog>

  <dialog ref="confirmDialog" aria-labelledby="bulk-confirm-title" @cancel.prevent="cancelConfirmation">
    <div class="dialog-heading"><h2 id="bulk-confirm-title">Confirm bulk delete</h2></div>
    <form class="delete-dialog" @submit.prevent="deleteSelected">
      <p v-if="selected.length">Permanently delete all telemetry for <strong class="bulk-targets">{{ selected.join(', ') }}</strong>.</p>
      <p v-else>Permanently delete all telemetry for <strong>every SCID</strong>.</p>
      <label class="bulk-confirm-checkbox">
        <input v-model="confirmed" type="checkbox" :disabled="deleting" autofocus />
        I confirm this deletion
      </label>
      <p v-if="error" class="field-error" role="alert">{{ error }}</p>
      <div class="dialog-actions bulk-delete-actions">
        <button type="submit" class="button danger" :disabled="!confirmed || deleting">
          <LoaderCircle v-if="deleting" :size="15" class="spinner" aria-hidden="true" />
          {{ deleting ? 'Deleting…' : 'Delete' }}
        </button>
        <button type="button" class="button secondary" :disabled="deleting" @click="cancelConfirmation">Cancel</button>
      </div>
    </form>
  </dialog>
</template>
