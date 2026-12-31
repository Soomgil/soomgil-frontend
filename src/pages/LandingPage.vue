<script setup lang="ts">
import { questions, travelResult, type Choice } from '@/components/home/travelQuiz'
import FilmIntro from '@/components/home/FilmIntro.vue'
import PassportIssue from '@/components/home/PassportIssue.vue'
import { computed, ref, nextTick, onMounted } from 'vue'
import scenes from '@/assets/backgrounds/pass-scenes.jpg'
const types = [
  {name:'쉼표 물범', code:'REST', color:'#d8efff', line:'좋은 풍경 앞에서는 시계도 잠깐 꺼둬요.', variants:['느긋한 휴양가','감성 충전가'], places:'강릉 안목해변 · 제주 세화해변', tip:'빈 오후에 마음에 드는 바다가 보이면 그대로 머물러요.', plan:'뷰가 좋은 창가 자리와 조용한 숙소부터 예약해요.'},
  {name:'찰칵 햄스터', code:'SNAP', color:'#ffe6cd', line:'노을이 지기 전, 딱 한 장만 더!', variants:['순간 수집가','감성 큐레이터'], places:'서울 북촌 · 부산 청사포', tip:'예정에 없던 골목에서 만난 빛과 표정을 오래 간직해요.', plan:'해가 지는 시간에 맞춰 가장 예쁜 자리를 미리 찾아둬요.'},
  {name:'탐험 수달', code:'TREK', color:'#d9f2e4', line:'지도에 없는 샛길도 궁금하잖아요.', variants:['즉흥 모험가','루트 설계자'], places:'제주 올레길 · 강릉 바우길', tip:'현지인이 알려준 길이라면 계획에 없던 언덕도 올라가요.', plan:'걸을 길과 쉴 곳을 연결해 하루를 알차게 설계해요.'},
  {name:'한입 토끼', code:'BITE', color:'#ffe0eb', line:'한 입만 먹어봐요. 이게 여행의 맛이죠.', variants:['로컬 수집가','미식 탐험가'], places:'전주 남부시장 · 부산 해운대시장', tip:'시장 골목을 걷다 고소한 냄새가 나는 가게에 들어가요.', plan:'제철 음식과 영업시간을 확인해 오늘의 한 끼를 완성해요.'},
]
const pairs = [
  ['느린 파도 클럽','강릉 안목해변 → 바다 앞 카페','아무것도 하지 않는 시간까지 잘 맞아요. 돌아갈 기차 시간만 잊지 마세요.'],
  ['노을을 기다리는 둘','부산 동백섬 → 광안리 해변','한 명은 쉬고 한 명은 찍는 동안 같은 노을을 즐겨요. 사진 찍을 시간을 넉넉히 남겨요.'],
  ['산책과 낮잠 사이','제주 비자림 → 세화해변','수달이 길을 찾고 물범이 쉴 곳을 찾아요. 산책은 짧은 코스부터 시작해요.'],
  ['바다 앞 브런치단','강릉 중앙시장 → 경포해변','토끼가 고른 간식을 들고 물범의 명당으로 가요. 긴 줄은 피하고 포장해 보세요.'],
  ['서로의 전속 사진가','서울 북촌 → 서촌 골목','골목마다 서로의 인생 사진을 남겨요. 카메라를 내려놓고 같이 바라볼 시간도 챙겨요.'],
  ['골목 탐사 사진관','부산 흰여울문화마을 → 절영해안산책로','수달이 발견한 길을 햄스터가 기록해요. 촬영하는 동안 다음 길을 같이 골라요.'],
  ['한 컷 한 입','전주 한옥마을 → 남부시장','햄스터가 구도를 잡고 토끼가 메뉴를 골라요. 음식이 식기 전에 한 컷만!'],
  ['샛길 원정대','제주 오름 산책 → 올레길','새로운 길을 만나면 둘 다 눈이 반짝여요. 해 지기 전 돌아설 지점을 정해 두세요.'],
  ['골목길 미식 탐험대','서울 성곽길 → 광장시장','수달이 골목을 찾고 토끼가 단골집을 알아봐요. 배고프기 전에 산책을 마쳐요.'],
  ['두 배로 맛보는 여행','부산 자갈치시장 → 부평깡통시장','한 메뉴씩 나누면 두 배로 맛볼 수 있어요. 마지막 디저트를 위한 여유도 남겨요.'],
] as const
const dialog = ref<HTMLDialogElement>()
const panel = ref<'quiz'|'pass'|'match'|'invite'|'issue'>('quiz')
const answers = ref<Choice[]>([])
const result = ref<number>()
const raw = new URLSearchParams(location.hash.slice(1)).get('friend')
const invited = raw && /^[0-7]$/.test(raw) ? Number(raw) : undefined
const friend = ref(invited)
const me = computed(()=>types[Math.floor((result.value??0)/2)]!)
const other = computed(()=>types[Math.floor((friend.value??0)/2)]!)
const pair = computed(()=>{
  const [a,b] = [types.indexOf(me.value),types.indexOf(other.value)].sort((x,y)=>x-y)
  return pairs[[0,4,7,9][a!]!+b!-a!]!
})
const link = computed(()=>location.origin+location.pathname+'#friend='+result.value)
const message = ref('')
const q = computed(()=>questions[answers.value.length]!)
function tile(i:number,n=4){return {backgroundPosition:(i%n)*100/(n-1)+'% '+Math.floor(i/n)*100/(n-1)+'%'}}
function show(page:typeof panel.value){
  panel.value=page
  message.value=''
  if(!dialog.value?.open) dialog.value?.showModal()
  nextTick(()=>{ if(dialog.value) dialog.value.scrollTop=0; dialog.value?.querySelector('h2')?.focus({preventScroll:true}) })
}
function start(){
  answers.value=[]
  friend.value=invited
  show('quiz')
}
function answer(choice:Choice){
  answers.value.push(choice)
  if(answers.value.length<questions.length) return show('quiz')
  result.value=travelResult(answers.value)
  show('issue')
}
async function share(native=false){
  try{
    if(native && navigator.share){
      await navigator.share({title:'숨길 여행 궁합',text:'나는 '+me.value.name+'! 우리 같이 여행하면 어떨까?',url:link.value})
    }else{
      await navigator.clipboard.writeText(link.value)
      message.value='초대 링크를 복사했어요. 친구에게 보내주세요.'
    }
  }catch(e){if((e as Error).name!=='AbortError')message.value='아래 링크를 복사해 주세요.'}
}
async function download(){
  const img=new Image()
  img.src=scenes
  await img.decode()
  const c=document.createElement('canvas')
  c.width=1080;c.height=1350
  const ctx=c.getContext('2d')!
  ctx.fillStyle=me.value.color;ctx.fillRect(0,0,1080,1350)
  const i=types.indexOf(me.value),w=img.width/2,h=img.height/2
  ctx.drawImage(img,i%2*w,Math.floor(i/2)*h,w,h,0,280,1080,720)
  ctx.fillStyle='#102e50';ctx.textAlign='center'
  for(const [text,y,size] of [['SOOMGIL   /   MY TRAVEL PASS',100,38],[me.value.name,224,92],[me.value.variants[result.value!%2]!,1120,65],[me.value.line,1230,42]] as const){
    ctx.font='bold '+size+'px sans-serif';ctx.fillText(text,540,y,990)
  }
  const a=document.createElement('a')
  a.download='숨길-'+me.value.name+'.png';a.href=c.toDataURL();a.click()
}
onMounted(()=>{
  if(invited!==undefined)show('invite')
})
</script>
<template>
<div class="passport-preview immersive">
  <FilmIntro />
  <dialog :class="panel" ref="dialog" aria-labelledby="quiz-title" @click.self="dialog?.close()">
    <article :key="panel+answers.length">
      <button class="close" aria-label="닫기" @click="dialog?.close()">×</button>
      <template v-if="panel==='issue'">
        <div class="label">SOOMGIL　/　MY TRAVEL PASS</div>
        <h2 id="quiz-title" tabindex="-1">나의 여행 탑승권 발급 중</h2>
        <PassportIssue :type="types.indexOf(me)" :name="me.name" :variant="me.variants[result!%2]!" @issued="dialog?.open && show('pass')" />
      </template>
      <template v-if="panel==='quiz'">

        <div class="label"><span aria-hidden="true" class="material-symbols-rounded">flight_takeoff</span>여행 MBTI　{{String(answers.length+1).padStart(2,'0')}} / {{String(questions.length).padStart(2,'0')}}</div>
        <progress aria-label="검사 진행률" :value="answers.length+1" :max="questions.length"/>
        <h2 id="quiz-title" tabindex="-1">{{q.q}}</h2>
        <div :class="q.answers[0]?.photo!==undefined?'photos':'choices'">
          <button v-for="(a,i) in q.answers" :key="a.text" @click="answer(a)">
            <span v-if="a.photo!==undefined" class="tile" :style="tile(a.photo)"></span><span v-else class="letter">{{String.fromCharCode(65+i)}}</span>{{a.text}}
          </button>
        </div>
        <button v-if="answers.length" class="sub" @click="answers.pop();show('quiz')">← 이전 질문</button>
      </template>
      <template v-if="panel==='pass' && result!==undefined">
        <div class="label"><span class="material-symbols-rounded" aria-hidden="true">flight_takeoff</span> MY TRAVEL PASS　/　{{me.code}}</div>
        <h2 id="quiz-title" tabindex="-1">{{me.variants[result%2]}}, {{me.name}}</h2>
        <div class="ticket" :style="{background:me.color}">
          <div class="scene" :style="tile(Math.floor(result/2),2)"></div>
          <strong>{{me.line}}</strong><p>{{result%2?me.plan:me.tip}}</p>
          <div class="dest"><span>추천 여행지</span>　{{me.places}}</div>
        </div>
        <button v-if="invited!==undefined" class="primary" @click="show('match')">친구와 궁합 확인하기　→</button>
        <button v-else class="primary" @click="share(true)">친구에게 궁합 초대장 보내기　↗</button>
        <div class="tools"><button @click="share()"><span class="material-symbols-rounded" aria-hidden="true">link</span>링크 복사</button>
          <button @click="download"><span class="material-symbols-rounded" aria-hidden="true">download</span>카드 저장</button>
          <button @click="start"><span class="material-symbols-rounded" aria-hidden="true">refresh</span>다시 검사</button></div>
        <small role="status">{{message}}</small>
        <input v-if="message.startsWith('아래')" :value="link" readonly aria-label="초대 링크" @focus="($event.target as HTMLInputElement).select()">
        <details v-if="invited===undefined"><summary>친구 없이 궁합 체험하기</summary>
          <button v-for="(t,i) in types" :key="t.code" class="sample" @click="friend=i*2;show('match')">{{t.name}}</button>
        </details>
      </template>
      <template v-else-if="panel==='invite'">
        <div class="label">TRAVEL INVITATION</div>
        <h2 id="quiz-title" tabindex="-1">{{other.name}} 친구가<br>궁합 초대장을 보냈어요</h2>
        <div class="scene" :style="tile(types.indexOf(other),2)"></div>
        <p>우리 둘이 여행을 가면 어떨까요?<br>나도 검사하고 둘만의 추천 코스를 확인해요.</p>
        <button class="primary" @click="start">나도 검사하고 궁합 보기　→</button>
      </template>
      <template v-else-if="panel==='match'">
        <div class="label">{{invited===undefined?'궁합 미리보기':'우리의 여행 궁합'}}</div>
        <h2 id="quiz-title" tabindex="-1">{{pair[0]}}</h2>
        <div class="duo"><div v-for="(t,i) in [me,other]" :key="i"><div class="scene" :style="tile(types.indexOf(t),2)"></div>{{i?'친구':'나'}} · {{t.name}}</div></div>
        <p>{{pair[2]}}</p>
        <div class="course"><strong>둘만의 추천 코스</strong>{{pair[1]}}</div>
        <RouterLink class="primary" to="/my-trips">함께 여행 계획하기　→</RouterLink>
        <button class="sub" @click="show('pass')">내 탑승권으로 돌아가기</button>
      </template>
    </article>
  </dialog>
</div>
</template>
<style scoped>
.passport-preview{color:#102b4d;background:white;font-size:16px;letter-spacing:-.035em;line-height:1.5;--blue:#146de0}
:global(body:has(.passport-preview dialog[open])){overflow:hidden}
.wide{width:min(88%,1180px);margin:auto}
button,a{font:inherit;letter-spacing:inherit;cursor:pointer;border:0;background:none;padding:0;color:inherit;text-decoration:none;transition:transform .22s,color .22s,background-color .22s}
button:active{transform:scale(.97)}
.bar,nav,.actions,.tools,.label,.marker,.primary,.duo{display:flex;align-items:center}
.bar{height:78px;justify-content:space-between;font-weight:650}
.bar img{display:block}nav{gap:38px}.actions{gap:24px;font-size:15px}
.join{background:#eaf4ff;color:var(--blue);padding:10px 20px;border-radius:24px}
nav a:hover,.tools button:hover,.sub:hover{color:var(--blue)}
.pass-hero{position:relative;isolation:isolate;overflow:hidden;background:#e4f3ff}
.pass-hero:before,.pass-hero:after{content:"";position:absolute;inset:0;z-index:-2}
.pass-hero:before{background:url('@/assets/backgrounds/friends-airport.jpg') right center/100% 100% no-repeat;animation:breathe 14s ease-in-out infinite alternate}
.pass-hero:after{z-index:-1;background:linear-gradient(90deg,#e3f3ff 2%,#e3f3fff5 23%,#e3f3ff00 48%)}
.pass-hero .wide{padding-block:clamp(38px,4vw,80px);animation:appear .65s}
.label{gap:9px;color:#1265c7;font-size:14px;font-weight:770;letter-spacing:.1em}
h1,h2{margin:18px 0;color:inherit;font:inherit;font-weight:840;font-size:clamp(34px,3.3vw,48px);line-height:1.22;letter-spacing:-.055em;max-width:none;word-break:keep-all}
h1{font-size:clamp(46px,4.5vw,76px);line-height:1.14}
em{color:var(--blue);font-style:normal}
p{margin:18px 0 30px;color:#4d6380;font-size:clamp(16px,1.3vw,20px);line-height:1.68;word-break:keep-all}
.primary{width:fit-content;justify-content:center;gap:24px;background:var(--blue);font-size:18px;font-weight:720;padding:17px 30px;border-radius:16px;color:white;box-shadow:0 7px 18px #135eb921}
.primary:hover{background:#095ac5;transform:translateY(-2px)}
.primary span{font-size:24px;line-height:1}
small{display:block;font-size:14px;color:#546d8b;margin-top:14px}
.pass-hero small{padding-left:16px}
.feature{display:grid;grid-template-columns:4fr 6fr;gap:6%;align-items:center;padding:90px 0;border-bottom:1px solid #e3edf6}
.feature a{font-weight:730;color:var(--blue)}
.demo{aspect-ratio:1.8;background:#abddfb;overflow:hidden;position:relative;border-radius:28px;box-shadow:inset 0 0 0 1px #13264015;isolation:isolate}
.demo svg{position:absolute;inset:0;width:100%;height:100%;z-index:-1}
.demo>b,.marker,.memo{position:absolute;background:white;border-radius:13px;box-shadow:0 5px 18px #15436d22;padding:10px 15px;left:4%;top:7%}
.marker{top:62%;left:17%;transform:translate(-50%,-50%);gap:6px;padding:6px 12px 6px 6px;font-weight:700}
.marker:nth-of-type(2){top:48%;left:46%}.marker:nth-of-type(3){top:30%;left:82%}
.marker i{background:var(--blue);color:white;font-style:normal;width:26px;line-height:26px;text-align:center;border-radius:50%}
.cursor{position:absolute;left:65%;top:39%;color:#156de3;font-size:24px;transform:rotate(-135deg)}
.cursor b{position:absolute;right:18px;top:-3px;transform:rotate(135deg);font-size:13px;background:#156de3;color:white;border-radius:10px;padding:4px 10px;width:max-content}
.memo{background:#fff2ae;top:69%;left:57%;transform:rotate(-4deg);font-size:15px}
.visible .path{stroke-dasharray:1;animation:trace 2s ease both}
.visible .cursor{animation:point 2.3s ease both}
.visible .marker,.visible .memo{animation:fade .5s calc(var(--i,4)*.53s) both}
#collect{grid-template-columns:6fr 4fr}
.board{grid-area:1/1;display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.tile{display:block;background:url('@/assets/backgrounds/travel-choices.webp') 0 0/407% 407%;aspect-ratio:1;border-radius:18px;position:relative}
.board span{position:absolute;bottom:10px;right:10px;background:#fff;width:36px;line-height:36px;border-radius:50%;font-size:22px}
.board [aria-pressed=true] span{color:#f14367;animation:pop .32s}
.visible .board button,.visible .stories button{animation:appear .52s calc(var(--i)*.09s) backwards}
#stories{display:block;text-align:center;border:0}
#stories .label{justify-content:center}
.stories{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin:36px 0}
.stories button{text-align:left;font-size:20px;font-weight:740}
.stories img,.cover{width:100%;display:block;aspect-ratio:1.65;object-fit:cover;border-radius:20px;transition:transform .35s}
.stories button:hover img,.board button:hover{transform:translateY(-4px)}
.stories small{font-weight:550;margin-bottom:6px}
.last{text-align:center;padding:62px 16px 80px;background:linear-gradient(110deg,#e6f5ff,#f3f2ff)}
.last .primary{margin:26px auto 0}
dialog{position:fixed;inset:0;margin:auto;width:min(92%,500px);max-height:90dvh;padding:0;border:0;background:white;color:inherit;border-radius:26px;box-shadow:0 30px 100px #14284838;overscroll-behavior:contain}
dialog::backdrop{background:#0c244559;backdrop-filter:blur(7px)}
article{position:relative;display:block;padding:34px;background:white;animation:appear .28s}
.close{position:absolute;right:20px;top:20px;background:#f0f5fa;width:36px;height:36px;border-radius:50%;font-size:24px}
dialog h2{font-size:27px;outline:none;margin:20px 0}
dialog .label{font-size:12px}
dialog .primary{width:100%;margin-top:20px;font-size:16px;padding:15px 8px}
dialog p{font-size:16px;margin:16px 0}
progress{accent-color:var(--blue);width:100%;height:8px;margin-top:24px}
.photos,.choices{display:grid;gap:14px}
.photos{grid-template-columns:1fr 1fr}
.photos button{font-weight:680}
.photos span{margin-bottom:6px}
.choices button,.course,.sample{border-radius:15px;background:#f1f7ff;padding:18px;text-align:left;font-weight:630}
@media(hover:hover){.choices button:hover,.sample:hover{color:var(--blue);background:#dfedff}}
.photos button:hover span{box-shadow:0 0 0 3px #2690ff}
.sub,summary{display:block;margin:20px auto 0;text-align:center;font-size:14px;color:#546d88;cursor:pointer}
.scene{aspect-ratio:1.5;background:url('@/assets/backgrounds/pass-scenes.jpg') 0 0/200% 200%;border-radius:18px}
.ticket{border-radius:18px;text-align:center;overflow:hidden}
.ticket .scene{border-radius:0}
.ticket strong{display:block;font-size:19px;margin:20px 12px 0;word-break:keep-all}
.ticket p{padding:0 18px;margin-top:6px}
.dest{padding:15px 4px;border-top:2px dashed white;font-size:14px}
.tools{justify-content:space-evenly;margin:20px 0 0;font-weight:660;font-size:15px}
dialog small{text-align:center;color:var(--blue)}
.sample{width:48%;padding:12px;text-align:center;margin:8px 1% 0}
.duo{gap:12px;text-align:center;font-weight:650}
.duo>div{flex:1}
.duo .scene{margin-bottom:10px}
.course strong{display:block;color:var(--blue);font-size:14px;margin-bottom:4px}
input{width:100%}
@keyframes appear{from{opacity:0;transform:translateY(14px)}}
@keyframes pop{50%{transform:scale(1.25)}}
@keyframes fade{from{opacity:0;translate:0 8px}}
@keyframes trace{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes point{from{translate:-200px 90px}to{translate:0}}
@keyframes breathe{to{transform:scale(1.018)}}
@media(min-width:901px){.pass-hero{height:31vw;min-height:375px;display:flex;align-items:center}.pass-hero .wide{padding:0;max-width:1420px}.pass-hero:before{background-size:cover;background-position:right center}.pass-hero p{margin:15px 0 22px}}
@media(min-width:901px) and (max-width:1220px){.pass-hero:before{background-size:107% auto;background-position:right center;mask-image:linear-gradient(transparent,#000 12%,#000 87%,transparent)}.pass-hero h1{font-size:44px}.pass-hero p{font-size:14px}.pass-hero .primary{font-size:16px;padding:14px 22px}.pass-hero:after{background:linear-gradient(90deg,#e3f3ff 24%,transparent 45%)}}
@media(max-width:900px){
nav{display:none}.bar{height:64px}.bar img{width:108px}.actions{font-size:14px;gap:14px}.join{padding:8px 14px}
.pass-hero{text-align:center}.pass-hero:before{background-size:162% auto;background-position:right bottom}
.pass-hero:after{background:linear-gradient(#e4f3ff calc(100% - 46vw),transparent calc(100% - 30vw))}
.pass-hero .wide{padding:36px 0 48vw}.pass-hero .label{justify-content:center;font-size:12px}
.pass-hero .primary{margin:auto;font-size:16px}.pass-hero small{padding:0;font-size:13px}
h1{font-size:43px}p{font-size:15px;margin:16px 0 22px}
.feature,#collect{grid-template-columns:1fr;gap:26px;padding:52px 0}
.board{grid-area:auto;gap:7px}.board span{bottom:6px;right:6px;font-size:17px;width:28px;line-height:28px}
.stories{grid-template-columns:1fr;gap:28px}
.demo{font-size:12px;border-radius:18px}.memo{font-size:11px}.demo>b,.memo{padding:6px 10px}
.marker{padding:3px 6px 3px 3px;gap:3px}.marker i{width:19px;line-height:19px}
.cursor{font-size:16px}.cursor b{font-size:10px}
article{padding:28px 20px}.close{right:12px;top:15px}dialog h2{font-size:23px}
.photos button,.tools,.dest{font-size:14px}
}

.immersive dialog:is(.quiz,.issue){max-width:none;max-height:none;width:100%;height:100dvh;border-radius:0;background:radial-gradient(ellipse at 50% 35%,#fffefa 12%,#f6ead9 95%)}
.immersive dialog.issue{background:radial-gradient(ellipse at 50% 40%,white,#cce9ff)}
.immersive dialog:is(.quiz,.issue) article{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100%;background:none;text-align:center;padding:62px 5vw;isolation:isolate;overflow:clip}
.immersive dialog.quiz{overflow-x:hidden;background:#fbf3e9 url('@/assets/backgrounds/travel-quiz-desk.webp') center/cover no-repeat}
.immersive .quiz .label{letter-spacing:.025em}
.immersive .quiz .label span{font-size:22px}
.immersive dialog.quiz article{padding:72px 7vw}
.immersive .quiz progress{margin-top:14px}
.immersive .quiz h2{text-wrap:balance}
.immersive .quiz .close{box-shadow:0 3px 16px #6d4d2114}
.immersive .quiz .sub{font-weight:680}
.immersive .choices button{display:flex;align-items:center;gap:15px;word-break:keep-all}
.letter{display:inline-grid;place-items:center;width:32px;height:32px;border-radius:50%;background:#eaf3fe;color:#155aa8;font-size:14px;flex:none}
@media(hover:hover){.immersive .choices button:hover .letter{background:#176cdc;color:white}}
.immersive .pass .tools button{display:inline-flex;align-items:center;gap:5px;padding:9px 6px}
.immersive .pass .tools span{font-size:19px;color:#3269aa}
.immersive .pass .tools{margin:8px 0 0}
.immersive .pass .tools+small:empty{display:none}
.immersive .pass .label{letter-spacing:.12em}
.immersive .pass h2{font-size:clamp(21px,3vw,27px);margin:12px 0 18px}
.immersive .pass .dest{background:#ffffff70;border-top:1px dashed #29476645;font-weight:670;position:relative}
.immersive .dest span{color:#49647e;font-size:12px}
.immersive .dest:before,.immersive .dest:after{content:'';width:22px;height:22px;position:absolute;top:-11px;left:-11px;border-radius:50%;background:white}
.immersive .dest:after{left:auto;right:-11px}
.immersive .ticket{border-radius:20px}
.immersive .pass summary{margin-top:6px;text-decoration:underline;text-underline-offset:4px}
.immersive .pass .sample{text-align:center;font-size:14px}
.immersive .pass .sample:hover{color:#135fcb}
.immersive .pass .label span{font-size:20px}
.immersive .pass::backdrop{background:#17335566;backdrop-filter:blur(15px)}
.immersive .pass{max-height:94dvh}
.immersive .pass article{padding:28px}
.immersive .ticket .scene{width:100%}

.immersive .quiz .label,.immersive .issue .label{font-size:15px}
.immersive .quiz progress{width:min(360px,80vw);appearance:none;height:8px;accent-color:#1481ee;border:0;background:#dfdfdb;border-radius:8px;overflow:hidden}
.immersive .quiz progress::-webkit-progress-bar{background:#dfdfdb}
.immersive .quiz progress::-webkit-progress-value{background:#1481ee;border-radius:8px}
.immersive .quiz progress::-moz-progress-bar{background:#1481ee}
.immersive .quiz h2,.immersive .issue h2{font-size:clamp(26px,min(3.25vw,5.4vh),50px);margin:22px auto 54px}
.immersive .issue h2{margin-bottom:0}
.immersive .photos{grid-template-columns:repeat(4,1fr);width:min(100%,142vh,1280px);gap:2vw}
.immersive .photos button{padding:12px 12px 18px;background:#fffefa;border-radius:6px;box-shadow:0 14px 28px #57370926,0 3px 5px #6336051a;font-size:clamp(16px,1.55vw,24px);rotate:-4deg;transition:rotate .32s,transform .32s;animation:deal .58s ease backwards}
.immersive .photos button:nth-child(2n){rotate:3deg;animation-delay:.08s}
.immersive .photos button:nth-child(3){rotate:-2deg;animation-delay:.14s}
.immersive .photos button:nth-child(4){rotate:5deg;animation-delay:.2s}
@media(hover:hover){.immersive .photos button:is(:hover,:focus-visible){transform:translateY(-14px);rotate:0deg;outline:3px solid #1696f6}}
.immersive .photos span{border-radius:2px;margin-bottom:14px}
.immersive .photos button:hover span{box-shadow:none}
.immersive .choices{width:min(100%,620px)}
.immersive .choices button{background:#fffdf8;box-shadow:0 3px 8px #57370916;padding:16px 22px;font-size:18px;animation:appear .35s backwards}
@media(hover:hover){.immersive .choices button:hover{background:white;transform:translateX(5px);box-shadow:0 0 0 2px #1696f6}}
.immersive .quiz .sub{margin:40px auto 0;padding:10px}
.immersive .quiz .close,.immersive .issue .close{right:4%;top:24px;background:#ffffffbe;z-index:2}
.immersive .quiz .sub,.immersive .quiz .label{color:#1b548b}
@keyframes deal{from{opacity:0;transform:translate(0,44px) rotate(-10deg) scale(.86)}}
@media(max-width:850px){
.immersive dialog.quiz article{padding:70px 6vw 40px}
.immersive .pass article{padding:23px 18px}
.immersive .pass .tools button{font-size:13px;gap:3px}
.immersive .pass .tools span{font-size:16px}
.immersive .pass .ticket strong{font-size:17px}
.immersive .pass .ticket p{font-size:14px}
.immersive .quiz progress{width:62vw}
.immersive .quiz .label{font-size:13px}
.immersive .photos{grid-template-columns:1fr 1fr;gap:16px;width:min(100%,52vh)}
.immersive .photos button{padding:7px 7px 10px;font-size:14px}
.immersive .photos span{margin-bottom:6px}
.immersive .quiz h2{margin:16px 0 28px}
.immersive .choices button{font-size:16px;padding:18px}
.immersive .quiz .sub{margin-top:22px}
}


.journal{scroll-margin-top:16px;padding:clamp(42px,6vw,92px) 5%;background:linear-gradient(180deg,#f3f9ff,#fff)}
.switcher{scroll-margin-block:100px;display:flex;width:fit-content;margin:auto;padding:5px;background:#deedfc;border-radius:18px}
.switcher button{display:flex;align-items:center;justify-content:center;gap:8px;border-radius:14px;padding:13px 25px;font-size:16px;font-weight:690;color:#496782}
.switcher button[aria-pressed=true]{color:#1162c5;background:white;box-shadow:0 3px 12px #00458b15}
.switcher span{font-size:20px}
.journal .feature{margin:32px auto 0;width:min(100%,1190px);padding:clamp(30px,4vw,62px);min-height:min(42vw,532px);background:white;box-shadow:0 15px 56px #2349710e,0 2px 7px #23497105;border-radius:32px;border:1px solid #dfeaf5;animation:appear .42s}
.journal .feature .label{letter-spacing:.04em}
.journal .feature a{display:inline-flex;padding:11px 19px;background:#eaf4ff;border-radius:13px}
.journal .feature a:hover{background:#d9eaff}
.journal .feature h2{font-size:clamp(28px,3vw,42px)}
.journal .feature p{font-size:17px}
.journal #collect{grid-template-columns:4fr 6fr}
.journal .board{grid-area:auto;max-width:540px;justify-self:center;width:100%}
.journal .stories{margin:26px 0}
.immersive .last{background:white;padding:10px 16px 70px}
.immersive .last h2{font-size:clamp(24px,3vw,36px)}
.immersive .quiz .photos button{font-size:clamp(14px,1.24vw,20px);word-break:keep-all}
.immersive .quiz h2{max-width:20em}
@media(max-width:900px){
.journal .feature,.journal #collect{grid-template-columns:1fr;margin-top:20px;padding:24px 16px;border-radius:24px;text-align:center}
.journal .label{justify-content:center;font-size:12px}
.journal .feature p{font-size:14px;margin:12px 0 16px}
.journal .feature h2{margin:14px 0}
.journal .feature a{font-size:14px}
.switcher{width:min(100%,430px)}
.switcher button{padding:12px 0;font-size:13px;gap:4px;flex:1}
.switcher span{font-size:16px}
.journal .stories{display:flex;overflow:auto;scroll-snap-type:x mandatory;gap:12px}
.journal .stories button{flex:0 0 88%;scroll-snap-align:start;font-size:16px}
}
@media(max-width:400px){.immersive .quiz .photos button{font-size:13px}}
@media(prefers-reduced-motion:reduce){.passport-preview *,.pass-hero:before{animation:none!important;transition:none!important}}
</style>
