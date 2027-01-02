<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useAuthStore } from '@/stores/auth.store'
import spring from '@/assets/film/petals.jpg'
import autumn from '@/assets/film/leaves.jpg'
import winter from '@/assets/film/snow.jpg'
import traces from '@/assets/film/traces.jpg'
import ordinary from '@/assets/film/ordinary.jpg'
import breakfast from '@/assets/film/breakfast.jpg'
import valley from '@/assets/film/valley.jpg'
import walks from '@/assets/film/walks.jpg'
import coast from '@/assets/film/summer-coast.jpg'
import friends from '@/assets/film/friends.jpg'
import solo from '@/assets/film/solo.jpg'
import family from '@/assets/film/family.jpg'
import parents from '@/assets/film/parents.jpg'
import anniversary from '@/assets/film/anniversary.jpg'
import couple from '@/assets/film/couple.jpg'
import roomMap from '@/assets/film/room-map.webp'
import roomMapPhone from '@/assets/film/room-map-phone.webp'


const auth=useAuthStore()
const root=ref<HTMLElement>()
// Illustrative dates for separate trips. Source, quadrant, date and caption.
const rolls=[
  {title:'친구와의 여행',cover:4,photos:[
    [spring,0,'21. 04. 03','막차 전까지 돗자리에 앉아서'],
    [friends,0,'21. 08. 16','창문을 내리니 바다 냄새'],
    [winter,0,'22. 01. 19','손이 시려서 국물부터'],
    [autumn,0,'22. 10. 23','조금만 더 가면 정상이라며'],
    [friends,2,'23. 07. 28','수박 먹다 웃음이 터진 저녁'],
    [valley,3,'23. 08. 19','먼저 물 뿌린 건 너잖아'],
    [coast,3,'24. 06. 14','바짓단을 접어도 소용없었다'],
    [traces,0,'25. 07. 03','다들 신발부터 벗어 던졌다'],
    [friends,3,'25. 09. 06','올해도 고기는 네가 구웠다']
  ]},
  {title:'혼자 떠난 여행',cover:2,photos:[
    [spring,1,'21. 04. 09','운동화에 내린 꽃비'],
    [solo,0,'22. 06. 08','처음 혼자 탄 바다행 기차'],
    [solo,2,'22. 09. 17','우연히 들어간 헌책방'],
    [winter,1,'23. 01. 28','첫차를 기다리던 새벽'],
    [autumn,1,'23. 11. 04','버스 한 대를 그냥 보냈다'],
    [solo,1,'24. 07. 06','같은 페이지를 한참 읽었다'],
    [walks,0,'25. 04. 08','창문을 따라오던 벚꽃'],
    [solo,3,'25. 05. 20','타이머를 맞추고 열 걸음'],
    [walks,8,'26. 04. 26','숙소로 돌아가는 골목']
  ]},
  {title:'가족과의 여행',cover:7,photos:[
    [spring,2,'23. 04. 02','꽃잎을 쫓던 작은 발'],
    [family,0,'23. 08. 04','처음 배를 타던 날'],
    [winter,2,'24. 01. 13','눈사람한테 이름을 지어 줬다'],
    [parents,0,'24. 06. 22','엄마가 묶어 준 머리'],
    [autumn,2,'24. 10. 12','까치발로 딴 사과'],
    [family,3,'25. 05. 05','아빠 어깨 위에서 본 노을'],
    [coast,2,'25. 08. 08','갈매기가 끝까지 따라왔다'],
    [parents,1,'25. 08. 09','다시 찾은 바다, 우리 셋'],
    [ordinary,3,'25. 10. 18','집까지 다섯 분 남기고 잠들었다']
  ]},
  {title:'연인과의 여행',cover:9,photos:[
    [spring,3,'21. 04. 04','우리의 첫 벚꽃'],
    [couple,1,'21. 11. 07','커피가 식도록 얘기했던 날'],
    [couple,2,'22. 08. 20','노을 앞에서 우리 둘'],
    [winter,3,'23. 01. 14','막차 유리에 비친 우리'],
    [breakfast,0,'24. 05. 03','나보다 먼저 일어나 만든 아침'],
    [breakfast,1,'24. 07. 13','우산 하나로 택시 잡던 밤'],
    [traces,3,'24. 12. 27','네가 만든 눈사람 옆에 내 것도'],
    [couple,3,'25. 08. 16','금세 꺼져서 더 좋았던 불꽃'],
    [walks,6,'26. 04. 05','자전거를 빌려 한 바퀴'],
    [anniversary,0,'26. 05. 16','걷다가 유리창에 비친 우리']
  ]}
] as const

// Eight smaller prints around the cover, with separate portrait placements.
// x/y offsets from the album centre, width and rotation (desktop, portrait).
const layouts=[
  [
    [[-34,-22,19,-8],[-30,-29,33,-7]], [[-16,-32,18,5],[1,-34,29,6]],
    [[8,-29,15,-4],[30,-30,31,-3]], [[31,-23,20,7],[-32,-9,26,5]],
    [[32,15,20,-5],[31,-12,27,-4]], [[-34,10,18,6],[-27,17,30,-6]],
    [[-19,28,17,-7],[26,24,31,5]], [[11,32,18,4],[-6,33,35,-3]],
    [[19,20,17,5],[30,14,31,5]]
  ],[
    [[-36,-30,14,-6],[-32,-31,24,-5]], [[-15,-25,16,4],[-5,-34,28,2]],
    [[10,-32,14,-3],[28,-29,28,6]], [[29,-24,18,6],[30,-9,29,-4]],
    [[20,4,17,-4],[22,13,29,4]], [[33,26,14,5],[30,33,24,-4]],
    [[9,31,16,3],[-4,33,29,-4]], [[-34,26,15,-6],[-31,27,23,6]],
    [[-12,6,29,-3],[-16,-2,51,-4]]
  ],[
    [[-32,-27,18,-3],[-30,-32,28,-3]], [[-13,-31,14,2],[-2,-29,28,2]],
    [[10,-29,15,-3],[30,-33,27,-2]], [[31,-24,19,3],[30,-10,26,4]],
    [[-31,9,18,2],[-32,-10,25,-4]], [[29,15,18,-3],[-29,16,28,3]],
    [[-18,30,16,-4],[31,15,26,-4]], [[14,32,16,4],[9,32,34,2]],
    [[-1,4,25,-2],[-2,2,45,-2]]
  ],[
    [[-35,-25,16,-6],[-31,-28,26,-6]], [[-15,-31,17,4],[-5,-34,27,3]],
    [[10,-28,19,-5],[26,-26,34,-5]], [[35,-21,14,7],[-32,-6,24,2]],
    [[-31,24,17,5],[32,-4,24,5]], [[-10,31,15,-4],[30,16,29,-4]],
    [[12,30,13,3],[-32,20,25,4]], [[33,24,18,-4],[16,34,34,-4]],
    [[-15,1,25,5],[-15,12,38,5]], [[11,3,23,-5],[2,-8,39,-5]]
  ]
] as const
const memories=rolls.flatMap((roll,chapter)=>roll.photos.map(([src,n,date,caption],frame)=>{
  const duo=src===parents
  const order=frame===roll.cover?roll.photos.length-1:frame>roll.cover?frame-1:frame
  const wide=[friends,couple,ordinary,breakfast,coast].includes(src)
  const grid=src===walks||src===valley?3:2
  const portrait=src===solo||src===family||duo||src===anniversary
  return {chapter,frame,order,caption,date,wide,src,
    layout:layouts[chapter]![order]!,
    style:{
      // Apply the same film stock to each print, the enlarged image and the reel.
      // Overlay deepens midtones before the cool black floor and warm print whites.
      backgroundImage:'linear-gradient(#0d1517,#0d1517),linear-gradient(#fff8ed,#fff8ed),linear-gradient(#10050020,#10050020),url('+src+')',
      backgroundBlendMode:'screen,multiply,overlay,normal',
      backgroundSize:src===anniversary?'100% 100%':duo?'205% 102%':grid===3?'310% 310%':'205% 205%',
      backgroundPosition:duo?(n?'99% center':'1% center'):[n%grid,Math.floor(n/grid)].map(k=>(1+98*k/(grid-1))+'%').join(' '),
      aspectRatio:wide?'3/2':portrait?'4/5':'1'
    }
  }
}))
// 첫 장면의 가운데 인화 사진. 친구들이 함께 보는 실제 여행방 화면이라 필름 질감 없이 그대로 보여 준다.
// 커버 사진(order 8) 바로 아래에 깔리고, 필름 띠(frame 0~9)에는 감기지 않는다.
const roomScreen={chapter:0,frame:10,order:7,caption:'친구들과 지도에서 여행지를 고르는 화면',date:'',wide:false,src:roomMap,
  screen:true,layout:[[-1,1,45,-2],[-2,-1,58,-2]] as const,style:{}}
const prints=[...memories.map(m=>({...m,screen:false})),roomScreen]
// Interleave the rolls without disturbing chronological navigation in the viewer.
const reel=Array.from({length:10},(_,frame)=>memories.filter(m=>m.frame===frame)).flat()
const viewer=ref<HTMLDialogElement>()
const index=ref(0)
const spreads=rolls.map((roll,id)=>({
  title:roll.title,
  shots:prints.filter(m=>m.chapter===id).map(m=>{
    const [[x,y,w,a],[mx,my,mw,ma]]=m.layout
    return {...m,index:prints.indexOf(m),position:{
      '--x':x+'%', '--y':y+'%', '--w':w*(m.wide?1.19:1)+'%', '--a':a+'deg',
      '--mx':mx+'%', '--my':my+'%', '--mw':mw*(m.wide?1.17:1.07)+'%', '--ma':ma+'deg',
      '--depth':(m.order%3+1)*1.4+'vh',zIndex:m.order+1,
    }}
  })
}))
function openPhoto(i:number,el:HTMLElement){

  index.value=i
  const dialog=viewer.value!
  const rect=el.getBoundingClientRect()
  dialog.style.setProperty('--from-x',rect.left+rect.width/2-window.innerWidth/2+'px')
  dialog.style.setProperty('--from-y',rect.top+rect.height/2-window.innerHeight/2+'px')
  dialog.showModal()
}
const currentSpread=ref(0)
function syncSpread(){
  const el=root.value
  if(el?.clientHeight)currentSpread.value=Math.round(el.scrollTop/el.clientHeight)
}
function move(direction:number){
  const el=root.value
  if(!el||viewer.value?.open)return
  const target=Math.round(el.scrollTop/el.clientHeight)+direction
  el.scrollTo({top:target*el.clientHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
let wheelAt=-Infinity, delta=0, moved=false
function wheel(e:WheelEvent){
  if(e.ctrlKey||e.metaKey||Math.abs(e.deltaY)<=Math.abs(e.deltaX)||document.querySelector('dialog[open]'))return
  const el=root.value!
  if(el.scrollTop>=rolls.length*el.clientHeight && (e.deltaY>0||el.scrollTop>rolls.length*el.clientHeight+1))return
  e.preventDefault()
  const now=performance.now()
  if(now-wheelAt>180){delta=0;moved=false}
  wheelAt=now
  if(moved)return
  delta+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1)
  if(Math.abs(delta)<36)return
  moved=true
  move(Math.sign(delta))
}
function key(e:KeyboardEvent){
  if(e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return
  const forward=['ArrowRight','ArrowDown','PageDown'].includes(e.key)
  if(forward||['ArrowLeft','ArrowUp','PageUp'].includes(e.key)){
    e.preventDefault()
    if(!e.repeat)move(forward?1:-1)
  }
}
let chapterObserver:IntersectionObserver|undefined
onMounted(()=>{
  if(typeof IntersectionObserver!=='undefined'){
    chapterObserver=new IntersectionObserver(entries=>{
      for(const entry of entries)entry.target.classList.toggle('in-view',entry.intersectionRatio>=.65)
    },{root:root.value,threshold:.65})
    root.value?.querySelectorAll('.film').forEach(el=>chapterObserver!.observe(el))
  }
  window.addEventListener('keydown',key)
  if(document.querySelector('.passport-preview dialog[open]'))root.value!.scrollTop=root.value!.scrollHeight
})
onBeforeUnmount(()=>{
  chapterObserver?.disconnect()
  window.removeEventListener('keydown',key)
})
</script>
<template>
<section class="album-scroll" ref="root" tabindex="0" @wheel="wheel" @scroll.passive="syncSpread" aria-label="여행 사진첩">
  <section v-for="spread in spreads" :key="spread.title" class="film chapter" :aria-label="spread.title">
    <h2>{{spread.title}}
      <svg aria-hidden="true" viewBox="0 0 144 12" fill="none">
        <path pathLength="1" d="M2 9 Q58 1 141 5 Q120 5 94 9" stroke="currentColor" stroke-linecap="round" stroke-width="1.6"/>
      </svg>
    </h2>
    <div class="stage">
      <button v-for="shot in spread.shots" :key="shot.frame" class="film-print" :class="{screen:shot.screen}" :style="shot.position"
        :aria-label="shot.caption+' 크게 보기'" @click="openPhoto(shot.index,$event.currentTarget as HTMLElement)">
        <picture v-if="shot.screen">
          <source media="(max-aspect-ratio: 1/1)" :srcset="roomMapPhone" width="900" height="1154">
          <img :src="roomMap" width="1440" height="960" alt="" fetchpriority="high">
        </picture>
        <div v-else :style="shot.style"></div>
      </button>
    </div>
  </section>
  <button v-show="currentSpread < spreads.length" class="scroll-hint"
    :aria-label="currentSpread===spreads.length-1?'숨길 소개':'다음 여행'" @click="move(1)">
    <svg viewBox="0 0 24 24" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v17m-7-7 7 7 7-7"/></svg>
  </button>
  <Teleport to="body">
    <dialog ref="viewer" class="negative" aria-label="인화 사진" @click.self="viewer?.close()">
      <figure>
        <picture v-if="prints[index]?.screen" class="exposure screen">
          <source media="(max-aspect-ratio: 1/1)" :srcset="roomMapPhone" width="900" height="1154">
          <img :src="roomMap" width="1440" height="960" :alt="prints[index]?.caption">
        </picture>
        <div v-else :key="index" class="exposure" role="img" :aria-label="prints[index]?.caption" :class="{wide:prints[index]?.wide}" :style="prints[index]?.style">
        </div>
        <figcaption v-if="prints[index]?.screen">© Mapbox © OpenStreetMap</figcaption>
      </figure>
      <button class="close-print" @click="viewer?.close()">닫기 ×</button>
    </dialog>
  </Teleport>
  <section class="film finale">
  <div class="copy">
    <RouterLink to="/" class="film-brand"><img width="120" src="@/assets/images/soomgil.svg" alt="Soomgil"></RouterLink>
    <h1>다음 추억은<br>어디서 만들까요?</h1>
    <p>친구와 “여기 가자”고 했던 곳들을<br>지도에 모아 함께 일정을 짜 보세요.</p>
    <div class="reel">
      <div aria-hidden="true" class="track">
        <div v-for="n in 2" :key="n" class="sequence">
          <div v-for="shot in reel" :key="shot.caption" class="film-frame" :class="{landscape:shot.wide}">
            <span :style="shot.style"></span>
          </div>
        </div>
      </div>
    </div>
    <div class="next-actions">
      <RouterLink class="start-trip album-action" :to="auth.isAuthenticated ? '/my-trips' : '/login'">
        <span>{{ auth.isAuthenticated ? '내 여행' : '숨길' }} <br>{{ auth.isAuthenticated ? '보기' : '시작하기' }} →</span>
      </RouterLink>
      <slot />
    </div>
  </div>
  </section>
</section>
</template>
<style scoped>
.album-scroll{height:100dvh;overflow-y:auto;scroll-snap-type:y mandatory;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;background:#fff url('@/assets/film/landing-paper.jpg') center/100% 100%;color:#162e44}
:global(body:has(.negative[open])) .album-scroll{overflow:hidden}
.film{scroll-snap-align:start;scroll-snap-stop:always;height:100%;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);place-items:center;position:relative;isolation:isolate}
.film.chapter{grid-template-rows:clamp(54px,10dvh,104px) minmax(0,1fr) clamp(50px,8dvh,82px)}
.stage{position:relative;width:min(100%,146dvh);height:100%}
.film .film-print{
  position:absolute;left:calc(50% + var(--x));top:calc(50% + var(--y));width:var(--w);
  translate:-50% -50%;rotate:var(--a);border:0;background:#fff;box-sizing:border-box;
  padding:clamp(4px,.48vw,9px);box-shadow:1px 4px 13px #30251929;cursor:zoom-in;
}
.film .film-print:is(:hover,:focus-visible){z-index:20!important;scale:1.14;rotate:0deg;box-shadow:0 10px 30px #30251944}
.film-print div{width:100%;background:center/cover}
.screen img{display:block;width:100%;height:auto}
.film-print.screen img{filter:saturate(.84) sepia(.05)}
.chapter h2{
  position:relative;top:clamp(3px,1vh,10px);margin:0;font:500 clamp(25px,4.1dvh,40px)/1.3 'AppleMyungjo','Noto Serif KR','Batang',serif;
  letter-spacing:-.04em;color:#192f40;text-align:center;
}
.chapter h2 svg{
  position:absolute;top:99%;left:7%;width:86%;color:#987047;opacity:.66;
  pointer-events:none;
}
.scroll-hint{
  position:fixed;z-index:30;left:50%;translate:-50% 0;
  bottom:max(4px,env(safe-area-inset-bottom),calc(4dvh - 23px));
  display:grid;place-items:center;width:46px;height:46px;padding:0;margin:auto;
  color:#163e57;background:#ffffffd9;border:1px solid #24496130;border-radius:50%;
  box-shadow:0 3px 10px #203b5014;cursor:pointer;
}
.scroll-hint:focus-visible{outline:2px solid #275873;outline-offset:3px}
@media(hover:hover){.scroll-hint:hover{background:#193e56;color:white}}
@media(prefers-reduced-motion:no-preference){
  .scroll-hint{transition:background-color .2s,color .2s}
}
.finale{height:auto;min-height:100%;grid-template-rows:auto;padding:20px 0;box-sizing:border-box;background:#edf6fca3}
@media(max-aspect-ratio: 1/1){
  .stage{height:min(100%,198vw);width:min(100%,51dvh)}
  .film .film-print{left:calc(50% + var(--mx));top:calc(50% + var(--my));width:var(--mw);rotate:var(--ma)}
  .chapter h2{top:min(2.7vh,26px);font-size:clamp(24px,7vw,32px)}
}
@media(max-height:560px){.chapter h2{font-size:21px;top:0}}
@media(prefers-reduced-motion:no-preference){
  .film-print{transition:scale .3s,rotate .3s,box-shadow .3s}
  @supports(animation-timeline:view()){
    .film-print{animation:drift linear both;animation-timeline:view();animation-range:entry 0% exit 100%}

    @keyframes drift{from{transform:translateY(var(--depth));opacity:.15}10%,90%{opacity:1}to{transform:translateY(calc(-1 * var(--depth)));opacity:.15}}
  }
}
.copy{position:relative;text-align:center;width:min(82vw,900px);word-break:keep-all}
.film-brand{display:block;width:fit-content;margin:0 auto}
.film-brand img{display:block;width:clamp(96px,10vw,142px)}
.copy h1{width:100%;max-width:none;text-align:center;font:600 clamp(28px,min(3.5vw,6vh),46px)/1.3 var(--album-serif, Batang,serif);letter-spacing:-.065em;margin:clamp(16px,3vh,30px) 0 0;text-wrap:balance}
.copy p{font-size:clamp(15px,1.15vw,18px);line-height:1.65;color:#364b5b;margin:clamp(10px,1.6dvh,16px) 0 0;text-wrap:balance}
.reel{--frame:clamp(100px,min(17vw,22vh),212px);position:relative;overflow:hidden;background:#252321;padding:17px 0;margin:clamp(15px,3.6vh,36px) 0 clamp(16px,3vh,32px);box-shadow:0 7px 18px #392e2428}
.reel:before,.reel:after{content:'';position:absolute;inset:4px 0 auto;height:6px;background:repeating-linear-gradient(90deg,#efede6 0 9px,transparent 9px 18px)}
.reel:after{top:auto;bottom:4px}
.track,.sequence{display:flex;width:max-content}
.track{animation:wind 145s linear infinite}
@media(prefers-reduced-motion:reduce){.track{animation:none}}
@keyframes wind{to{transform:translateX(-50%)}}
.film-frame{width:var(--frame);height:calc(var(--frame)*.77);position:relative;overflow:hidden;margin:0 4px}
.film-frame span{position:absolute;top:50%;left:50%;translate:-50% -50%;min-width:100%;height:100%}
.film-frame:not(.landscape) span{height:auto;width:100%}
.next-actions{
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(9px,1.3vw,18px);
  max-width:784px;margin:clamp(16px,3vh,32px) auto 0;
}
.next-actions > :deep(.album-action){
  position:relative;isolation:isolate;display:flex;align-items:center;aspect-ratio:3;
  padding:0 0 0 6%;border:0;border-radius:12px;overflow:hidden;cursor:pointer;
  text-align:left;text-decoration:none;color:#152f43;font:inherit;font-weight:700;
  font-size:clamp(16px,1.55vw,20px);line-height:1.4;letter-spacing:-.035em;
}
.start-trip{--art:url('@/assets/backgrounds/album-start.jpg');background:#eff1e6}
.next-actions > :deep(.album-action::before){
  content:'';position:absolute;inset:0;z-index:-1;background:var(--art) right center/cover;
}
.next-actions .start-trip::before{background-image:linear-gradient(90deg,#edf1dec9,transparent 58%),var(--art)}
.next-actions > :deep(.album-action:focus-visible){outline:3px solid #3778a3;outline-offset:4px}
@media(max-width:800px){
  .next-actions > :deep(.album-action){
    padding:0;aspect-ratio:auto;flex-direction:column;justify-content:flex-start;
    gap:9px;padding-bottom:10px;font-size:clamp(13px,3.6vw,16px);
  }
  .next-actions > :deep(.album-action::before){
    position:relative;width:100%;aspect-ratio:2;background-image:var(--art);background-position:96% center;
  }
  .next-actions .start-trip::before{background-position:86% center}
  .next-actions :deep(br){display:none}
}
@media(prefers-reduced-motion:no-preference){
  .next-actions>*{transition:transform .25s,box-shadow .25s}
  .next-actions>*:hover{transform:translateY(-3px);box-shadow:0 6px 15px #142f431c}
  .chapter.in-view h2,.finale.in-view :is(h1,p){animation:chapter-title .64s cubic-bezier(.22,.68,.34,1) both}
  .finale.in-view p{animation-delay:.12s}
  .chapter.in-view h2 path{animation:pencil .54s .2s ease-out both;stroke-dasharray:1}
  @keyframes pencil{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
  @keyframes chapter-title{
    from{opacity:.25;transform:translateY(9px)}
    to{opacity:1;transform:translateY(0)}
  }
}
@media(max-aspect-ratio:94/100){
.copy{width:min(92vw,620px)}
.copy h1{font-size:clamp(23px,6.4vw,34px)}
.copy p{font-size:14px}
.reel{--frame:min(38vw,18vh)}

}
@media(max-height:680px){
.copy h1{margin:6px 0}
.copy p{font-size:13px}
.reel{--frame:16vh;margin:8px auto;padding:12px 0}
.next-actions{margin-top:9px}

}
@media(max-height:480px){
.film-brand img{width:80px} .copy>p{font-size:12px}
.copy{width:66vw}
.reel{--frame:14vh}
}



.stage .film-print div{height:auto}
.stage .film-print div,.film-frame span,.exposure{
  filter:saturate(.95);
  box-shadow:inset 0 0 0 1px #3118070a;
}
.stage .film-print div::before,.film-frame span::before,.exposure::before{
  content:'';position:absolute;inset:0;pointer-events:none;
  background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g' color-interpolation-filters='sRGB'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.78' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3CfeComponentTransfer%3E%3CfeFuncA type='linear' slope='0' intercept='1'/%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Cpath fill='gray' filter='url(%23g)' d='M0 0h160v160H0z'/%3E%3C/svg%3E");
  opacity:.13;mix-blend-mode:overlay;
}
.stage .film-print div{position:relative}
.stage .film-print div::after,.film-frame span::after,.exposure::after{
  content:'';position:absolute;inset:0;pointer-events:none;
  opacity:.6;
  background:radial-gradient(ellipse at 48% 43%,transparent 38%,#25180f17 72%,#17122550 105%);
}

.copy[inert]{pointer-events:none}
.negative{position:fixed;inset:0;margin:auto;background:none;border:0;padding:0;width:100%;height:100dvh;max-width:none;max-height:none}
.negative[open]{display:grid;align-content:center;justify-items:center;gap:18px}
.negative::backdrop{background:#21170dcc;backdrop-filter:blur(9px)}
.negative figure{margin:0;background:#fffdf6;padding:14px 14px 32px;box-shadow:0 15px 40px #0005}
.exposure{position:relative;width:min(82vw,61dvh,540px)}
.exposure.wide{width:min(82vw,101dvh,760px)}
.exposure.screen{display:block;width:min(88vw,112dvh,1180px);filter:none;box-shadow:none}
.exposure.screen::before,.exposure.screen::after{content:none}
.negative figure:has(.screen){position:relative}
.negative figcaption{display:none;position:absolute;right:14px;bottom:8px;font-size:11px;line-height:16px;color:#5b6770}
/* 휴대폰 화면 사진은 지도 출처가 접혀 있어 여백에 적는다. */
@media(max-aspect-ratio:1/1){.exposure.screen{width:min(84vw,58dvh)} .negative figcaption{display:block}}

@media(max-height:540px){
.negative figure{padding:7px}
.negative[open]{gap:7px}
.copy h1{font-size:22px;margin:4px 0}
.copy p{font-size:13px}
}

.close-print{background:#ffffff24;color:white;border:1px solid #ffffff68;border-radius:32px;padding:10px 16px;font-size:16px;cursor:pointer}
@media(prefers-reduced-motion:no-preference){



.negative[open] figure{animation:lift .44s cubic-bezier(.21,.78,.21,1)}
@keyframes lift{from{transform:translate(var(--from-x),var(--from-y)) scale(.35) rotate(-5deg);opacity:.35}}
.exposure{animation:develop .46s ease-out}
@keyframes develop{from{opacity:.45;transform:scale(.98)}}
}
</style>
