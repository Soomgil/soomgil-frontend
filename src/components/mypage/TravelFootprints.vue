<script setup lang="ts">
import { computed, ref, nextTick, onMounted, onUnmounted } from 'vue'
import korea from '@svg-maps/south-korea'
import http from '@/api/http'

const regions:Record<string,[string,string]> = {
  seoul:['서울','남산서울타워'], busan:['부산','광안대교와 해변열차'],
  daegu:['대구','팔공산 케이블카'], incheon:['인천','인천국제공항'],
  gwangju:['광주','무등산 주상절리와 예술의 거리'], daejeon:['대전','엑스포 한빛탑'],
  ulsan:['울산','장생포 고래'], sejong:['세종','세종호수공원 수상무대'],
  gyeonggi:['경기','수원 화성'], gangwon:['강원','설악산 설경'],
  'north-chungcheong':['충북','단양 도담삼봉'], 'south-chungcheong':['충남','부여 정림사지 오층석탑'],
  'north-jeolla':['전북','전주 한옥마을'], 'south-jeolla':['전남','보성 차밭'],
  'north-gyeongsang':['경북','경주 첨성대'], 'south-gyeongsang':['경남','거제 바람의 언덕'],
  jeju:['제주','돌하르방과 성산일출봉'],
}
const paths: {id:string;path:string}[] = korea.locations
const props = defineProps<{ readOnly?: boolean; footprints?: string[] }>()
const mine = ref<string[]>([])
const saved = computed(() => props.readOnly
  ? [...new Set(props.footprints ?? [])].filter(id => Object.hasOwn(regions,id))
  : mine.value)
const stamps = ref<HTMLElement>()
const moreBelow = ref(true)
function updateScrollHint() {
  const el = stamps.value
  moreBelow.value = !!el && el.scrollHeight - el.clientHeight - el.scrollTop > 2
}
function nextRow() {
  const el = stamps.value
  if (!el) return
  const step = el.children[3]!.getBoundingClientRect().top - el.children[0]!.getBoundingClientRect().top
  el.scrollBy({ top: step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}
let observer: ResizeObserver | undefined
onMounted(() => {
  if (stamps.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(updateScrollHint)
    observer.observe(stamps.value)
  }
})
onUnmounted(() => observer?.disconnect())
const active = ref('')
const dialog = ref<HTMLDialogElement>()
const busy = ref(false)
const error = ref('')
const saveError = ref('')
let version = 0
async function load() {
  if (props.readOnly || busy.value || dialog.value?.open) return
  const request = ++version
  try {
    const {data} = await http.get<string[]>('/me/footprints')
    if (request === version) {
      mine.value = data.filter(id => Object.hasOwn(regions,id))
      error.value = ''
    }
  } catch {
    if (request === version) error.value = '방문 기록을 불러오지 못했어요.'
  }
}
onMounted(() => { if (props.readOnly) return; load(); window.addEventListener('focus',load) })
onUnmounted(() => window.removeEventListener('focus',load))
function open(id = '') {
  saveError.value = ''
  active.value = id
  dialog.value?.showModal()
}
const imprint = ref('')
async function revealStamp(id: string) {
  if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) imprint.value = id
  await nextTick()
  const target = stamps.value?.querySelector<HTMLElement>('[data-region="' + id + '"]')
  target?.scrollIntoView?.({ block:'nearest', behavior:'instant' })
}

async function save() {
  const region = active.value
  if (props.readOnly || !region || busy.value) return
  saveError.value = ''
  ++version
  busy.value = true
  try {
    const visited = !saved.value.includes(region)
    await http.patch('/me/footprints',{region,visited})
    mine.value = saved.value.includes(region)
      ? saved.value.filter(id => id !== region)
      : [region, ...saved.value]
    dialog.value?.close()
    imprint.value = ''
    if (visited) void revealStamp(region)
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
    <header><h2>여행 발자취</h2><button v-if="!readOnly" class="primary" @click="open()">＋ 방문 기록</button></header>
    <div class="book">
      <figure>
        <svg :viewBox="korea.viewBox" aria-label="시도별 방문 지도">
          <path v-for="p in paths" :key="p.id" :d="p.path" :class="{ visited: saved.includes(p.id) }" @click="open(p.id)">
            <title>{{ regions[p.id]?.[0] }}{{ saved.includes(p.id) ? ' · 다녀온 곳' : '' }}</title>
          </path>
        </svg>
        <div class="map-legend" aria-hidden="true"><span class="visited">다녀온 곳</span><span>안 간 곳</span></div>
        <figcaption>지도 색상 변경 · <a href="https://mapsvg.com/maps/south-korea">MapSVG</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></figcaption>
      </figure>
      <div class="collection">
        <small>{{ readOnly ? '여행 스탬프' : '나의 스탬프' }}　{{ saved.length }} / 17</small>
        <h3>{{ saved.length ? saved.length+'개 지역을 다녀왔어요' : readOnly ? '아직 방문 기록이 없어요' : '첫 번째 스탬프를 찍어보세요' }}</h3>
        <p v-if="error" role="status">{{ error }} <button @click="load">다시 불러오기</button></p>
        <p v-else-if="readOnly">색이 있는 스탬프는 이 여행자가 다녀온 지역이에요.</p>
        <p v-else>다녀온 지역을 선택하면 회색 스탬프에 색이 채워져요.</p>
        <div class="stamp-window" :class="{ 'has-more': moreBelow }">
          <div ref="stamps" class="stamps" @scroll.passive="updateScrollHint">
            <button v-for="(region,id) in regions" :key="id" :data-region="id" :class="{ unvisited: !saved.includes(id), imprint: imprint === id }"
              :aria-label="region[0] + (saved.includes(id) ? ' 방문 완료' : ' 미방문')"
              :title="region[1]" @click="open(id)">
              <img :src="`/stamps/${id}.webp`" alt="" @animationend="imprint === id && (imprint = '')">{{ region[0] }}
            </button>
          </div>
          <button v-if="moreBelow" class="next-row" aria-label="다음 스탬프 보기" @click="nextRow">
            <span class="material-symbols-rounded" aria-hidden="true">keyboard_arrow_down</span>
          </button>
        </div>
      </div>
    </div>
    <dialog ref="dialog" :aria-label="readOnly ? '여행 스탬프' : '방문 지역 선택'">
      <header><h2>{{ readOnly ? '여행 스탬프' : '방문 기록' }}</h2><button aria-label="닫기" @click="dialog?.close()">✕</button></header>
      <p v-if="!readOnly">다녀온 시도를 선택해 주세요. 체크된 지역은 이미 방문했어요.</p>
      <div v-if="active" class="stamp-preview" aria-live="polite">
        <img :src="`/stamps/${active}.webp`" alt="">
        <div><small>{{ regions[active]?.[0] }}</small><strong>{{ regions[active]?.[1] }}</strong></div>
      </div>
      <p v-if="readOnly">{{ saved.includes(active) ? '다녀온 지역이에요.' : '아직 방문 기록이 없는 지역이에요.' }}</p>
      <div v-else class="choices">
        <button v-for="(region,id) in regions" :key="id" :aria-pressed="active===id" :disabled="busy" @click="active=String(id)">{{ saved.includes(String(id))?'✓ ':'' }}{{ region[0] }}</button>
      </div>
      <p v-if="saveError" role="status">{{ saveError }}</p>
      <button v-if="!readOnly" class="primary" :disabled="!active||busy" @click="save">{{ busy?'저장 중…':saved.includes(active)?regions[active]?.[0]+' 방문 기록 삭제':'다녀왔어요' }}</button>
    </dialog>
  </section>
</template>

<style scoped>
header,.book,.stamps{display:flex;align-items:center}
header{justify-content:space-between;margin-bottom:16px}
h2,h3{font:600 clamp(21px,2vw,28px)/1.35 var(--serif,serif);letter-spacing:-.04em;margin:0}
.primary{background:var(--action-blue);color:white;font-weight:750;padding:11px 19px;border-radius:14px;font-size:14px}
button:disabled{opacity:.5}
.book{border:1px solid #e3e7f3;border-radius:26px;padding:24px;background:linear-gradient(110deg,var(--paper,#f6f8fa),white 56%);box-shadow:0 6px 24px #28366d08}
figure{width:42%;margin:0;text-align:center}
svg{height:460px;max-width:100%;margin:auto;display:block}
path{cursor:pointer;fill:#dbe5ef;stroke:white;stroke-width:2;transition:fill .16s}
path:hover{fill:#c3d3e3}
path.visited{fill:var(--accent)}
path.visited:hover{fill:var(--action-blue-hover)}
.map-legend{display:flex;justify-content:center;gap:18px;margin:12px 0 8px;font-size:13px;font-weight:700;color:#4d6078}
.map-legend span{display:flex;align-items:center;gap:6px}
.map-legend span::before{content:'';width:12px;height:12px;border-radius:4px;background:#dbe5ef}
.map-legend .visited::before{background:var(--accent)}
figcaption{font-size:10px;color:#65728b}
.collection{width:58%;padding:12px 4%;border-left:1px dashed #d8dbea}
small{color:var(--action-blue);font-weight:800}
h3{margin-top:10px}
p{font-size:14px;color:#61718a;margin:8px 0 20px;word-break:keep-all}
.stamps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 12px;place-items:start center;max-height:calc(2 * min(128px, (100cqw - 36px) / 3) + 140px);overflow:auto;scrollbar-width:none;padding:6px;scroll-snap-type:y proximity;scroll-padding:18px 6px 58px}
.stamps button{width:100%;max-width:128px;scroll-snap-align:start;display:grid;justify-items:center;gap:6px;font-size:15px;line-height:24px;color:#293f5e;font-weight:750;cursor:pointer;border-radius:12px}
.stamps img,.stamp-preview img{display:block;aspect-ratio:1;border-radius:50%;box-shadow:0 3px 6px #2442691c}
.stamps img{width:100%}
.stamps button:hover img{box-shadow:0 0 0 3px #cae4ff}
.stamp-window{position:relative;container-type:inline-size}
.stamps::-webkit-scrollbar{display:none}
.stamps .unvisited{color:#65748a}
.stamps .unvisited img{filter:grayscale(1);opacity:.52}
.has-more .stamps{mask-image:linear-gradient(black calc(100% - 54px),transparent)}
.next-row{position:absolute;bottom:4px;left:50%;transform:translateX(-50%);display:grid;place-items:center;width:38px;height:38px;border-radius:50%;color:var(--accent);background:white;border:1px solid #d8e7fb;box-shadow:0 3px 10px #16356220;cursor:pointer}
.next-row:hover{background:#eff7ff}
.stamp-preview{display:flex;align-items:center;gap:16px;margin-bottom:16px;padding:12px;background:#f2f8ff;border-radius:18px}
.stamp-preview img{width:88px}
.stamp-preview strong{display:block;margin-top:4px;word-break:keep-all}
dialog{width:min(440px,92vw);max-height:92dvh;overflow:auto;border:0;border-radius:24px;color:#152847;background:white;padding:26px;margin:auto}
dialog::backdrop{background:#13224150;backdrop-filter:blur(4px)}
.choices{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin-bottom:20px}
.choices button{padding:10px 0;border-radius:12px;background:#f3f6fc;font-weight:700;font-size:14px}
.choices [aria-pressed=true]{background:#e6f1ff;color:var(--action-blue-hover);box-shadow:inset 0 0 0 2px var(--action-blue)}
dialog .primary{width:100%}
@media(max-width:740px){.book{display:block;padding:18px}figure,.collection{width:100%;border:0;padding:0}svg{height:340px}.collection{margin-top:16px}.stamps{gap:12px 8px;max-height:calc(2 * min(128px, (100cqw - 28px) / 3) + 128px)}.stamps button{font-size:14px}}
@media(prefers-reduced-motion:no-preference){
  .imprint{position:relative;isolation:isolate}
  .imprint img{animation:press-stamp .68s .12s both}
  .imprint::after{
    content:'';position:absolute;inset:0 0 auto;aspect-ratio:1;border-radius:50%;
    border:3px solid #5caaff;pointer-events:none;animation:ink-ring .4s .36s both
  }
  @keyframes press-stamp{
    0%{filter:grayscale(1);opacity:.52;transform:scale(1)}
    22%{filter:grayscale(1);opacity:.75;transform:scale(1.13) rotate(-8deg);box-shadow:0 8px 14px #213c6440}
    36%{filter:grayscale(0);opacity:1;transform:scale(.88) rotate(-3deg);box-shadow:0 0 0 2px #477eae55}
    56%{transform:scale(1.04) rotate(2deg)}
    78%{transform:scale(.99) rotate(-1deg)}
    100%{transform:none}
  }
  @keyframes ink-ring{from{opacity:.85;transform:scale(.88)}to{opacity:0;transform:scale(1.17)}}
}
</style>
