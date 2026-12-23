<script setup lang="ts">
import { ref } from 'vue'
import { formatUiText } from '@/i18n/ui-localizer'
import TripDateRangeDialog from './TripDateRangeDialog.vue'

defineProps<{ start: string; end: string; days: number; testId: string; calendarId: string }>()
const emit = defineEmits<{ apply: [start: string, end: string] }>()
const periodExpanded = defineModel<boolean>('expanded', { required: true })
const periodButton = ref<HTMLButtonElement>()

function foldPeriod() {
  periodExpanded.value = false
  periodButton.value?.focus({ preventScroll: true })
}

function revealCalendar(el: Element) {
  const fields = el.closest('.trip-fields, .modal-body')
  const button = periodButton.value
  if (!fields || !button || !periodExpanded.value) return
  const bounds = fields.getBoundingClientRect()
  const offset = Math.min(button.getBoundingClientRect().top - bounds.top - 8,
    el.getBoundingClientRect().bottom - bounds.bottom + 12)
  if (offset > 0) fields.scrollTop += offset
}

function apply(start: string, end: string) {
  emit('apply', start, end)
  foldPeriod()
}
</script>

<template>
  <button ref="periodButton" type="button" class="trip-period-card" :data-testid="testId"
    :aria-expanded="periodExpanded" :aria-controls="calendarId"
    @click="periodExpanded = !periodExpanded" @keydown.esc.stop="foldPeriod">
    <span class="material-symbols-rounded" aria-hidden="true">calendar_month</span>
    <span class="period-card-copy">
      <strong>{{ start ? `${start} → ${end || start}` : '출발일과 도착일을 선택하세요' }}</strong>
      <small v-if="start && days">{{ formatUiText('총 {0}일 여행', '{0}-day trip', [days]) }}</small>
    </span>
    <span class="material-symbols-rounded" aria-hidden="true">expand_more</span>
  </button>
  <Transition name="calendar-fold" @after-enter="revealCalendar">
    <div v-if="periodExpanded" :id="calendarId" class="period-calendar">
      <TripDateRangeDialog inline :start="start" :end="end"
        @apply="apply" @close="foldPeriod" />
    </div>
  </Transition>
</template>

<style scoped>
.trip-period-card { box-sizing:border-box; width:100%; min-height:48px; border:1px solid #dce3eb; padding:12px 15px; background:white; color:var(--ink); font:inherit; font-size:15px; font-weight:500; border-radius:13px }
.trip-period-card:focus-visible { outline:2px solid #5099f3; outline-offset:1px }
.trip-period-card:hover { border-color:#86b9df }
.period-card-copy strong { overflow-wrap:anywhere }
.trip-period-card span:first-child { color:var(--action-blue,#186dcc) }
.period-card-copy strong,.period-card-copy small { display:block; font-size:14px; font-weight:500 }
.period-card-copy { flex:1; min-width:0 }
.trip-period-card { display:flex; gap:10px; align-items:center; text-align:left; cursor:pointer }
.trip-period-card[aria-expanded=true] { border-radius:13px 13px 0 0; background:#f7faff; color:#195eab }
.trip-period-card[aria-expanded=true] > span:last-child { transform:rotate(180deg) }
.period-calendar { display:grid; grid-template-rows:1fr; margin-top:-8px; min-width:0 }
@media(prefers-reduced-motion:no-preference) {
  .trip-period-card > span:last-child { transition:transform .22s }
  .calendar-fold-enter-active,.calendar-fold-leave-active { transition:grid-template-rows .26s ease,opacity .2s ease }
  .calendar-fold-enter-from,.calendar-fold-leave-to { grid-template-rows:0fr; opacity:0 }
}
.period-card-copy small { color:var(--muted); font-size:12px }
@media(max-width:420px){.trip-period-card{gap:6px;padding:12px 8px}.period-card-copy strong{font-size:12px}}
</style>
