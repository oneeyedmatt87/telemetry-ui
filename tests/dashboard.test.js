import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import App from '../src/App.vue'
import TelemetryForm from '../src/components/TelemetryForm.vue'
import { telemetryApi } from '../src/api.js'
import { mockRequest } from '../src/mockTelemetry.js'
import { validateEntry } from '../src/telemetry.js'

const record = {
  id: 3, satelliteId: 'ATLAS-01', timestamp: '2026-12-12T19:42:18Z',
  altitude: 546.2, velocity: 7.59, status: 'healthy',
}
const testNow = Date.parse('2026-12-12T20:00:00Z')
let app
let root

function mount(component, props = {}) {
  root = document.createElement('div')
  document.body.append(root)
  app = createApp({ render: () => h(component, props) })
  app.mount(root)
  return root
}

function change(selector, value, event = 'input') {
  const control = root.querySelector(selector)
  control.value = value
  control.dispatchEvent(new Event(event, { bubbles: true }))
}

const rowIds = () =>
  [...root.querySelectorAll('tbody th .satellite-id span')].map((cell) => cell.textContent)

async function mountDashboard(entries) {
  vi.spyOn(telemetryApi, 'list').mockResolvedValue(entries)
  mount(App)

  // jsdom exposes the dialog element without its native modal methods.
  for (const dialog of root.querySelectorAll('dialog')) {
    dialog.showModal = () => { dialog.open = true }
    dialog.close = () => { dialog.open = false }
  }
  await vi.waitFor(() => expect(root.querySelector('.add-button').disabled).toBe(false))
  return root.querySelector('dialog[aria-labelledby="dialog-title"]')
}

async function fillAddDialog() {
  root.querySelector('.add-button').click()
  await nextTick()
  change('#new-satellite', record.satelliteId)
  change('#new-timestamp', record.timestamp.slice(0, -1))
  change('#new-altitude', record.altitude)
  change('#new-velocity', record.velocity)
  change('#new-status', record.status)
}

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(testNow)
  vi.spyOn(telemetryApi, 'page').mockResolvedValue(null)
})

afterEach(() => {
  app?.unmount()
  root?.remove()
  app = null
  root = null
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('telemetry dashboard', () => {
  it('defaults to the past seven days and applies a valid UTC range', async () => {
    const older = { ...record, id: 4, satelliteId: 'OLDER-01', timestamp: '2026-12-01T08:00:00Z' }
    const future = { ...record, id: 5, satelliteId: 'FUTURE-01', timestamp: '2026-12-12T20:01:00Z' }
    await mountDashboard([record, older, future])
    const span = root.querySelector('#time-span')
    const start = root.querySelector('#time-start')
    const end = root.querySelector('#time-end')
    expect([...span.options].map(({ value }) => value)).toEqual(['15m', '1h', '6h', '24h', '7d', '30d', '90d', 'custom'])
    expect(span.value).toBe('7d')
    expect(Date.parse(start.value + 'Z')).toBe(Date.parse('2026-12-05T20:00:00Z'))
    expect(Date.parse(end.value + 'Z')).toBe(testNow)
    expect(rowIds()).toEqual(['ATLAS-01'])

    change('#time-end', '2026-12-02T00:00')
    await nextTick()
    expect(root.querySelector('#time-range-error').textContent).toContain('Start time must be on or before stop time.')
    expect(rowIds()).toEqual(['ATLAS-01'])

    change('#time-start', '2026-12-01T08:00')
    await nextTick()
    expect(root.querySelector('#time-range-error')).toBeNull()
    expect(span.value).toBe('custom')
    expect(rowIds()).toEqual(['OLDER-01'])

    vi.mocked(Date.now).mockReturnValue(testNow + 120_000)
    root.querySelector('.refresh-button').click()
    await vi.waitFor(() => expect(root.querySelector('.refresh-button').disabled).toBe(false))
    expect(Date.parse(end.value + 'Z')).toBe(Date.parse('2026-12-02T00:00:00Z'))
    expect(rowIds()).toEqual(['OLDER-01'])

    root.querySelector('.clear-button').click()
    await vi.waitFor(() => expect(rowIds()).toEqual(['FUTURE-01', 'ATLAS-01']))
    expect(Date.parse(end.value + 'Z')).toBe(testNow + 120_000)
    expect(span.value).toBe('7d')
  })

  it('fills both endpoints from a span and advances them on refresh', async () => {
    const recent = { ...record, id: 4, satelliteId: 'RECENT-01', timestamp: '2026-12-12T19:55:00.123456Z' }
    await mountDashboard([record, recent])
    change('#time-span', '15m', 'change')
    await vi.waitFor(() => expect(rowIds()).toEqual(['RECENT-01']))
    const start = root.querySelector('#time-start')
    const stop = root.querySelector('#time-end')
    expect(Date.parse(start.value + 'Z')).toBe(testNow - 15 * 60_000)
    expect(Date.parse(stop.value + 'Z')).toBe(testNow)
    expect(root.querySelector('tbody time').textContent).toContain('19:55:00.123')

    vi.mocked(Date.now).mockReturnValue(testNow + 15 * 60_000)
    root.querySelector('.refresh-button').click()
    await vi.waitFor(() => expect(rowIds()).toEqual([]))
    expect(root.querySelector('#time-span').value).toBe('15m')
    expect(Date.parse(start.value + 'Z')).toBe(testNow)
    expect(Date.parse(stop.value + 'Z')).toBe(testNow + 15 * 60_000)
  })

  it('reveals the current UTC time after each selected date and applies the completed span', async () => {
    const older = { ...record, id: 4, satelliteId: 'OLDER-01', timestamp: '2026-12-01T08:00:00Z' }
    await mountDashboard([record, older])
    const button = root.querySelector('.time-span-select-button')
    button.click()
    await nextTick()
    const picker = root.querySelector('#inline-time-span-picker')
    const day = picker.querySelector('[data-date="2026-12-01"]')
    expect(picker.closest('dialog')).toBeNull()
    expect(picker.querySelector('input[type="time"]')).toBeNull()
    day.click()
    await nextTick()
    const startTime = picker.querySelector('#span-time')
    expect(startTime.labels[0].textContent).toBe('Start time (UTC)')
    expect(startTime.valueAsNumber).toBe(20 * 60 * 60 * 1000)
    expect(document.activeElement).toBe(startTime)
    const shortcuts = [...picker.querySelectorAll('.span-quick-times button')]
    expect(shortcuts.map((button) => button.textContent)).toEqual([
      '00:00', '02:00', '04:00', '06:00', '08:00', '10:00',
      '12:00', '14:00', '16:00', '18:00', '20:00', '22:00',
    ])
    shortcuts[4].click()
    await nextTick()
    expect(picker.querySelector('input[type="time"]')).toBeNull()
    expect(day.getAttribute('aria-pressed')).toBe('true')
    expect(picker.querySelector('.span-start-marker').textContent).toContain('01 Dec 2026')
    expect(rowIds()).toEqual(['ATLAS-01'])

    vi.mocked(Date.now).mockReturnValue(testNow + 5000)
    day.click()
    await nextTick()
    const stopTime = picker.querySelector('#span-time')
    expect(stopTime.labels[0].textContent).toBe('Stop time (UTC)')
    expect(stopTime.valueAsNumber).toBe(20 * 60 * 60 * 1000 + 5000)
    change('#span-time', '07:59:00')
    picker.querySelector('button[type="submit"]').click()
    await nextTick()
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(picker.querySelector('[role="alert"]').textContent).toContain('Start time must be on or before stop time.')
    expect(rowIds()).toEqual(['ATLAS-01'])

    picker.querySelectorAll('.span-quick-times button')[5].click()
    await nextTick()
    expect(root.querySelector('#inline-time-span-picker')).toBeNull()
    expect(document.activeElement).toBe(button)
    expect(rowIds()).toEqual(['OLDER-01'])
    expect(Date.parse(root.querySelector('#time-start').value + 'Z')).toBe(Date.parse('2026-12-01T08:00Z'))
    expect(Date.parse(root.querySelector('#time-end').value + 'Z')).toBe(Date.parse('2026-12-01T10:00Z'))
  })

  it('persists the appearance selected from Orbit Ground Station', async () => {
    await mountDashboard([record])
    const trigger = root.querySelector('.wordmark')
    const choices = root.querySelectorAll('#theme-options button')
    expect(document.documentElement.dataset.theme).toBe('system')
    trigger.click()
    choices[0].click()
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('orbit.theme')).toBe('light')
    trigger.click()
    choices[1].click()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('renders one page and uses the same snapshot when navigating and filtering', async () => {
    const page = vi.mocked(telemetryApi.page)
    const list = vi.spyOn(telemetryApi, 'list')
    const records = Array.from({ length: 50 }, (_, id) => ({ ...record, id }))
    const response = {
      records, total: 101, matched: 101, offset: 0, asOfId: 101,
      satelliteIds: ['ATLAS-01', 'NOVA-03'], statuses: ['healthy'],
    }
    page.mockResolvedValueOnce(response).mockResolvedValueOnce({
      ...response, records: [{ ...record, id: 101, satelliteId: 'NOVA-03' }], offset: 100,
    }).mockResolvedValueOnce(response).mockResolvedValueOnce({
      ...response, records, offset: 50,
    }).mockResolvedValueOnce({ ...response, records: [record], matched: 1 })
    mount(App)
    await vi.waitFor(() => expect(rowIds()).toHaveLength(50))
    expect(root.textContent).toContain('Page 1 of 3')
    const displayedRange = () => root.querySelector('.display-range').textContent.trim().replace(/\s+/g, ' ')
    expect(displayedRange()).toBe('Showing 1–50 of 101 records')
    expect(root.querySelector('[aria-label="First page"]').disabled).toBe(true)
    expect(list).not.toHaveBeenCalled()

    root.querySelector('[aria-label="Last page"]').click()
    await vi.waitFor(() => expect(rowIds()).toEqual(['NOVA-03']))
    expect(root.textContent).toContain('Page 3 of 3')
    expect(displayedRange()).toBe('Showing 101 of 101 records')
    expect(root.querySelector('[aria-label="Last page"]').disabled).toBe(true)
    expect(page.mock.calls[1][0]).toMatchObject({
      limit: 50, offset: 100, asOfId: 101,
      filters: { period: { start: '2026-12-05T20:00:00.000Z', end: '2026-12-12T20:00:00.999999Z' } },
    })
    expect([...root.querySelectorAll('.id-filter input')].map((input) => input.value))
      .toEqual(['ATLAS-01', 'NOVA-03'])

    root.querySelector('[aria-label="First page"]').click()
    await vi.waitFor(() => expect(root.textContent).toContain('Page 1 of 3'))
    expect(page.mock.calls[2][0]).toMatchObject({ offset: 0, asOfId: 101 })
    const jump = root.querySelector('.page-jump')
    change('#page-number', '4')
    jump.dispatchEvent(new Event('submit', { cancelable: true }))
    expect(page).toHaveBeenCalledTimes(3)
    change('#page-number', '2')
    jump.querySelector('button').click()
    await vi.waitFor(() => expect(root.textContent).toContain('Page 2 of 3'))
    expect(page.mock.calls[3][0]).toMatchObject({ offset: 50, asOfId: 101 })
    expect(displayedRange()).toBe('Showing 51–100 of 101 records')

    change('#satellite-filter', 'atlas')
    await vi.waitFor(() => expect(rowIds()).toEqual(['ATLAS-01']))
    expect(displayedRange()).toBe('Showing 1 of 1 record')
    expect(page.mock.calls[4][0]).toMatchObject({ filters: { satellite: 'atlas' }, offset: 0, asOfId: 101 })
  })

  it('keeps newer filter results when an earlier request finishes late', async () => {
    const page = vi.mocked(telemetryApi.page)
    const other = { ...record, id: 4, satelliteId: 'NOVA-03' }
    const response = {
      records: [record, other], total: 2, matched: 2, offset: 0, asOfId: 4,
      satelliteIds: ['ATLAS-01', 'NOVA-03'], statuses: ['healthy'],
    }
    let finishEarlierRequest
    const earlierRequest = new Promise((resolve) => { finishEarlierRequest = resolve })
    page.mockResolvedValueOnce(response).mockReturnValueOnce(earlierRequest)
      .mockResolvedValueOnce({ ...response, records: [other], matched: 1 })
    mount(App)
    await vi.waitFor(() => expect(rowIds()).toHaveLength(2))

    root.querySelector('thead th[aria-label="Altitude (km)"] button').click()
    await vi.waitFor(() => expect(page).toHaveBeenCalledTimes(2))
    change('#satellite-filter', 'nova')
    await vi.waitFor(() => expect(rowIds()).toEqual(['NOVA-03']))
    expect(page.mock.calls[1][1].aborted).toBe(true)

    finishEarlierRequest(response)
    await nextTick()
    expect(rowIds()).toEqual(['NOVA-03'])
  })

  it('combines multiple satellite IDs and statuses with search and clears all filters', async () => {
    vi.spyOn(telemetryApi, 'list').mockResolvedValue([
      record, { ...record, id: 4, satelliteId: 'ATLAS-02', status: 'critical' },
      { ...record, id: 5, satelliteId: 'NOVA-03', status: 'Critical' },
      { ...record, id: 6, satelliteId: 'ATLAS-01', status: 'warning' },
      { ...record, id: 7, satelliteId: 'ATLAS-03', status: 'critical' },
    ])
    mount(App)
    await vi.waitFor(() => expect(rowIds()).toHaveLength(5))

    change('#satellite-filter', 'atlas')
    const idTrigger = root.querySelector('.id-filter button')
    idTrigger.click()
    const idOptions = root.querySelectorAll('.id-filter input')
    expect([...idOptions].map((input) => input.value)).toEqual(['ATLAS-01', 'ATLAS-02', 'ATLAS-03', 'NOVA-03'])
    idOptions[0].click()
    await nextTick()
    idOptions[1].click()
    await nextTick()
    idOptions[3].click()
    await nextTick()

    const statusOptions = root.querySelectorAll('.status-filter input')
    expect([...statusOptions].map((input) => input.value)).toEqual(['critical', 'healthy', 'warning'])
    root.querySelector('.status-filter button').click()
    statusOptions[0].click()
    await nextTick()
    expect(rowIds()).toEqual(['ATLAS-02'])

    statusOptions[1].click()
    await nextTick()
    expect(rowIds()).toEqual(['ATLAS-01', 'ATLAS-02'])

    root.querySelector('.clear-button').click()
    await nextTick()
    expect(rowIds()).toHaveLength(5)
    expect(root.querySelector('input:checked')).toBeNull()
    expect(root.querySelector('#satellite-filter').value).toBe('')
  })

  it('sorts by altitude and reverses the order on a second click', async () => {
    vi.spyOn(telemetryApi, 'list').mockResolvedValue([
      record, { ...record, id: 4, satelliteId: 'NOVA-03', altitude: 721.6 },
    ])
    mount(App)
    await vi.waitFor(() => expect(rowIds()).toHaveLength(2))

    const altitude = root.querySelector('thead th[aria-label="Altitude (km)"] button')
    altitude.click()
    await nextTick()
    expect(rowIds()).toEqual(['ATLAS-01', 'NOVA-03'])
    expect(altitude.parentElement.getAttribute('aria-sort')).toBe('ascending')
    altitude.click()
    await nextTick()
    expect(rowIds()).toEqual(['NOVA-03', 'ATLAS-01'])
  })

  it('shows loading feedback, then offers retry after a list error', async () => {
    vi.spyOn(telemetryApi, 'list')
      .mockRejectedValueOnce(new Error('Connection failed.'))
      .mockResolvedValueOnce([record])
    mount(App)
    expect(root.textContent).toContain('Loading telemetry…')
    await vi.waitFor(() => expect(root.querySelector('[role="alert"]').textContent).toContain('Connection failed.'))

    root.querySelector('.load-error button').click()
    await vi.waitFor(() => expect(rowIds()).toEqual(['ATLAS-01']))
    expect(root.querySelector('[role="alert"]')).toBeNull()
  })
})

describe('dashboard record mutations', () => {
  it('calls bulk delete only after the checkbox confirms the chosen SCIDs', async () => {
    const other = { ...record, id: 4, satelliteId: 'NOVA-03' }
    const retained = { ...record, id: 5, satelliteId: 'VEGA-02' }
    const remove = vi.spyOn(telemetryApi, 'removeBulk').mockResolvedValue({ deleted: 1 })
    await mountDashboard([record, other, retained])
    root.querySelector('.bulk-delete-trigger').click()
    const scope = root.querySelector('[aria-labelledby="bulk-scope-title"]')
    const confirmation = root.querySelector('[aria-labelledby="bulk-confirm-title"]')
    expect(scope.open).toBe(true)
    expect(scope.querySelector('.multi-filter-trigger').textContent).toContain('All SCIDs')
    scope.querySelector('.multi-filter-trigger').click()
    scope.querySelector('input[value="ATLAS-01"]').click()
    await nextTick()
    scope.querySelector('input[value="NOVA-03"]').click()
    await nextTick()

    scope.querySelector('.danger').click()
    await nextTick()
    const submit = confirmation.querySelector('.danger')
    expect(confirmation.open).toBe(true)
    expect(confirmation.textContent).toContain('ATLAS-01, NOVA-03')
    expect(submit.disabled).toBe(true)
    expect(remove).not.toHaveBeenCalled()
    confirmation.querySelector('input[type="checkbox"]').click()
    await nextTick()
    submit.click()

    await vi.waitFor(() => expect(rowIds()).toEqual(['VEGA-02']))
    expect(remove.mock.calls).toEqual([['ATLAS-01'], ['NOVA-03']])
    expect(confirmation.open).toBe(false)
    expect(root.querySelector('.notice').textContent).toBe('Deleted 2 telemetry records.')
  })

  it('requires another confirmation before retrying the remaining SCIDs', async () => {
    const other = { ...record, id: 4, satelliteId: 'NOVA-03' }
    const remove = vi.spyOn(telemetryApi, 'removeBulk')
      .mockResolvedValueOnce({ deleted: 1 }).mockRejectedValueOnce(new Error('Delete failed.'))
      .mockResolvedValueOnce({ deleted: 1 })
    await mountDashboard([record, other])
    root.querySelector('.bulk-delete-trigger').click()
    const scope = root.querySelector('[aria-labelledby="bulk-scope-title"]')
    for (const input of scope.querySelectorAll('input[type="checkbox"]')) {
      input.click()
      await nextTick()
    }
    scope.querySelector('.danger').click()
    await nextTick()
    const confirmation = root.querySelector('[aria-labelledby="bulk-confirm-title"]')
    const checkbox = confirmation.querySelector('input[type="checkbox"]')
    const submit = confirmation.querySelector('.danger')
    checkbox.click()
    await nextTick()
    submit.click()
    await vi.waitFor(() => expect(confirmation.querySelector('[role="alert"]')?.textContent).toBe('Delete failed.'))
    expect(rowIds()).toEqual(['NOVA-03'])
    expect(checkbox.checked).toBe(false)
    expect(submit.disabled).toBe(true)

    checkbox.click()
    await nextTick()
    submit.click()
    await vi.waitFor(() => expect(rowIds()).toEqual([]))
    expect(remove.mock.calls).toEqual([['ATLAS-01'], ['NOVA-03'], ['NOVA-03']])
  })

  it('saves a new entry and displays the created record', async () => {
    const create = vi.spyOn(telemetryApi, 'create').mockResolvedValue(record)
    const dialog = await mountDashboard([])
    await fillAddDialog()
    expect(dialog.open).toBe(true)

    dialog.querySelector('button[type="submit"]').click()

    expect(create).toHaveBeenCalledExactlyOnceWith({
      satelliteId: record.satelliteId,
      timestamp: '2026-12-12T19:42:18.000Z',
      altitude: record.altitude,
      velocity: record.velocity,
      status: record.status,
    })
    await vi.waitFor(() => expect(rowIds()).toEqual([record.satelliteId]))
    expect(dialog.open).toBe(false)
    expect(root.querySelector('.notice').textContent).toBe('Telemetry entry added for ATLAS-01.')
  })

  it('keeps the form and its values available after a failed save', async () => {
    const create = vi.spyOn(telemetryApi, 'create')
      .mockRejectedValueOnce(new Error('Save failed.'))
      .mockResolvedValueOnce(record)
    const dialog = await mountDashboard([])
    await fillAddDialog()
    const save = dialog.querySelector('button[type="submit"]')
    save.click()

    await vi.waitFor(() => expect(dialog.querySelector('[role="alert"]')?.textContent).toBe('Save failed.'))
    expect(dialog.open).toBe(true)
    expect(rowIds()).toEqual([])
    expect(dialog.querySelector('#new-satellite').value).toBe(record.satelliteId)
    expect(dialog.querySelector('#new-altitude').valueAsNumber).toBe(record.altitude)

    save.click()
    await vi.waitFor(() => expect(rowIds()).toEqual([record.satelliteId]))
    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[1]).toEqual(create.mock.calls[0])
    expect(dialog.open).toBe(false)
  })

  it('deletes only the selected record after confirmation', async () => {
    const remove = vi.spyOn(telemetryApi, 'remove').mockResolvedValue()
    const other = { ...record, id: 4, timestamp: '2026-12-12T19:45:18Z' }
    const dialog = await mountDashboard([record, other])
    const targetButton = root.querySelector('button[aria-label*="19:42:18"]')

    targetButton.click()
    await nextTick()
    expect(dialog.open).toBe(true)
    expect(remove).not.toHaveBeenCalled()
    dialog.querySelector('.dialog-actions .secondary').click()
    await nextTick()
    expect(dialog.open).toBe(false)
    expect(rowIds()).toHaveLength(2)
    expect(remove).not.toHaveBeenCalled()

    targetButton.click()
    await nextTick()
    dialog.querySelector('.danger').click()

    expect(remove).toHaveBeenCalledExactlyOnceWith(record.id)
    await vi.waitFor(() => expect(rowIds()).toEqual([other.satelliteId]))
    expect(root.querySelector('tbody time').dateTime).toBe(other.timestamp)
    expect(dialog.open).toBe(false)
    expect(root.querySelector('.notice').textContent).toBe('Telemetry entry deleted for ATLAS-01.')
  })

  it('keeps the record and allows retry after a failed delete', async () => {
    const remove = vi.spyOn(telemetryApi, 'remove')
      .mockRejectedValueOnce(new Error('Delete failed.'))
      .mockResolvedValueOnce()
    const dialog = await mountDashboard([record])
    root.querySelector('.delete-button').click()
    await nextTick()
    const confirm = dialog.querySelector('.danger')
    confirm.click()

    await vi.waitFor(() => expect(dialog.querySelector('[role="alert"]')?.textContent).toBe('Delete failed.'))
    expect(dialog.open).toBe(true)
    expect(rowIds()).toEqual([record.satelliteId])

    confirm.click()
    await vi.waitFor(() => expect(rowIds()).toEqual([]))
    expect(remove.mock.calls).toEqual([[record.id], [record.id]])
    expect(dialog.open).toBe(false)
    expect(root.textContent).toContain('No telemetry records yet')
  })
})

describe('entry form', () => {
  it('prevents invalid submissions and emits trimmed, normalized telemetry', async () => {
    const onSave = vi.fn()
    mount(TelemetryForm, { onSave })
    const submit = () => root.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }))

    change('#new-altitude', '-1')
    submit()
    await nextTick()
    expect(onSave).not.toHaveBeenCalled()
    expect(root.textContent).toContain('Enter an altitude greater than zero.')
    expect(document.activeElement.id).toBe('new-satellite')

    change('#new-satellite', ' ATLAS-01 ')
    change('#new-timestamp', '2026-12-12T19:42:18')
    change('#new-altitude', '546.2')
    change('#new-velocity', '7.59')
    change('#new-status', 'healthy')
    submit()
    expect(onSave).toHaveBeenCalledWith({
      satelliteId: 'ATLAS-01', timestamp: '2026-12-12T19:42:18.000Z',
      altitude: 546.2, velocity: 7.59, status: 'healthy',
    })
  })

  it('rejects out-of-range calendar dates and non-finite measurements', () => {
    const { errors } = validateEntry({ ...record, timestamp: '2026-02-30T12:01', altitude: Infinity })
    expect(errors).toHaveProperty('timestamp')
    expect(errors).toHaveProperty('altitude')
  })
})

it('persists mock additions and deletions across independent list calls', async () => {
  const { id, ...payload } = record
  const createdResponse = await mockRequest('/telemetry', { method: 'POST', body: JSON.stringify(payload) })
  const created = await createdResponse.json()
  expect(createdResponse.status).toBe(201)

  const list = async () => (await mockRequest('/telemetry?satelliteId=ATLAS-01&status=healthy')).json()
  expect(await list()).toContainEqual(created)
  expect((await mockRequest(`/telemetry/${created.id}`, { method: 'DELETE' })).status).toBe(204)
  expect(await list()).not.toContainEqual(created)
})
