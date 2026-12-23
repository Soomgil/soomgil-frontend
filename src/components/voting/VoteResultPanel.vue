<script setup lang="ts">
import VoteSummary from './VoteSummary.vue'
import { computed, ref, watch, nextTick } from 'vue'
import type { TripVoteSessionDetail, TripVoteSessionResult } from '@/types/voting'

const props = defineProps<{
  session: TripVoteSessionDetail | null
  result: TripVoteSessionResult | null
}>()

/** 결과 API가 아직 없으면 세션 후보의 종료 후 집계로 그린다. */
const rows = computed(() => {
  if (props.result) {
    return [...props.result.results].sort((a, b) => b.stickerCount - a.stickerCount || (a.selectedRank ?? Infinity) - (b.selectedRank ?? Infinity)).map((item) => ({
      id: item.candidateId,
      name: item.name,
      thumbnailUrl: item.thumbnailUrl,
      stickerCount: item.stickerCount,
      selected: item.selected,
      selectedRank: item.selectedRank,
      addedToItinerary: item.itineraryOutcome === 'ADDED',
      alreadyInItinerary: item.itineraryOutcome === 'SKIPPED_DUPLICATE',
    }))
  }
  return [...(props.session?.candidates ?? [])]
    .sort((a, b) => (b.stickerCount ?? 0) - (a.stickerCount ?? 0) || a.rank - b.rank)
    .map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      thumbnailUrl: candidate.thumbnailUrl,
      stickerCount: candidate.stickerCount ?? 0,
      selected: false,
      selectedRank: null as number | null,
      addedToItinerary: false,
      alreadyInItinerary: false,
    }))
})

const showAll = ref(false)
const resultList = ref<HTMLElement | null>(null)
const brokenImages = ref(new Set<string>())
const displayedRows = computed(() => showAll.value ? rows.value : rows.value.slice(0, 5))
watch(() => props.result?.sessionId ?? props.session?.id, () => { showAll.value = false; brokenImages.value = new Set() })
async function toggleResults() {
  showAll.value = !showAll.value
  await nextTick()
  resultList.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
}
</script>

<template>
  <div class="vote-result">
    <header class="vote-result__header">
      <p v-if="rows.length">투표 결과 · 스티커 많은 순</p>
      <h2>{{ rows.length ? '함께 고른 여행지를 확인해보세요' : '투표 결과' }}</h2>
    </header>
    <VoteSummary v-if="rows.length" :items="[
      { label: '전체 후보', value: rows.length + '곳' },
      { label: '총 스티커', value: rows.reduce((sum, row) => sum + row.stickerCount, 0) + '개' },
      ...(result ? [{ label: '선정된 장소', value: rows.filter(row => row.selected).length + '곳' }] : []),
    ]" />
    <p v-if="!rows.length" class="vote-result__empty">아직 표시할 투표 결과가 없어요.</p>
    <ul v-else ref="resultList" class="vote-result__list" :class="{ 'is-overview': !showAll && rows.length > 5 }" data-testid="result-list" aria-label="득표순 여행지">
      <li v-for="(row, index) in displayedRows" :key="row.id" class="vote-result__row"
        :class="{
          selected: row.selected,
          'is-top-three': !showAll && index < 3,
          'is-winner': !showAll && index === 0 && row.stickerCount > 0,
          'is-runner-up': !showAll && index > 0 && index < 3,
          'is-second': !showAll && index === 1,
          'is-third': !showAll && index === 2,
          'is-compact': !showAll && index > 0,
        }" data-testid="result-row">
        <span class="vote-result__rank">{{ index + 1 }}<span class="sr-only">위</span></span>
        <div class="vote-result__media">
          <img v-if="row.thumbnailUrl && !brokenImages.has(row.id)" :src="row.thumbnailUrl" :alt="row.name ?? '여행지'" :loading="index === 0 ? 'eager' : 'lazy'" @error="brokenImages.add(row.id)" />
          <span v-else class="material-symbols-rounded" aria-hidden="true">landscape</span>
        </div>
        <div class="vote-result__body">
          <strong class="vote-result__name" :title="row.name ?? undefined">{{ row.name || '이름 없는 여행지' }}</strong>
          <span v-if="row.selected" class="vote-result__selected" :class="{ 'sr-only': !showAll && rows.length > 5 }">
            선정
            <span v-if="row.addedToItinerary" data-testid="result-added"> · 일차 미정에 추가됨</span>
            <span v-else-if="row.alreadyInItinerary" data-testid="result-dup"> · 이미 일정에 있어요</span>
          </span>
        </div>
        <span class="vote-result__count" data-testid="result-sticker-count"><span class="material-symbols-rounded" aria-hidden="true">favorite</span>{{ row.stickerCount }}<small>개</small></span>
      </li>
    </ul>
    <div v-if="rows.length > 5 || $slots.actions" class="vote-result__tools">
      <button v-if="rows.length > 5" type="button" :aria-expanded="showAll" class="vote-result__all" data-testid="result-toggle-all" @click="toggleResults">
        {{ showAll ? '상위 5곳만 보기' : `전체 ${rows.length}곳 보기` }}
        <span class="material-symbols-rounded" aria-hidden="true">{{ showAll ? 'expand_less' : 'expand_more' }}</span>
      </button>
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
.vote-result { display:flex; flex-direction:column; gap:16px; color:#35465a; }
.vote-result__header { display:grid; gap:5px; padding:2px 2px 4px; }
.vote-result__header p { margin:0; color:#5d89aa; font-size:10px; font-weight:800; line-height:1.4; letter-spacing:.14em; }
.vote-result__header h2 { margin:0; color:#35465a; font-family:'Noto Serif KR',Batang,serif; font-size:23px; font-weight:600; line-height:1.4; letter-spacing:-.02em; }
.vote-result__header span { color:#647c92; font-size:12px; line-height:1.65; }
.vote-result__list { display:flex; flex-direction:column; gap:10px; list-style:none; padding:0; margin:0; }
.vote-result__row { position:relative; display:flex; align-items:center; gap:14px; padding:12px 16px; border:1px solid #e4edf5; border-radius:14px; background:#fff; }
.vote-result__rank { flex:none; width:25px; text-align:center; color:#647c92; font-size:14px; font-weight:800; }
.vote-result__media { flex:none; width:52px; height:52px; display:grid; place-items:center; overflow:hidden; border-radius:10px; background:#eaf4ff; color:#87accb; }
.vote-result__media img { width:100%; height:100%; object-fit:cover; }
.vote-result__body { flex:1; min-width:0; display:flex; flex-direction:column; align-items:flex-start; gap:4px; }
.vote-result__name { font-size:15px; overflow-wrap:anywhere; }
.vote-result__selected { display:inline-block; word-break:keep-all; padding:3px 7px; border-radius:6px; background:#eaf4ff; color:#287cbd; font-size:10px; font-weight:700; }
.vote-result__count { flex:none; display:flex; align-items:center; gap:4px; color:#328be0; font-size:18px; font-weight:800; white-space:nowrap; }
.vote-result__count .material-symbols-rounded { font-size:17px; font-variation-settings:'FILL' 1; }
.vote-result__count small { font-size:11px; font-weight:500; }
.is-overview .vote-result__row { gap:10px; padding:9px 12px; }
.is-overview .vote-result__media { width:46px; height:46px; }
.is-overview .vote-result__name { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.vote-result__row.is-winner { background:#f2f8ff; border-color:#b7d9ff; }
.is-winner .vote-result__rank { display:grid; place-items:center; height:25px; width:25px; border-radius:50%; background:#ffdf80; color:#754400; }
.vote-result__count { min-width:3.8em; justify-content:flex-end; font-size:16px; font-variant-numeric:tabular-nums; }
.vote-result__all { display:flex; align-items:center; justify-content:center; gap:8px; min-height:46px; border:1px solid #c6dff4; border-radius:12px; background:#fff; color:#287cbd; font:inherit; font-size:13px; font-weight:700; cursor:pointer; }
.vote-result__all:hover { background:#eaf4ff; }
.vote-result__all:focus-visible { outline:3px solid #9bcdf6; outline-offset:2px; }
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
@media(max-width:520px) {
 .vote-result__row { gap:8px; padding:10px; }
 .is-overview .vote-result__row { gap:7px; padding:8px; }
 .vote-result__row .vote-result__media { width:38px; height:38px; }
 .vote-result__header h2 { font-size:20px; }
 .vote-result__rank { width:25px; }
 .vote-result__count { font-size:16px; }
}

.vote-result__header h2,.vote-result__row .vote-result__name{font-family:inherit;color:#133557;letter-spacing:-.035em}
.vote-result__header p{color:#176dca;letter-spacing:0}


.vote-result__tools { display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:6px 14px; margin-inline:var(--gutter,0); }
.vote-result .vote-result__tools .vote-result__all { margin:0; padding:0 12px; gap:4px; min-height:40px; border:none; background:#edf5ff; color:#185bb8; }
.vote-result .vote-result__tools .vote-result__all:hover { background:#dcecff; }
.vote-result__all .material-symbols-rounded { font-size:18px; }
</style>
