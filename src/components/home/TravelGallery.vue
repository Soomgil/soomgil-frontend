<script setup lang="ts">
import {computed, ref} from 'vue'
import {useAuthStore} from '@/stores/auth.store'
import seal from '@/assets/stickers/travel/star.png'
import otter from '@/assets/stickers/travel/check.png'
import bunny from '@/assets/stickers/travel/heart.png'
import hamster from '@/assets/stickers/travel/camera.png'

defineProps<{done:boolean}>()
const emit=defineEmits<{begin:[],review:[]}>()
const auth=useAuthStore()
const stops=[
  {name:'모래사장',icon:'beach_access',x:68,y:42,friend:2,quote:'빵 사 갈게. 바다 보면서 나눠 먹자!',avatar:seal,who:'쉼표 물범'},
  {name:'해변열차',icon:'tram',x:86,y:36,friend:3,quote:'다음 역에서 내려서 해안길을 같이 걸어볼까?',avatar:hamster,who:'찰칵 햄스터'},
  {name:'바다 앞 빵집',icon:'bakery_dining',x:80,y:74,friend:0,quote:'파도 소리 들리는 자리에 돗자리 펴둘게!',avatar:bunny,who:'한입 토끼'},
  {name:'해안 산책로',icon:'hiking',x:54,y:76,friend:1,quote:'열차가 지나갈 때 우리 둘 사진도 찍자!',avatar:otter,who:'탐험 수달'},
]
const selection=ref<number>()
const mine=computed(()=>stops[selection.value??-1])
const mate=computed(()=>mine.value && stops[mine.value.friend])
const path=computed(()=>{
  const a=mine.value,b=mate.value
  if(!a||!b)return ''
  return `M ${a.x} ${a.y} Q ${(a.x+b.x)/2-8} ${(a.y+b.y)/2-15} ${b.x} ${b.y}`
})
function choose(i:number){
  selection.value=selection.value===i?undefined:i
}
</script>
<template>
  <div class="coast" :class="{paired:mine}">
    <div class="world">
      <img class="dusk" src="@/assets/backgrounds/soomgil-busan-dusk.webp" alt="노을 지는 부산 바닷가의 여행 지도" fetchpriority="high">
      <div class="glints" aria-hidden="true">
        <i v-for="i in 24" :key="i" :style="{left:(18+i*17%39)+'%',top:(24+i*31%52)+'%',animationDelay:-i*.27+'s'}"></i>
      </div>
      <svg v-if="mine" :key="selection" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path v-for="color in ['#1265cd','white']" :key="color" :d="path" :stroke="color" pathLength="1" />
      </svg>
      <button v-for="(s,i) in stops" :key="s.name" class="pin" :class="{friend:mate===s,other:mine&&mine!==s&&mate!==s}"
        :style="{left:s.x+'%', top:s.y+'%', '--delay':i*.13+'s'}" :aria-pressed="selection===i" :aria-label="s.name+' 선택'" @click="choose(i)">
        <img v-if="s===mate" :key="selection" class="buddy" :src="s.avatar" :alt="s.who">
        <span class="tag"><span aria-hidden="true" class="material-symbols-rounded">{{s.icon}}</span>{{s===mine?'나 · ':''}}{{s.name}}</span>
        <span class="point"></span>
      </button>
    </div>
    <div class="brand">
      <RouterLink to="/"><img width="142" src="@/assets/images/soomgil.svg" alt="Soomgil"></RouterLink>
      <div v-if="!auth.isAuthenticated"><RouterLink to="/login">로그인</RouterLink><RouterLink class="join" to="/register">회원가입</RouterLink></div>
      <RouterLink v-else class="join" to="/home">홈으로</RouterLink>
    </div>
    <div class="copy">
      <div class="story" :key="selection??'start'" aria-live="polite">
        <template v-if="mine&&mate">
          <div class="label"><span class="material-symbols-rounded" aria-hidden="true">forum</span>{{mate.who}}의 답장</div>
          <h1 class="quote">{{mine.quote}}</h1>
          <p>두 취향이 이어진 부산 코스<br><strong>{{mine.name}}　→　{{mate.name}}</strong></p>
        </template>
        <template v-else>
          <div class="label"><span class="material-symbols-rounded" aria-hidden="true">location_on</span>BUSAN　/　부산</div>
          <h1>우리 둘이 <br>떠난다면<span>?</span></h1>
          <p>지도에서 가고 싶은 곳을 골라보세요.<br>숨길의 여행 친구가 다음 장소를 제안해요.</p>
        </template>
      </div>
      <button class="cta" @click="done?emit('review'):emit('begin')">{{done?'내 탑승권 보기':mine?'내 여행 MBTI와 친구 궁합 보기':'여행 MBTI 바로 시작하기'}}<span class="material-symbols-rounded" aria-hidden="true">arrow_forward</span></button>
      <button v-if="mine" class="reset" @click="selection=undefined">다시 고르기</button>
      <small v-else>로그인 없이 1분 · 친구와 여행 궁합까지</small>
    </div>
    <a class="down" href="#explore">숨길 둘러보기 <span class="material-symbols-rounded" aria-hidden="true">south</span></a>
  </div>
</template>
<style scoped>
.coast{position:relative;height:100svh;min-height:640px;isolation:isolate;overflow:hidden;background:#032e4c;color:white;--edge:6.5vw}
.world{position:absolute;right:0;top:50%;translate:0 -50%;width:100%;height:max(100%,49vw);animation:land 1.45s cubic-bezier(.22,.75,.2,1);transition:scale 1.15s cubic-bezier(.2,.7,.25,1);transform-origin:74% 54%}
.paired .world{scale:1.045}
.dusk,.world:after,svg,.glints{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.dusk{object-fit:fill}
.world:after{content:'';background:linear-gradient(90deg,#02234494,transparent 60%),linear-gradient(0deg,#001f38a1,transparent 26%,transparent 82%,#19173044)}
.brand,.copy,.down{position:absolute;left:var(--edge)}
.brand,.brand div,.label,.cta,.down,.tag{display:flex;align-items:center}
.brand{top:4.5%;right:var(--edge);justify-content:space-between;font-size:15px;font-weight:690;text-shadow:0 1px 8px #00152f}
.brand img{display:block;filter:brightness(0) invert(1)}
.brand div{gap:24px}
a,button{font:inherit;background:none;color:inherit;border:none;text-decoration:none;cursor:pointer;padding:0}
.join{border-radius:24px;background:white;color:#153852;text-shadow:none;padding:11px 22px}
.copy{top:54%;translate:0 -50%;max-width:39vw;text-shadow:0 3px 18px #001f3f55}
.story{animation:appear .65s ease-out both}
.label{gap:6px;font-size:14px;font-weight:720;letter-spacing:.09em}
.label span{font-size:20px;color:#a8eaff;font-variation-settings:'FILL' 1}
h1{font:inherit;font-size:clamp(58px,min(7vw,11vh),116px);letter-spacing:-.065em;line-height:1.09;font-weight:840;color:inherit;margin:18px 0 24px;word-break:keep-all}
h1 span{color:#92e6ff}
.quote{font-size:clamp(34px,min(4.1vw,7vh),70px);line-height:1.24;text-wrap:balance}
p{color:inherit;font-size:clamp(16px,1.32vw,22px);line-height:1.65;margin:0 0 28px;word-break:keep-all}
.cta{background:#fff;color:#095fc5;box-shadow:0 10px 32px #00285830;border-radius:30px;padding:17px 25px;gap:22px;font-size:18px;font-weight:740;transition:translate .25s}
.cta:hover{translate:0 -3px}
small,.reset{display:block;margin:14px 0 0 12px;font-size:14px;color:#e3f2ff}
.reset{text-decoration:underline;text-underline-offset:5px}
.down{bottom:4%;font-weight:650;font-size:14px;gap:10px;padding:8px 0}
.down span{font-size:17px}
.pin{position:absolute;z-index:2;translate:-50% -100%;padding:8px 6px 0;animation:appear .58s var(--delay) backwards;transition:opacity .45s}
.tag{gap:7px;white-space:nowrap;font-size:clamp(14px,1.08vw,19px);font-weight:760;color:#123359;padding:11px 17px;background:#fff;border-radius:24px;box-shadow:0 5px 22px #00275b47;transition:translate .3s,background .25s}
.tag span{color:#1677e8;font-size:21px;font-variation-settings:'FILL' 1}
.point{display:block;margin:14px auto -7px;width:16px;height:16px;border:3px solid white;border-radius:50%;background:#1677e8;box-shadow:0 1px 6px #01367299;position:relative}
.point:after{content:'';position:absolute;inset:-4px;border-radius:50%;border:1px solid white;animation:pulse 2.6s var(--delay) infinite}
.pin:hover .tag,.pin:focus-visible .tag{translate:0 -6px}
.pin[aria-pressed=true] .tag,.pin[aria-pressed=true] .tag span{background:#126de3;color:white}
.other{opacity:.72}
.other:hover,.other:focus-visible{opacity:1}
.buddy{position:absolute;width:124px;bottom:96%;left:50%;translate:-50%;filter:drop-shadow(0 4px 6px #163b5844);animation:appear .55s .72s backwards}
.friend .tag{animation:pop .55s .75s backwards}
svg{z-index:1;overflow:visible}
path{fill:none;stroke-width:.68;stroke-linecap:round;stroke-dasharray:1;animation:draw 1s ease-out both}
path+path{stroke-width:.36}
.glints i{position:absolute;background:white;width:4px;height:4px;box-shadow:0 0 5px 2px #fff7;border-radius:50%;animation:glint 4s infinite}
@keyframes glint{0%,60%,100%{opacity:0}80%{opacity:.7;scale:1.4 .5}}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes land{from{scale:1.14;filter:brightness(.74)}}
@keyframes pulse{from{scale:1}to{scale:2.5;opacity:0}}
@keyframes appear{from{opacity:0;transform:translateY(16px)}}
@keyframes pop{50%{scale:1.1}}
@media(max-aspect-ratio: 7/5){.world{width:100%}}
@media(max-width:900px),(max-aspect-ratio: 6/5){
.coast{--edge:6vw;min-height:710px}
.world{top:0;translate:0;width:161%;height:59%;transform-origin:72% 45%}
.world:after{background:linear-gradient(#081b3c66,transparent 24%,transparent 72%,#032e4c)}
.brand{top:20px;font-size:13px}.brand div{gap:14px}.brand img{width:104px}.join{padding:8px 14px}
.copy{top:56%;max-width:88%;translate:0 0}
h1{font-size:clamp(36px,5.3vh,54px);margin:9px 0 12px}
h1 br{display:none}

.quote{font-size:clamp(24px,3.5vh,36px)}
p{font-size:15px;margin-bottom:15px}
.label{font-size:12px}
.cta{font-size:15px;padding:13px 18px;gap:12px}
small,.reset{font-size:12px;margin:9px 0 0 4px}
.down{bottom:1%;font-size:12px}
.tag{font-size:12px;padding:8px 10px;gap:4px}
.tag span{font-size:16px}
.buddy{width:72px}
.point{margin-top:8px;width:13px;height:13px}
}
@media(max-width:370px){.tag{font-size:11px;padding:7px}.tag span{font-size:14px}.cta{font-size:14px;padding:12px 15px;gap:8px}.quote{font-size:23px}.copy p{font-size:14px}.brand{top:14px}.buddy{width:56px}}
@media(min-width:901px) and (max-width:1100px){.tag{font-size:12px;padding:10px}.buddy{width:90px}}
@media(prefers-reduced-motion:reduce){.coast *,.point:after{transition:none!important;animation:none!important}.glints{display:none}}
</style>
