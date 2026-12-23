<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'

const props = defineProps<{ stories?: boolean; count:number; page:number; pages:number }>()
const emit = defineEmits<{close:[]; search:[]; move:[page:number]}>()
const query = defineModel<string>({required:true})
const dialog = ref<HTMLDialogElement>()
const list = ref<HTMLElement>()
onMounted(()=>dialog.value?.showModal?.())
watch(()=>[props.page,props.count],()=>{ if(list.value) list.value.scrollTop=0 })
</script>

<template>
  <dialog ref="dialog" class="archive" :class="{journal:stories}" :aria-label="stories?'내 여행기 모두 보기':'꼭 가고 싶은 장소 모두 보기'" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <div class="archive-panel">
      <header>
        <div class="row">
          <h2><span class="material-symbols-rounded" aria-hidden="true">{{ stories?'auto_stories':'star' }}</span>{{ stories?'내 여행기':'꼭 가고 싶은 장소' }}</h2>
          <button aria-label="닫기" @click="emit('close')"><span class="material-symbols-rounded">close</span></button>
        </div>
        <form role="search" @submit.prevent="emit('search'); list && (list.scrollTop=0)">
          <input type="search" v-model="query" :placeholder="stories?'제목, 지역, 태그로 검색':'장소명, 지역, 태그로 검색'" :aria-label="stories?'여행기 검색':'장소 검색'" @search="emit('search')">
          <button aria-label="검색"><span class="material-symbols-rounded">search</span></button>
        </form>
      </header>
      <div ref="list" class="archive-list">
        <div v-if="count" class="tiles" :class="{few: count <= 2}"><slot/></div>
        <p v-else role="status">검색 조건에 맞는 {{ stories?'여행기가':'장소가' }} 없어요.</p>
      </div>
      <nav v-if="pages>1" aria-label="페이지 이동">
        <small>총 {{ count }}{{ stories?'편':'곳' }}</small>
        <button :disabled="page===1" aria-label="이전 페이지" @click="emit('move',page-1)">‹</button>
        <b aria-live="polite">{{ page }} / {{ pages }}</b>
        <button :disabled="page===pages" aria-label="다음 페이지" @click="emit('move',page+1)">›</button>
      </nav>
    </div>
  </dialog>
</template>

<style scoped>
:global(body:has(dialog.archive[open])){overflow:hidden}
.archive{--tint:#e7f5ff;--color:#2265bd;width:min(1100px,94vw);max-width:none;max-height:none;border:0;padding:0;background:white;border-radius:26px;margin:auto;color:#142b48;box-shadow:0 24px 76px #0f27532b}
.archive::backdrop{background:#0c254d60;backdrop-filter:blur(5px)}
.journal{--tint:#f1ebff;--color:#7156b7;width:min(930px,94vw)}
.archive-panel{display:grid;grid-template-rows:auto minmax(0,1fr) auto;height:min(800px,90dvh)}
header{padding:22px 28px;background:linear-gradient(120deg,var(--tint),#f8fbff)}
.row,h2,form,nav,button{display:flex;align-items:center;justify-content:center;gap:10px}
.row{justify-content:space-between;margin-bottom:14px}
h2{font-size:clamp(19px,3vw,25px);font-weight:850;margin:0;letter-spacing:-.04em}
h2 span{color:#ffb600;font-variation-settings:'FILL' 1;font-size:28px}
.journal h2 span{color:var(--color)}
button{width:38px;height:38px;border-radius:50%;background:white;color:var(--color)}
button:disabled{opacity:.35}
button:hover:enabled{background:var(--tint)}
form{padding:3px 5px 3px 16px;background:white;border-radius:15px;border:1px solid #dce5f4}
form:focus-within{border-color:var(--color)}
input{min-width:0;flex:1;font-size:15px;background:none;border:none;outline:none}
.archive-list{overflow:auto;overscroll-behavior:contain;padding:24px 28px}
.tiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:20px 14px}
.journal .tiles{grid-template-columns:repeat(3,minmax(0,1fr))}
p{text-align:center;margin:10% auto;color:#607088}
nav{position:relative;border-top:1px solid #edf1f7;padding:10px;gap:14px;font-size:14px}
nav button{background:#f6f8fc;font-size:24px}
small{position:absolute;left:28px;color:#5a708a;font-size:14px}
.journal .archive-panel{height:auto;max-height:min(800px,90dvh)}
.journal .tiles.few{grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr))}
.journal .tiles.few:has(>:only-child){max-width:460px;margin:auto}
.journal:has(.tiles.few>:only-child){width:min(520px,94vw)}
@media(max-width:940px){.tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:680px){.tiles,.journal .tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 10px}.list,header{padding:16px}small{left:16px;font-size:12px}}
@media(max-width:480px){.journal .tiles{grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:no-preference){dialog[open]{animation:appear .25s ease-out}@keyframes appear{from{opacity:0;transform:translateY(12px)}}}
</style>
