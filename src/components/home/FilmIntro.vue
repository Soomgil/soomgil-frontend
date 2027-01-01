<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { Scene, PerspectiveCamera } from 'three'
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js'
import { gsap } from 'gsap'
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


const auth=useAuthStore()
const root=ref<HTMLElement>(), stage=ref<HTMLElement>(), copy=ref<HTMLElement>()
const loaded=ref(false), ready=ref(false), page=ref(0)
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
const chapters=rolls.map(roll=>roll.title)
// Eight smaller prints around the cover, with separate portrait placements.
// x/y offsets from the album centre, width and rotation (desktop, portrait).
const placements=[
  [[-34,-28,17,-4],[-29,-34,31,-5]],
  [[-13,-32,14,3],[1,-34,26,4]],
  [[13,-32,14,-2],[31,-34,28,2]],
  [[34,-24,18,4],[-32,-8,24,-3]],
  [[35,14,17,-3],[32,-5,24,3]],
  [[-35,11,16,3],[-30,16,27,4]],
  [[-21,32,15,-3],[29,20,26,-5]],
  [[19,32,15,4],[-15,36,25,-3]],
  [[0,29,18,-2],[15,36,28,3]]
] as const
const coupleSlots=[
  ...placements.slice(0,8),
  [[-33,-7,12,-5],[32,8,21,-4]],
  placements[8]
] as const
const memories=rolls.flatMap((roll,chapter)=>roll.photos.map(([src,n,date,caption],frame)=>{
  const duo=src===parents
  const order=frame===roll.cover?roll.photos.length-1:frame>roll.cover?frame-1:frame
  const wide=[friends,couple,ordinary,breakfast,coast].includes(src)
  const grid=src===walks||src===valley?3:2
  const portrait=src===solo||src===family||duo||src===anniversary
  return {chapter,frame,order,caption,date,wide,src,
    layout:(roll.photos.length===10?coupleSlots:placements)[order]!,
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
// Interleave the rolls without disturbing chronological navigation in the viewer.
const reel=Array.from({length:10},(_,frame)=>memories.filter(m=>m.frame===frame)).flat()
const viewer=ref<HTMLDialogElement>()
const index=ref(0)
let pause=()=>{},resume=()=>{}
function openPhoto(i:number,el:HTMLElement){
  pause()
  index.value=i
  const dialog=viewer.value!
  const rect=el.getBoundingClientRect()
  dialog.style.setProperty('--from-x',rect.left+rect.width/2-window.innerWidth/2+'px')
  dialog.style.setProperty('--from-y',rect.top+rect.height/2-window.innerHeight/2+'px')
  dialog.showModal()
}
let change=(delta:number)=>{}
function scrollPage(direction:number){
  if(viewer.value?.open || (direction<0 && !ready.value && !page.value))return
  change(direction)
}
let lastWheel=-Infinity, distance=0, consumed=false
function wheel(e:WheelEvent){
  if(e.ctrlKey||e.metaKey||viewer.value?.open||Math.abs(e.deltaY)<=Math.abs(e.deltaX))return
  e.preventDefault()
  const now=performance.now()
  if(now-lastWheel>200){distance=0;consumed=false}
  lastWheel=now
  if(consumed)return
  distance+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?window.innerHeight:1)
  if(Math.abs(distance)<42)return
  consumed=true
  scrollPage(Math.sign(distance))
}
let startX=0,startY=0,swiped=false
function touchStart(e:TouchEvent){
  const point=e.touches[0]!
  if(e.touches.length!==1){startX=startY=NaN;return}
  startX=point.clientX;startY=point.clientY;swiped=false
}
function touchEnd(e:TouchEvent){
  const point=e.changedTouches[0]!
  const dx=point.clientX-startX
  const dy=point.clientY-startY
  if(!Number.isFinite(dx)||e.touches.length)return
  if(Math.abs(dy)>55&&Math.abs(dy)>Math.abs(dx)*1.4){
    swiped=true
    scrollPage(dy<0?1:-1)
    return
  }
  if(ready.value||Math.abs(dx)<50||Math.abs(dx)<Math.abs(point.clientY-startY)*1.4)return
  swiped=true
  change(dx<0?1:-1)
}
function key(e:KeyboardEvent){
  if(viewer.value?.open||e.altKey||e.metaKey||e.ctrlKey)return
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){
    e.preventDefault()
    if(!e.repeat)scrollPage(e.key==='ArrowDown'?1:-1)
    return
  }
  if(ready.value)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    change(e.key==='ArrowRight'?1:-1)
  }
}
let skip=()=>{}, cleanup=()=>{}
onBeforeUnmount(()=>cleanup())
onMounted(()=>{
  const host=stage.value!, hero=root.value!
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  const scene=new Scene(), camera=new PerspectiveCamera(40,1,1,6000)
  const renderer=new CSS3DRenderer()
  host.append(renderer.domElement)
  let w=0,h=0,mobile=false,disposed=false
  const state={spread:0}
  const cards=memories.map((photo,i)=>{
    const el=document.createElement('button')
    el.className='film-print'
    el.setAttribute('aria-label',photo.caption+' 크게 보기')
    el.type="button"
    const img=document.createElement('div')
    Object.assign(img.style,photo.style)
    el.append(img)
    if ([0,3,8].includes(photo.order)) {
      const note=document.createElement('span')
      note.textContent=photo.caption
      el.append(note)
    }
    const card=new CSS3DObject(el)
    scene.add(card)
    el.onpointerdown=()=>{swiped=false}
    el.onclick=e=>{if(!swiped||!e.detail)openPhoto(i,el)}
    const item={card,order:photo.order,fall:1,zoom:0,front:false}
    function lift(active:boolean){
      if(active&&(item.fall>.1||photo.chapter!==page.value))return
      item.front=active
      gsap.to(item,{zoom:active?1:0,duration:reduced?0:.26,overwrite:'auto',ease:'power2.out',onUpdate:draw})
      draw()
    }
    el.onpointerenter=e=>{if(e.pointerType==='mouse')lift(true)}
    el.onpointerleave=()=>lift(false)
    el.onfocus=()=>{if(el.matches(':focus-visible'))lift(true)}
    el.onblur=()=>lift(false)
    return item
  })
  function draw(){
    if(!w||!h)return
    const t=state.spread
    cards.forEach(({card,fall,order,zoom,front},i)=>{
      const [x,y,,angle]=memories[i]!.layout[mobile?1:0]
      const lift=Math.max(0,fall)
      const depth=order*5+lift*50
      const z=front?depth+115:depth
      const scale=1-(order*5+(front?115:0))/camera.position.z
      card.position.set(Math.min(w,h*1.82)*(x/100*(1-t)+fall*angle*.002)*scale,
        -(mobile ? Math.min(h,w*2.05) : h)*(y/100*(1-t)-fall*.11)*scale,z)
      if(zoom>0){
        const halfW=card.element.offsetWidth*.64+8
        const halfH=card.element.offsetHeight*.64+8
        const maxX=Math.max(0,w/2-halfW)*scale
        const maxY=Math.max(0,h/2-halfH)*scale
        card.position.x+=(gsap.utils.clamp(-maxX,maxX,card.position.x)-card.position.x)*zoom
        card.position.y+=(gsap.utils.clamp(-maxY,maxY,card.position.y)-card.position.y)*zoom
      }
      card.rotation.set(fall*.17,fall*.05,-angle*(1-zoom*.88)*(1+fall*.66+t*.5)*Math.PI/180)
      card.scale.setScalar((1-t*.45)*(1+fall*.045)*(1+zoom*.24))
      card.element.style.opacity=String(Math.min(1,(1-lift)*2)*Math.max(0,1-t*1.25))
      card.element.style.setProperty('--lift',String(lift))
      card.element.inert=ready.value||fall>.1||memories[i]!.chapter!==page.value
    })
    renderer.render(scene,camera)
  }
  const resize=new ResizeObserver(()=>{
    w=host.clientWidth;h=host.clientHeight
    if(!w||!h)return
    mobile=w<hero.clientHeight*1.08
    cards.forEach(({card},i)=>{
      const photo=memories[i]!
      const width=photo.layout[mobile?1:0][2]*(photo.wide ? (mobile && photo.order!==8 ? 1.03 : 1.16) : 1)
      card.element.style.width=Math.min(w,h*(mobile ? (photo.wide ? .67 : .61) : 1.72))*width*(mobile?1:.99)/100+'px'
    })
    camera.aspect=w/h
    camera.position.z=h/(2*Math.tan(Math.PI/9))
    camera.updateProjectionMatrix()
    renderer.setSize(w,h)
    draw()
  })
  resize.observe(host)
  const intro=gsap.timeline({paused:true,onUpdate:draw})
  function deal(){
    intro.pause().clear()
    gsap.killTweensOf(cards,'zoom')
    cards.forEach(item=>{item.front=false;item.zoom=0})
    cards.forEach((item,i)=>{
      if(memories[i]!.chapter===page.value){
        item.fall=1
        intro.to(item,{fall:0,duration:.84,ease:'back.out(.48)'},item.order*.21)
      }else if(item.fall<1){
        intro.to(item,{fall:1,duration:.26,ease:'power1.in'},0)
      }
    })
    draw()
    if(reduced){intro.progress(1);draw()}
    else intro.play(0)
  }
  change=delta=>{
    if(!loaded.value)return
    if(ready.value){
      if(delta<0){
        ready.value=false
        reveal.pause(0)
        deal()
      }
      return
    }
    if(page.value+delta>=chapters.length)return skip()
    page.value=(page.value+delta+chapters.length)%chapters.length
    deal()
  }
  window.addEventListener('keydown',key)
  const reveal=gsap.timeline({paused:true,onUpdate:draw})
    .to(state,{spread:1,duration:.92,ease:'power3.inOut'})
    .to(hero,{backgroundColor:'#edf6fc',duration:.92},0)
    .fromTo(copy.value!,{opacity:0,y:18},{opacity:1,y:0,duration:.62},.45)
  pause=()=>intro.pause()
  resume=()=>{if(loaded.value&&!ready.value)intro.resume()}
  skip=()=>{
    if(ready.value)return
    ready.value=true
    intro.progress(1,true).pause()
    draw()
    if(reduced)reveal.progress(1)
    else reveal.play()
  }
  Promise.allSettled([...new Set(memories.map(m=>m.src))].map(url=>{
    const img=new Image()
    img.fetchPriority=memories.some(m=>m.chapter===0&&m.src===url)?'high':'low'
    img.src=url
    return img.decode()
  })).then(()=>{
    if(disposed)return
    loaded.value=true
    deal()
    if(ready.value)intro.progress(1).pause()
  })
  if(document.querySelector('.passport-preview dialog[open]'))skip()
  cleanup=()=>{
    disposed=true
    window.removeEventListener('keydown',key)
    gsap.killTweensOf(cards)
    intro.kill();reveal.kill()
    resize.disconnect();renderer.domElement.remove()
  }
})
</script>
<template>
<section class="film" ref="root" @wheel="wheel" @touchstart.passive="touchStart" @touchend.passive="touchEnd">
  <div ref="stage" class="stage" :class="{loaded,ready}"></div>
  <Teleport to="body">
    <dialog ref="viewer" @close="resume" class="negative" aria-label="인화 사진" @click.self="viewer?.close()">
      <figure>
        <div :key="index" class="exposure" role="img" :aria-label="memories[index]?.caption" :class="{wide:memories[index]?.wide}" :style="memories[index]?.style">
          <span class="stamp">’{{memories[index]?.date}}</span>
        </div>
      </figure>
      <button class="close-print" @click="viewer?.close()">닫기 ×</button>
    </dialog>
  </Teleport>
  <div class="copy" ref="copy" :inert="!ready">
    <RouterLink to="/" class="film-brand"><img width="120" src="@/assets/images/soomgil.svg" alt="Soomgil"></RouterLink>
    <h1>다음 추억은 어디서 만들까요?</h1>
    <div v-if="ready" class="reel">
      <div aria-hidden="true" class="track">
        <div v-for="n in 2" :key="n" class="sequence">
          <div v-for="shot in reel" :key="shot.caption" class="film-frame" :class="{landscape:shot.wide}">
            <span :style="shot.style"></span>
          </div>
        </div>
      </div>
    </div>
    <p>마음에 드는 여행지를 모으고, 친구들과 실시간으로 일정을 짜요.<br>다녀온 뒤엔 사진과 함께 여행 이야기를 나눠요.</p>
    <div class="next-actions">
      <RouterLink class="start-trip" :to="auth.isAuthenticated ? '/my-trips' : '/register'">
        다음 여행 시작하기
        <svg width="26" height="16" viewBox="0 0 26 16" fill="none" aria-hidden="true">
          <path d="M1 8h23m-7-6 7 6-7 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </RouterLink>
      <slot />
    </div>
  </div>
  <div v-if="!ready" class="chapter" aria-live="polite">
    <RouterLink to="/"><img width="100" src="@/assets/images/soomgil.svg" alt="Soomgil"></RouterLink>
    <h2 :key="page">{{chapters[page]}}</h2>
    <div class="film-controls">
      <div class="pager">
        <button aria-label="이전 여행" @click="change(-1)">←</button>
        <button v-for="(title,i) in chapters" :key="title" :aria-label="title" :aria-current="i===page?'page':undefined" class="dot" @click="change(i-page)"></button>
        <button :aria-label="page===chapters.length-1?'숨길 소개로 이동':'다음 여행'"  @click="change(1)"><span v-if="page===chapters.length-1" class="intro-label">숨길 소개</span>→</button>
      </div>
      <RouterLink class="exit-album" :to="auth.isAuthenticated ? '/home' : '/login'">{{ auth.isAuthenticated ? '홈으로' : '로그인' }} ↗</RouterLink>
    </div>
  </div>
</section>
</template>
<style scoped>
.film{touch-action:pinch-zoom;height:100dvh;position:relative;isolation:isolate;overflow:hidden;display:grid;place-items:center;background:#fff;color:#162e44}
.stage{visibility:hidden;opacity:0}
.film:has(.stage.ready):before{opacity:.83}
.stage.loaded{visibility:visible;opacity:1}
.stage.ready :deep(.film-print){touch-action:pinch-zoom;cursor:zoom-in}
@media(prefers-reduced-motion:no-preference){.stage{transition:opacity .48s ease}}
.stage,.film:before{position:absolute;inset:0;pointer-events:none}
.film:before{content:'';background:url('@/assets/film/white-album.jpg') center/100% 100%;transition:opacity .8s}
.stage :deep(.film-print){width:min(22vw,34vh);aspect-ratio:.81;background:#fffefa;padding:clamp(5px,.7vw,12px);padding-bottom:clamp(19px,2.6vw,45px);box-sizing:border-box;box-shadow:0 2px 3px #33271640,3px 13px 30px #47372138;border-radius:2px;pointer-events:auto!important;cursor:zoom-in;touch-action:pinch-zoom;border:0}
.stage :deep(.film-print div){background:center/cover;width:100%;height:100%}
.film-controls{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:1vh;font-weight:600;font-size:14px}
.film-controls>*{pointer-events:auto}
.stage{top:clamp(130px,19vh,196px)}
.film a,.film button{color:inherit;background:none;border:none;cursor:pointer;text-decoration:none;font:inherit}
.film-controls button,.film-controls .exit-album{display:flex;align-items:center;gap:6px;padding:9px 14px!important;border-radius:99px;background:#ffffffed!important;box-shadow:0 2px 10px #1a30400c}


.copy{position:relative;text-align:center;opacity:0;width:min(82vw,900px);word-break:keep-all}
.film-brand{display:block;width:fit-content;margin:0 auto}
.film-brand img{display:block;width:clamp(96px,10vw,142px)}
.copy h1{width:100%;max-width:none;text-align:center;font:600 clamp(28px,min(3.5vw,6vh),48px)/1.24 Batang,serif;letter-spacing:-.065em;margin:clamp(16px,3vh,30px) 0 0;text-wrap:balance}
.copy p{font-size:clamp(15px,1.15vw,18px);line-height:1.55;color:#3d5060;margin:0;text-wrap:balance}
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
.next-actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:center;margin-top:clamp(18px,3.4vh,34px)}
.copy .start-trip{
  display:inline-flex;align-items:center;gap:26px;min-height:46px;padding:16px 26px;
  font-size:16px;font-weight:600;line-height:1.4;letter-spacing:-.025em;
  border-radius:12px;background:#19364b;color:#fffdf8;
  box-shadow:inset 0 1px 0 #ffffff24,0 5px 14px #142f431c;
}
.start-trip svg{color:#bee3f7}
.copy .start-trip:hover{background:#214b66}
.copy .start-trip:focus-visible{outline:3px solid #3778a3;outline-offset:4px}
@media(prefers-reduced-motion:no-preference){
  .start-trip,.start-trip svg{transition:background-color .25s,transform .25s}
  .start-trip:hover svg{transform:translateX(4px)}
  .start-trip:active{transform:translateY(1px)}
.chapter h2{animation:develop .48s ease-out}
}
@media(max-aspect-ratio:94/100){
.copy{width:min(92vw,620px)}
.copy h1{font-size:clamp(23px,6.4vw,34px)}
.copy p{font-size:14px}
.reel{--frame:min(38vw,18vh)}
.film-controls{font-size:12px}
}
@media(max-height:680px){
.copy h1{margin:6px 0}
.copy p{font-size:13px}
.reel{--frame:16vh;margin:8px auto;padding:12px 0}
.next-actions{margin-top:9px}
.copy .start-trip{padding:9px 17px}
}
@media(max-height:480px){
.film-brand img{width:80px} .copy>p{font-size:12px}
.copy{width:66vw}
.reel{--frame:14vh}
}
.stage :deep(.film-print:active){cursor:pointer}
.stage :deep(.film-print:focus-visible){outline:3px solid #3181cc}
.stage :deep(.film-print){aspect-ratio:auto;padding:clamp(5px,.6vw,11px);padding-bottom:clamp(14px,1.8vw,32px)}
.stage :deep(.film-print div){height:auto}
.stage :deep(.film-print div),.film-frame span,.exposure{
  filter:saturate(.95);
  box-shadow:inset 0 0 0 1px #3118070a;
}
.stage :deep(.film-print div)::before,.film-frame span::before,.exposure::before{
  content:'';position:absolute;inset:0;pointer-events:none;
  background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='g' color-interpolation-filters='sRGB'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.78' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3CfeComponentTransfer%3E%3CfeFuncA type='linear' slope='0' intercept='1'/%3E%3C/feComponentTransfer%3E%3C/filter%3E%3Cpath fill='gray' filter='url(%23g)' d='M0 0h160v160H0z'/%3E%3C/svg%3E");
  opacity:.13;mix-blend-mode:overlay;
}
.stage :deep(.film-print div){position:relative}
.stage :deep(.film-print div)::after,.film-frame span::after,.exposure::after{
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
.stamp{position:absolute;bottom:5%;right:4%;font:600 clamp(13px,2.3vw,23px)/1 monospace;letter-spacing:.06em;color:#ffac60;text-shadow:0 0 4px #eb5410,0 1px 3px #491e0d}
@media(max-height:540px){
.negative figure{padding:7px}
.negative[open]{gap:7px}
.copy h1{font-size:22px;margin:4px 0}
.copy p{font-size:13px}
}

.close-print{background:#ffffff24;color:white;border:1px solid #ffffff68;border-radius:32px;padding:10px 16px;font-size:16px;cursor:pointer}
@media(prefers-reduced-motion:no-preference){
.stage :deep(.film-print){
  box-shadow:0 2px 3px #33271628, 3px calc(8px + 16px * var(--lift,0)) calc(19px + 18px * var(--lift,0)) #47372133;
}
.stage :deep(.film-print:hover){box-shadow:0 9px 40px #39251566,0 0 0 3px white}
.negative[open] figure{animation:lift .44s cubic-bezier(.21,.78,.21,1)}
@keyframes lift{from{transform:translate(var(--from-x),var(--from-y)) scale(.35) rotate(-5deg);opacity:.35}}
.exposure{animation:develop .46s ease-out}
@keyframes develop{from{opacity:.45;transform:scale(.98)}}
}
@media(max-width:420px){.film-controls button{padding:8px!important}}

.chapter a:not(.exit-album){display:block;width:fit-content;margin:0 auto .7vh;pointer-events:auto}
.chapter img{display:block;width:clamp(72px,11vh,110px)}
.chapter{position:absolute;top:2%;inset-inline:0;text-align:center;pointer-events:none}
.chapter h2{
  margin:0;color:#1a3244;
  font:400 clamp(26px,min(2.6vw,4.6vh),42px)/1.3 'Iowan Old Style','AppleMyungjo','Noto Serif KR','Batang',serif;
  letter-spacing:-.035em;word-spacing:.06em;
}
.pager{display:flex;align-items:center;background:#ffffffed;border-radius:40px;box-shadow:0 2px 10px #1a30400c}
.pager button{font-size:20px;padding:6px 13px!important;background:none!important;box-shadow:none}
.pager .dot{padding:12px 6px!important}
.dot:before{content:'';width:7px;height:7px;border-radius:50%;background:#d1ccc5}
.dot[aria-current]:before{background:#18324a}
@media(orientation:portrait){.film:before{inset:50% auto auto 50%;width:100dvh;height:100vw;transform:translate(-50%,-50%) rotate(-90deg)}}
@media(max-width:700px){
  .chapter h2{font-size:clamp(22px,6.4vw,30px)}
}
@media(max-height:520px){.stage{top:100px}.chapter img{width:56px}.chapter{top:1%}.chapter h2{font-size:20px}}

.film .stage { top:0 }
.film .chapter { top:49%; transform:translateY(-50%); width:fit-content; margin:auto }
.film .stage :deep(.film-print) { padding:clamp(4px,.48vw,9px); background:#fff; box-shadow:1px 3px 9px #2f271b22 }
.stage :deep(.film-print span) { display:block; padding:7px 0 3px; font:500 clamp(11px,1vw,16px)/1.4 'Nanum Pen Script','AppleMyungjo','Batang',serif; letter-spacing:-.04em; color:#353329; word-break:keep-all }
.film .stage :deep(.film-print:hover) { box-shadow:0 8px 22px #18283c40 }
@media(max-width:700px),(max-height:530px) {
 .stage :deep(.film-print span) { display:none }
 .chapter .film-controls { gap:3px; flex-direction:column }
 .chapter .film-controls button { padding:5px 8px!important }
 .chapter .film-controls .dot { padding:8px 5px!important }
 .chapter .film-controls .exit-album { padding:4px 10px!important; font-size:12px }
 .chapter h2 { font-size:clamp(18px,5vw,24px) }
}
.chapter .pager button { min-height:36px; min-width:26px }
.chapter .pager .dot { display:grid; place-items:center; padding:0!important }
.intro-label { font-size:13px; white-space:nowrap }
@media(max-width:600px) { .chapter .film-controls .exit-album { min-height:36px; font-size:14px } }
</style>
