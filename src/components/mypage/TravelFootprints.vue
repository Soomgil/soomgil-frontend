<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import korea from '@svg-maps/south-korea'
import http from '@/api/http'

const regions:Record<string,[string,string,string]> = {
  seoul:['서울','location_city','#8050ba'], busan:['부산','sailing','#2374c4'],
  daegu:['대구','wb_sunny','#cf641f'], incheon:['인천','flight_takeoff','#3868b9'],
  gwangju:['광주','palette','#a84d80'], daejeon:['대전','science','#b47b13'],
  ulsan:['울산','waves','#258799'], sejong:['세종','menu_book','#a05290'],
  gyeonggi:['경기','fort','#7460c3'], gangwon:['강원','forest','#228067'],
  'north-chungcheong':['충북','landscape','#35828c'], 'south-chungcheong':['충남','temple_buddhist','#95619e'],
  'north-jeolla':['전북','temple_buddhist','#b0633b'], 'south-jeolla':['전남','agriculture','#608027'],
  'north-gyeongsang':['경북','account_balance','#ba5f4d'], 'south-gyeongsang':['경남','kayaking','#318190'],
  jeju:['제주','volcano','#d06326'],
}
const paths: {id:string;path:string}[] = korea.locations
const saved = ref<string[]>([])
const active = ref('')
const dialog = ref<HTMLDialogElement>()
const busy = ref(false)
const error = ref('')
const saveError = ref('')
let version = 0
async function load() {
  if (busy.value || dialog.value?.open) return
  const request = ++version
  try {
    const {data} = await http.get<string[]>('/me/footprints')
    if (request === version) {
      saved.value = data.filter(id => Object.hasOwn(regions,id))
      error.value = ''
    }
  } catch {
    if (request === version) error.value = '방문 기록을 불러오지 못했어요.'
  }
}
onMounted(() => { load(); window.addEventListener('focus',load) })
onUnmounted(() => window.removeEventListener('focus',load))
function open(id = '') {
  saveError.value = ''
  active.value = id
  dialog.value?.showModal()
}
async function save() {
  const region = active.value
  if (!region || busy.value) return
  saveError.value = ''
  ++version
  busy.value = true
  try {
    await http.patch('/me/footprints',{region,visited:!saved.value.includes(region)})
    saved.value = saved.value.includes(region)
      ? saved.value.filter(id => id !== region)
      : [region, ...saved.value]
    dialog.value?.close()
    error.value = ''
  } catch {
    saveError.value = '저장하지 못했어요. 다시 시도해 주세요.'
  } finally {
    busy.value = false
  }
  if (!saveError.value) await load()
}
</script>

<template>
  <section>
    <header><h2>여행 발자취</h2><button class="primary" @click="open()">＋ 방문 기록</button></header>
    <div class="book">
      <figure>
        <svg :viewBox="korea.viewBox" aria-label="시도별 방문 지도">
          <path v-for="p in paths" :key="p.id" :d="p.path" :style="{fill:saved.includes(p.id)?regions[p.id]?.[2]:undefined}" @click="open(p.id)">
            <title>{{ regions[p.id]?.[0] }}</title>
          </path>
        </svg>
        <figcaption>지도 색상 변경 · <a href="https://mapsvg.com/maps/south-korea">MapSVG</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
      </figure>
      <div class="collection">
        <small>나의 스탬프　{{ saved.length }} / 17</small>
        <h3>{{ saved.length ? saved.length+'개 지역을 다녀왔어요' : '첫 번째 스탬프를 찍어보세요' }}</h3>
        <p v-if="error" role="status">{{ error }} <button @click="load">다시 불러오기</button></p>
        <p v-else>지도에서 다녀온 지역을 선택하면 여권에 스탬프가 쌓여요.</p>
        <div class="stamps">
          <button v-for="id in saved" :key="id" :style="{color:regions[id]?.[2]}" @click="open(id)">
            <span class="material-symbols-rounded">{{ regions[id]?.[1] }}</span>{{ regions[id]?.[0] }}
          </button>
          <button v-if="saved.length<17" class="new" aria-label="방문 지역 추가" @click="open()">＋</button>
          <template v-if="!saved.length">
            <button v-for="id in ['seoul','busan','jeju']" :key="id" class="example" @click="open(id)">
              <span class="material-symbols-rounded">{{ regions[id]?.[1] }}</span>{{ regions[id]?.[0] }}
            </button>
          </template>
        </div>
      </div>
    </div>
    <dialog ref="dialog" aria-label="방문 지역 선택">
      <header><h2>방문 기록</h2><button aria-label="닫기" @click="dialog?.close()">✕</button></header>
      <p>다녀온 시도를 선택해 주세요. 체크된 지역은 이미 방문했어요.</p>
      <div class="choices">
        <button v-for="(region,id) in regions" :key="id" :aria-pressed="active===id" :disabled="busy" @click="active=String(id)">{{ saved.includes(String(id))?'✓ ':'' }}{{ region[0] }}</button>
      </div>
      <p v-if="saveError" role="status">{{ saveError }}</p>
      <button class="primary" :disabled="!active||busy" @click="save">{{ busy?'저장 중…':saved.includes(active)?regions[active]?.[0]+' 방문 기록 삭제':'다녀왔어요' }}</button>
    </dialog>
  </section>
</template>

<style scoped>
header,.book,.stamps{display:flex;align-items:center}
header{justify-content:space-between;margin-bottom:16px}
h2,h3{font-weight:850;font-size:clamp(20px,2vw,26px);letter-spacing:-.04em;margin:0}
.primary{background:#2369ef;color:white;font-weight:750;padding:11px 19px;border-radius:14px;font-size:14px}
button:disabled{opacity:.5}
.book{border:1px solid #e3e7f3;border-radius:26px;padding:24px;background:linear-gradient(110deg,#f8f8ff,white 54%);box-shadow:0 6px 24px #28366d08}
figure{width:42%;margin:0;text-align:center}
svg{height:290px;max-width:100%;margin:auto;display:block}
path{cursor:pointer;fill:#d8d7f8;stroke:white;stroke-width:2}
path:hover{fill:#9584ed;opacity:.77}
figcaption{font-size:10px;color:#65728b}
.collection{width:58%;padding:12px 4%;border-left:1px dashed #d8dbea}
small{color:#7156b6;font-weight:800}
h3{margin-top:10px}
p{font-size:14px;color:#61718a;margin:8px 0 20px;word-break:keep-all}
.stamps{gap:16px;flex-wrap:wrap;max-height:262px;overflow:auto;padding:6px}
.stamps button{border:3px double currentColor;outline:1px dashed currentColor;outline-offset:2px;background:color-mix(in srgb,currentColor 6%,white);width:clamp(68px,7vw,100px);aspect-ratio:1;border-radius:50%;font-weight:850;display:grid;place-content:center;transform:rotate(-6deg)}
.stamps button:nth-child(even){transform:rotate(6deg)}
.stamps button:hover{transform:rotate(0);background:white}
.stamps span{font-size:32px}
.stamps .new{color:#516ac4;border:0;font-size:28px}
.example{color:#a0aabe}
dialog{width:min(440px,92vw);border:0;border-radius:24px;color:#152847;background:white;padding:26px;margin:auto}
dialog::backdrop{background:#13224150;backdrop-filter:blur(4px)}
.choices{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-bottom:20px}
.choices button{padding:10px 0;border-radius:12px;background:#f3f6fc;font-weight:700;font-size:14px}
.choices [aria-pressed=true]{background:#e7e3ff;color:#553ab1;box-shadow:inset 0 0 0 2px #8065d9}
dialog .primary{width:100%}
@media(max-width:740px){.book{display:block;padding:18px}figure,.collection{width:100%;border:0;padding:0}svg{height:220px}.collection{margin-top:16px}.stamps{gap:12px}.stamps button{width:clamp(50px,15vw,80px);font-size:12px}.stamps span{font-size:23px}}
@media(prefers-reduced-motion:no-preference){.stamps button{animation:stamp .32s ease-out}@keyframes stamp{from{scale:1.2;opacity:0}70%{scale:.94}}}
</style>
