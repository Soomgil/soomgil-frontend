<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TripVoteCandidate } from '@/types/voting'

const props = defineProps<{ places: TripVoteCandidate[] }>()
const failed = ref(new Set<string>())
const photos = computed(() => props.places.filter(place =>
  place.thumbnailUrl && !failed.value.has(place.thumbnailUrl),
).slice(0, 3))
</script>

<template>
  <div class="postcards" :class="'count-' + photos.length">
    <div v-for="place in photos" :key="place.id" class="print">
      <img :src="place.thumbnailUrl!" :alt="place.name || '투표한 여행지'" @error="failed.add(place.thumbnailUrl!)" />
    </div>
    <div v-if="!photos.length" class="print" aria-hidden="true">
      <span class="material-symbols-rounded fallback">how_to_vote</span>
    </div>
    <span class="material-symbols-rounded heart" aria-hidden="true">favorite</span>
    <i aria-hidden="true">✦</i><i aria-hidden="true">✦</i>
  </div>
</template>

<style scoped>
.postcards {
  display:grid; place-items:center; position:relative; isolation:isolate;
  width:min(100%,320px); aspect-ratio:2.35; margin:auto;
}
.print {
  grid-area:1/1; width:37%; aspect-ratio:1; box-sizing:border-box; padding:5px 5px 15px;
  border-radius:9px; background:white; transform:rotate(-5deg);
  box-shadow:0 7px 15px #254e8024,0 1px 3px #24528312;
}
.print img,.fallback { width:100%; height:100%; object-fit:cover; display:block; border-radius:5px; }
.print .fallback { display:grid; place-items:center; font-size:48px; color:#2273dd; background:linear-gradient(140deg,#dcf4ff,#b9dcff); }
.count-3 .print:first-child { z-index:1; transform:translateY(-5%) rotate(-3deg); }
.count-3 .print:nth-child(2) { transform:translate(-65%,5%) rotate(-13deg); }
.count-3 .print:nth-child(3) { transform:translate(65%,5%) rotate(12deg); }
.count-2 .print:first-child { transform:translateX(-41%) rotate(-9deg); }
.count-2 .print:nth-child(2) { transform:translateX(41%) rotate(9deg); }
.postcards .heart {
  position:absolute; z-index:2; left:56%; bottom:0; color:#fa4372; font-size:40px;
  font-variation-settings:'FILL' 1; transform:rotate(12deg); -webkit-text-stroke:3px white;
  filter:drop-shadow(0 3px 3px #af275934);
}
.postcards i { position:absolute; left:9%; top:0; color:#ffba39; font:24px/1 sans-serif; }
.postcards i:last-child { left:auto; right:12%; top:2%; color:#57afff; font-size:17px; }
@media(prefers-reduced-motion:no-preference) {
  .postcards { animation:arrive .35s ease-out; }
  .postcards .heart { animation:stamp .45s .18s both; }
}
@keyframes arrive { from { opacity:0; transform:translateY(6px) } }
@keyframes stamp {
  0% { opacity:0; transform:rotate(20deg) scale(1.6) }
  55% { opacity:1; transform:rotate(10deg) scale(.9) }
  100% { transform:rotate(12deg) scale(1) }
}
</style>
