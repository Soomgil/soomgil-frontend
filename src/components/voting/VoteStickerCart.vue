<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useVotingStore } from '@/stores/voting.store'
import type { TripVoteCandidate } from '@/types/voting'

/**
 * 지금까지 붙인 스티커를 장바구니처럼 모아 보여주는 패널.
 * 남은 스티커, 후보별 개수 조절, 제출까지 여기서 처리한다.
 */
const props = defineProps<{
  candidates: TripVoteCandidate[]
}>()

const emit = defineEmits<{
  submit: []
}>()

const voting = useVotingStore()

/** 스티커가 붙은 후보만, 붙인 순서대로. */
const rows = computed(() =>
  voting.draftPlacements
    .map((placement) => {
      const candidate = props.candidates.find((item) => item.id === placement.candidateId)
      return candidate ? { candidate, count: placement.stickerCount } : null
    })
    .filter((row): row is { candidate: TripVoteCandidate; count: number } => row !== null),
)

const previous = ref<{ id: string; count: number }[]>([])
watch([() => voting.session?.id, () => voting.usedStickerCount], ([id, used], [oldId]) => {
  if (id !== oldId || used > 0) previous.value = []
}, { flush: 'sync' })

function reset() {
  const snapshot = rows.value.map(row => ({ id: row.candidate.id, count: row.count }))
  voting.resetStickers()
  previous.value = snapshot
}

function undoReset() {
  const snapshot = previous.value
  previous.value = []
  for (const { id, count } of snapshot) {
    if (props.candidates.some(candidate => candidate.id === id)) {
      for (let i = 0; i < count; i++) voting.placeSticker(id)
    }
  }
}
</script>

<template>
  <aside class="vote-cart" data-testid="vote-tray">
    <div class="vote-cart__remaining" data-testid="vote-remaining" role="status">
      <span class="material-symbols-rounded" aria-hidden="true">favorite</span>
      남은 스티커
      <span class="vote-cart__total"><strong>{{ voting.remainingStickerCount }}</strong> / {{ voting.stickerAllowance }}</span>
    </div>
    <header class="vote-cart__header">
      <h2 class="vote-cart__title">내가 고른 곳 <strong>{{ rows.length }}</strong></h2>
      <button v-if="rows.length" type="button" class="vote-cart__reset" data-testid="vote-reset"
        :disabled="voting.submitting" @click="reset">
        <span class="material-symbols-rounded" aria-hidden="true">restart_alt</span>모두 회수
      </button>
    </header>
    <div v-if="!rows.length" class="vote-cart__empty" data-testid="cart-empty">
      <template v-if="previous.length">
        <span role="status">스티커를 모두 회수했어요.</span>
        <button type="button" class="vote-cart__undo" data-testid="vote-undo" @click="undoReset">되돌리기</button>
      </template>
      <template v-else>
        <span class="material-symbols-rounded" aria-hidden="true">add_location_alt</span>
        스티커를 붙이면 여기에 모여요
      </template>
    </div>
    <ul v-else class="vote-cart__list">
      <li v-for="row in rows" :key="row.candidate.id" class="vote-cart__item" data-testid="cart-item">
        <img
          v-if="row.candidate.thumbnailUrl"
          :src="row.candidate.thumbnailUrl"
          :alt="row.candidate.name ?? '후보 썸네일'"
          class="vote-cart__thumb"
        />
        <span v-else class="vote-cart__thumb vote-cart__thumb--empty">
          <span class="material-symbols-rounded" aria-hidden="true">landscape</span>
        </span>

        <span class="vote-cart__name">{{ row.candidate.name ?? '이름 미상' }}</span>

        <div class="vote-cart__stepper">
          <button
            type="button"
            data-testid="cart-minus"
            :aria-label="(row.candidate.name ?? '후보') + ' 스티커 회수'"
            :disabled="voting.submitting"
            @click="voting.withdrawSticker(row.candidate.id)"
          >
            <span class="material-symbols-rounded" aria-hidden="true">remove</span>
          </button>
          <strong data-testid="cart-count">{{ row.count }}</strong>
          <button
            type="button"
            data-testid="cart-plus"
            :aria-label="(row.candidate.name ?? '후보') + ' 스티커 추가'"
            :disabled="voting.submitting || voting.remainingStickerCount === 0"
            @click="voting.placeSticker(row.candidate.id)"
          >
            <span class="material-symbols-rounded" aria-hidden="true">add</span>
          </button>
        </div>
      </li>
    </ul>

    <div class="vote-cart__footer">
      <p v-if="rows.length" id="vote-submit-note" class="vote-cart__hint">
        <span class="material-symbols-rounded" aria-hidden="true">lock</span>
        제출 후에는 변경할 수 없어요
      </p>
    <button
      type="button"
      class="vote-cart__submit"
      data-testid="vote-submit"
      :aria-describedby="rows.length ? 'vote-submit-note' : undefined"
      :disabled="!voting.canSubmit || voting.submitting"
      @click="emit('submit')"
    >
      <span class="material-symbols-rounded" aria-hidden="true">check_circle</span>
      {{ voting.submitting ? '제출 중…' : voting.usedStickerCount > 0 ? '제출하기' : '스티커를 붙여주세요' }}
    </button>
    </div>
  </aside>
</template>

<style scoped>
.vote-cart {
  display:flex; flex-direction:column; min-width:0; gap:10px; padding:16px;
  background:#f6faff; border:1px solid #dce8f5; border-radius:18px;
  color:#173655; box-sizing:border-box;
}
.vote-cart__header,.vote-cart__item,.vote-cart__stepper,.vote-cart button {
  display:flex; align-items:center; gap:6px;
}
.vote-cart__header { flex-wrap:wrap; justify-content:space-between; }
.vote-cart__title { margin:0; font-size:15px; letter-spacing:-.04em; font-weight:800; }
.vote-cart__title strong { color:#1767cf; }
.vote-cart__remaining {
  display:flex; align-items:center; gap:7px; padding:0 0 12px;
  border-bottom:1px solid #dce7f4; font-size:14px; font-weight:750;
}
.vote-cart__remaining .material-symbols-rounded { font-size:19px; font-variation-settings:'FILL' 1; color:#d62c62; }
.vote-cart__total { margin-left:auto; color:#56708b; font-variant-numeric:tabular-nums; }
.vote-cart__total strong { font-size:21px; color:#c52656; }
.vote-cart__header { min-height:34px; }
.vote-cart__empty {
  display:grid; place-items:center; align-content:center; min-height:84px; gap:8px;
  margin:0; font-size:13px; text-align:center; color:#57728b;
}
.vote-cart__empty .material-symbols-rounded { font-size:32px; color:#619bdf; }
.vote-cart__list { margin:0; padding:0; list-style:none; overflow:auto; max-height:250px; scrollbar-width:thin; }
.vote-cart__item { padding:9px 0; gap:8px; }
.vote-cart__item + .vote-cart__item { border-top:1px solid #e1ecf6; }
.vote-cart__thumb { width:36px; height:36px; border-radius:10px; object-fit:cover; flex:none; }
.vote-cart__thumb--empty { display:grid; place-items:center; background:#e0edfb; color:#698eb3; }
.vote-cart__name { min-width:0; flex:1; font-size:13px; font-weight:750; overflow-wrap:anywhere; }
.vote-cart__stepper { gap:2px; border:1px solid #dbe7f3; background:white; border-radius:11px; }
.vote-cart__stepper strong { min-width:18px; text-align:center; font-size:13px; }
.vote-cart button { border:0; justify-content:center; cursor:pointer; font:inherit; color:#185baf; background:transparent; font-size:13px; font-weight:700; }
.vote-cart button:disabled { color:#97aabd; cursor:not-allowed; }
.vote-cart button:focus-visible { outline:2px solid #328be0; outline-offset:-2px; }
.vote-cart__stepper button { width:28px; height:30px; padding:0; border-radius:10px; }
.vote-cart button .material-symbols-rounded { font-size:18px; }
.vote-cart .vote-cart__reset { gap:3px; min-height:34px; padding:0 5px; border-radius:9px; font-size:12px; color:#506980; }
.vote-cart button:hover:not(:disabled) { background:#e3efff; }
.vote-cart .vote-cart__submit { width:100%; height:var(--dialog-control); color:white; background:var(--action-blue); border-radius:var(--dialog-control-radius); font-size:15px; }
.vote-cart .vote-cart__submit:hover:not(:disabled) { background:var(--action-blue-hover); }
.vote-cart .vote-cart__submit:disabled { color:#526980; background:#e2ecf6; }
.vote-cart .vote-cart__undo { min-height:36px; padding:0 14px; background:#e4efff; border-radius:10px; }
.vote-cart__footer { display:grid; gap:9px; padding-top:12px; border-top:1px solid #dce7f4; }
.vote-cart__hint .material-symbols-rounded { font-size:15px; }
.vote-cart__hint { display:flex; justify-content:center; align-items:center; gap:4px; margin:0; text-align:center; font-size:12px; color:#526980; }
@media(max-width:760px) {
  .vote-cart { padding:12px; gap:7px; }
  .vote-cart__empty { min-height:34px; }
  .vote-cart__empty .material-symbols-rounded { display:none; }
  .vote-cart__stepper button { width:36px; height:38px; }
}
</style>
