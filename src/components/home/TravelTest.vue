<script setup lang="ts">
import TicketIcon from './TicketIcon.vue'
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { companionNames, useTravelType, type TravelCode } from '@/composables/useTravelType'
import { analyze, cards, cardUrl, cleanName, interests, inviteHash, mbtis, nameLimit, questions, readFriend, score, shuffle,
  tieBreaker, validQuiz, version, type Quiz } from './travelQuiz'
import { useAuthStore } from '@/stores/auth.store'
import { barNames, compatibility, loadMatchups, matchup, named, type Matchups } from './matchup'
import personalityFriends from '@/assets/backgrounds/film-pass-friends.jpg'

const props=defineProps<{compact?:boolean;landing?:boolean}>()
const emit=defineEmits<{search:[keyword:string]}>()
const {code,quiz,owner,save,refresh}=useTravelType()
const dialog=ref<HTMLDialogElement>()
type Step='invite'|'intro'|'question'|'tie'|'mbti'|'axis'|'pass'|'name'|'sample'|'match'
const step=ref<Step>('intro')
const invited=props.landing?readFriend(location.hash):undefined
const friend=ref(invited?.code)
const friendId=ref(invited?.id)
const friendCard=computed(()=>friendId.value?cards.get(friendId.value):undefined)
const invitationCard=computed(()=>step.value==='name'?card.value:friendCard.value)
const friendName=invited?.name??'친구'
const current=ref<Quiz>()
const pending=ref(false), failed=ref(false), message=ref('')
const guestKey='soomgil.travel.v5.pending'
function guest():Quiz|undefined {
  try {
    const stored=JSON.parse(sessionStorage.getItem(guestKey)??'null')
    if(validQuiz(stored))return stored
  } catch { /* 저장소가 차단되어도 검사는 가능하다. */ }
}
const draft=ref(guest())
const mine=computed(()=>quiz.value??(!owner.value?draft.value:undefined))
const myCard=computed(()=>mine.value && cards.get(mine.value.mbti+'-'+mine.value.primary))
const answers=ref<string[]>([])
const index=ref(0)
const letters=ref('')
const axes=[
  ['E · 사람들과 어울리며 충전해요','I · 혼자 보내는 시간에 충전해요'],
  ['S · 구체적인 경험에 집중해요','N · 의미와 가능성을 떠올려요'],
  ['T · 논리와 기준을 먼저 봐요','F · 사람과 감정을 먼저 봐요'],
  ['J · 미리 정하면 마음이 편해요','P · 상황에 맞게 바꾸는 게 편해요']
]
let order=questions.map(q=>q.options)
let extra=tieBreaker.options
const tie=ref<TravelCode>()
const leaders=computed(()=>answers.value.length===questions.length?score(answers.value).leaders:[])
const question=computed(()=>questions[index.value]!)
const primary=computed(()=>current.value?.primary??code.value)
const card=computed(()=>current.value?cards.get(current.value.mbti+'-'+current.value.primary):undefined)
const info=computed(()=>current.value?analyze(current.value.answers,current.value.primary):undefined)
const traits={
  TREK:['탐험','산이든 골목이든, 모르는 길이면 일단 궁금해요.','트레킹','모르는 길이면 일단 궁금한 사람'],
  SNAP:['기록','마음에 걸리는 순간을 사진이나 이야기로 남겨요.','야경','마음에 걸린 장면은 꼭 남기는 사람'],
  REST:['휴식','한곳에 오래 머물며 느긋하게 쉬는 시간이 소중해요.','바다','푹 쉬어야 여행한 것 같은 사람'],
  BITE:['미식','그곳에서만 맛볼 수 있는 음식으로 여행을 기억해요.','카페','맛으로 여행을 기억하는 사람']
} as const
const sentences = (text: string) => text.replace(/([.!?…][”’]?)\s+/gu, '$1\n')
const ranked=computed(()=>{
  const counts=info.value?.counts
  if(!counts)return []
  return interests.filter(k=>counts[k]).sort((a,b)=>counts[b]-counts[a]||Number(b===primary.value)-Number(a===primary.value))
})
const matchups=shallowRef<Matchups>(), unavailable=ref(false)
const match=computed(()=>{
  if(!friend.value||!primary.value)return
  if(card.value&&friendCard.value){
    if(matchups.value)return matchup(matchups.value,card.value.id,friendCard.value.id,friendName)
    // 기다리는 동안 다른 도장을 먼저 보여 주지 않는다.
    if(!unavailable.value)return
  }
  // MBTI를 모르는 초대나 미리 보기, 문구를 내려받지 못했을 때는 여행 성향만으로 설명한다.
  return compatibility(primary.value,friend.value,friendName)
})
function prepare(){
  if(matchups.value)return
  unavailable.value=false
  loadMatchups().then(data=>{matchups.value=data})
    .catch(()=>{unavailable.value=true})
    // 기다리던 화면이 결과로 바뀌면 제목으로 포커스를 다시 옮긴다.
    .finally(()=>{if(step.value==='match'&&dialog.value?.open)void show('match')})
}
const sampleCode=ref<TravelCode>(), sampleMbti=ref('')
function sample(){
  prepare()
  show('sample')
}
function preview(){
  friend.value=sampleCode.value
  friendId.value=sampleCode.value&&sampleMbti.value?sampleMbti.value+'-'+sampleCode.value:undefined
  show('match')
}
const auth=useAuthStore()
const nickname=ref('')
const sender=computed(()=>cleanName(nickname.value)||card.value?.name)
const link=computed(()=>location.origin+import.meta.env.BASE_URL+(card.value?inviteHash(card.value.id,nickname.value):''))
function invite(){
  nickname.value||=cleanName(auth.user?.displayName??'')
  show('name')
}
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
const scene = (k: TravelCode) => {
  const i = interests.indexOf(k)
  return { backgroundPosition: (i % 2) * 100 + '% ' + Math.floor(i / 2) * 100 + '%' }
}
const photoUrl = (id: string) => '/travel-quiz/scenes/' + id + '.jpg'
const printFile=shallowRef<File>()
const printStatus=ref('')
const printRetry=ref(0)
const printFailed=ref(false)
const sharing=ref(false)
const portraitLayer=ref<HTMLElement>()
const enlarged=ref<number>()
const ticketCanvas=ref<HTMLCanvasElement>()
const downloadUrl=ref('')
watch([step,match,card,info,printRetry],async ([page,result,personal,analysis],_,cleanup)=>{
  enlarged.value=undefined
  printFile.value=undefined
  downloadUrl.value=''
  printStatus.value=''
  printFailed.value=false
  if(page!=='match' && page!=='pass')return
  let active=true
  let stop:(()=>void)|undefined
  let url=''
  cleanup(()=>{
    active=false
    stop?.()
    if(url)URL.revokeObjectURL(url)
  })
  try{
    const {printTicket}=await import('./printMatch')
    if(!active||!ticketCanvas.value||!primary.value)return
    const family=getComputedStyle(ticketCanvas.value).fontFamily
    const me=primary.value, other=friend.value
    const full=personal&&friendCard.value
    const ticket=page==='pass' && personal && analysis
      ? await printTicket({solo:{
          ...personal,
          rows:ranked.value.map(k=>({label:traits[k][0],count:analysis.counts[k],chosen:k===me})),
        }},family)
      : page==='match' && result && other
        ? await printTicket({result,people:[
            {label:'나',code:me,id:full?personal?.id:undefined,name:full?personal!.name:companionNames[me]},
            {label:friendName,code:other,id:full?friendCard.value?.id:undefined,name:full?friendCard.value!.name:companionNames[other]},
          ]},family)
        : undefined
    if(!active||!ticket||!ticketCanvas.value)return
    stop=ticket.reveal(ticketCanvas.value,portraitLayer.value)
    printFile.value=ticket.file
    url=URL.createObjectURL(ticket.file)
    downloadUrl.value=url
  }catch{
    if(active)printFailed.value=true
  }
},{flush:'post'})
function saveMatch(){
  const file=printFile.value
  if(!file)return
  const url=URL.createObjectURL(file)
  const a=document.createElement('a')
  a.href=url
  a.download=file.name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
async function shareMatch(){
  const file=printFile.value
  if(!file||sharing.value)return
  sharing.value=true
  printStatus.value=''
  try{
    if(navigator.share && navigator.canShare?.({files:[file]})){
      await navigator.share({files:[file],title:'우리의 여행 궁합'})
    }else if(navigator.clipboard?.write && typeof ClipboardItem!=='undefined'){
      await navigator.clipboard.write([new ClipboardItem({'image/png':file})])
      if(printFile.value===file)printStatus.value='이미지를 복사했어요. 친구와의 대화창에 붙여넣어 주세요.'
    }else{
      saveMatch()
      printStatus.value='이미지를 저장해 친구에게 보내 주세요.'
    }
  }catch(error){
    if(printFile.value===file && (error as Error).name!=='AbortError')
      printStatus.value='공유할 수 없어요. 카드를 저장해 친구에게 보내 주세요.'
  }finally{sharing.value=false}
}
async function show(next:Step){
  step.value=next
  message.value=''
  await nextTick()
  const el=dialog.value
  if(!el)return
  if(!el.open)el.showModal()
  el.scrollTop=0
  el.querySelector('h2')?.focus({preventScroll:true})
}
function open(){
  if(pending.value || failed.value){show('pass');return}
  current.value=mine.value
  friend.value=invited?.code
  show(current.value||code.value?'pass':'intro')
}
function compare(){
  current.value=mine.value
  show('match')
}
defineExpose({open})
onMounted(()=>{
  if(props.landing && owner.value)void refresh()
  if(invited)show('invite')
  if(friendCard.value)prepare()
})
watch(owner,()=>{dialog.value?.close();nickname.value='';current.value=undefined;answers.value=[];failed.value=false})
function start(){
  order=questions.map(q=>shuffle(q.options))
  extra=shuffle(tieBreaker.options)
  answers.value=[]
  index.value=0
  letters.value=''
  tie.value=undefined
  current.value=undefined
  failed.value=false
  show('question')
}
function answer(id:string){
  const previous=leaders.value.join()
  answers.value[index.value]=id
  if(previous!==leaders.value.join())tie.value=undefined
  if(index.value<questions.length-1){index.value++;show('question')}
  else show(leaders.value.length>1?'tie':'mbti')
}
function back(){
  if(step.value==='name')return show('pass')
  if(step.value==='axis'){
    if(letters.value)letters.value=letters.value.slice(0,-1)
    else return show('mbti')
    return show('axis')
  }
  if(step.value==='mbti'&&leaders.value.length>1)return show('tie')
  if(step.value==='question'&&index.value===0)return show('intro')
  if(step.value==='question')index.value--
  show('question')
}
async function persist(){
  const q=current.value
  if(!q||pending.value)return
  pending.value=true
  failed.value=false
  try {
    await save(q.primary,q)
    if(draft.value===q)discard()
  }catch{if(current.value===q)failed.value=true}
  finally{pending.value=false}
}
function discard(){
  draft.value=undefined
  try{sessionStorage.removeItem(guestKey)}catch{}
}
function finish(mbti:string){
  current.value={version,mbti,primary:analyze(answers.value,tie.value).primary,answers:[...answers.value]}
  show('pass')
  if(owner.value)void persist()
  else {
    draft.value=current.value
    try{sessionStorage.setItem(guestKey,JSON.stringify(current.value))}catch{}
  }
}
function axis(value:string){
  letters.value+=value
  if(letters.value.length===4)finish(letters.value)
  else show('axis')
}
async function share(native=false){
  try{
    if(native&&navigator.share)await navigator.share({title:'숨길 여행 궁합',text:sender.value+'의 궁합 초대장이 도착했어요. 같이 여행하면 우린 어떤 사이일까?',url:link.value})
    else {await navigator.clipboard.writeText(link.value);message.value='초대 링크를 복사했어요.'}
  }catch(e){if((e as Error).name!=='AbortError')message.value=link.value}
}
function dismiss(e:MouseEvent){
  const r=dialog.value!.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.value?.close()
}
</script>
<template>
  <section class="travel-test">
    <button v-if="compact" class="quiz-link" @click="open">여행 MBTI 검사하기 →</button>
    <button v-else-if="!landing" class="invite album-link" @click="open">
      <img :src="personalityFriends" alt="" loading="lazy">
      <span class="album-action">여행 MBTI <br>검사하기 <span aria-hidden="true">→</span></span>
    </button>
    <button v-if="owner && draft && !landing && !pending" class="quiz-link" @click="failed=false;current=draft;show('pass')">로그인 전 결과 확인하기 →</button>
    <dialog ref="dialog" class="quiz-v5" :class="{journey:['intro','question','tie','mbti','axis'].includes(step),invitation:step==='invite', pairing:step==='match', composing:step==='name', ticket:step==='pass' && card && info}" :data-type="primary" aria-labelledby="quiz-title" @click.self="dismiss" @keydown.stop @wheel.stop>
      <header class="top">
        <button class="close" aria-label="닫기" @click="dialog?.close()"><TicketIcon name="close"/></button>
      </header>
      <article :key="step+index+letters">
        <div v-if="(step==='pass' && card && info)||(step==='match' && match)" class="ticket-view" v-show="!printFailed">
          <canvas ref="ticketCanvas" aria-hidden="true" :class="{ready:printFile}"></canvas>
          <div v-if="step==='match'" v-show="printFile" ref="portraitLayer" class="portraits">
            <button v-for="(label,i) in ['내 캐릭터', '친구 캐릭터']" :key="label" type="button"
              :aria-label="label+' 확대'" :aria-pressed="enlarged===i"
              @click="enlarged=enlarged===i?undefined:i" @blur="enlarged=undefined"
              @pointerleave="$event.pointerType==='mouse' && enlarged===i && (enlarged=undefined)">
              <canvas aria-hidden="true"></canvas>
            </button>
          </div>
          <span v-if="!printFile" role="status">탑승권을 인화하고 있어요…</span>
        </div>
        <div v-if="step==='invite' || step==='name'" class="invite-art" :class="{letter:step==='name'}">
          <img v-if="invitationCard" class="print" :src="cardUrl(invitationCard.id)" :alt="invitationCard.name">
          <div v-else-if="invited" class="legacy" :style="scene(invited.code)"></div>
          <p v-if="step==='invite'" class="invite-from">{{friendName}}의 궁합 초대장</p>
          <p v-else class="invite-from">{{cleanName(nickname)||'나'}}의 궁합 초대장</p>
          <h2 id="quiz-title" tabindex="-1">{{invitationCard?.name??(invited?companionNames[invited.code]:'')}}</h2>
          <p v-if="invitationCard" class="invite-line">“{{invitationCard.line}}”</p>
          <p v-if="step==='invite' && invited" class="invite-story">{{sentences(invitationCard?.story??traits[invited.code][1])}}</p>

        </div>
        <template v-if="step==='invite' && invited">
          <section class="invite-copy">
            <div class="invite-next">
              <template v-if="mine">
                <p>내 여행 유형 · <strong>{{myCard?.name??companionNames[mine.primary]}}</strong></p>
                <button class="primary" @click="compare"><TicketIcon name="match"/>궁합 보기</button>
              </template>
              <template v-else>
                <button class="primary" @click="show('intro')">검사하고 궁합 보기 <span>12문항 · 약 2분</span></button>
              </template>
            </div>
          </section>
        </template>
        <template v-else-if="step==='intro'">
          <div class="journey-head cover">
            <img :src="personalityFriends" alt="">
            <small>여행 MBTI</small>
            <h2 id="quiz-title" tabindex="-1">나의 여행 친구 찾기</h2>
            <p>누군가와 떠난 1박 2일을 떠올려 주세요.<br>사진 속 상황이라면 어떻게 할 건가요?</p>
          </div>
          <button class="primary start" @click="start">검사 시작하기 <span>12문항 · 약 2분</span></button>
        </template>
        <template v-else-if="step==='question'||step==='tie'">
          <div class="journey-head">
            <div class="film-progress" role="progressbar" aria-label="검사 진행" :aria-valuenow="index+1" aria-valuemin="1" aria-valuemax="12">
              <span><strong class="current">{{String(index+1).padStart(2,'0')}}</strong> / 12</span>
              <span>{{step==='tie'?'추가 질문':'여행 MBTI'}}</span>
              <i :style="{'--progress':(index+1)/12,'--from':answers[index] ? (index+1)/12 : index/12}"></i>
            </div>
            <img v-if="step==='question'" class="photo-slot" :key="question.id" :src="photoUrl(question.id)" alt="">
            <img v-if="step==='question' && questions[index+1]" hidden :src="photoUrl(questions[index+1]!.id)" alt="">
            <p v-if="step==='tie'">{{tieBreaker.intro}}</p>
            <h2 id="quiz-title" tabindex="-1">{{step==='tie'?tieBreaker.question:question.question}}</h2>
          </div>
          <div v-if="step==='question'" class="options">
            <button v-for="(o,j) in order[index]" :key="o.id" :aria-pressed="answers[index]===o.id" @click="answer(o.id)"><span>{{'ABCD'[j]}}</span>{{o.label}}</button>
          </div>
          <div v-else class="options">
            <button v-for="o in extra.filter(o=>leaders.some(k=>k===o.code))" :key="o.code" :aria-pressed="tie===o.code" @click="tie=o.code as TravelCode;show('mbti')">{{o.label}}</button>
          </div>
        </template>
        <template v-else-if="step==='mbti'">
          <div class="journey-head">
            <h2 id="quiz-title" tabindex="-1">나의 MBTI는?</h2>
            <p>선택하면 여행 탑승권이 발급돼요.</p>
          </div>
          <div class="types"><button v-for="t in mbtis" :key="t" @click="finish(t)">{{t}}</button></div>
          <button class="quiz-link" @click="letters='';show('axis')">내 MBTI를 몰라요</button>
        </template>
        <template v-else-if="step==='axis'">
          <div class="journey-head">
            <small>MBTI 찾기 · {{letters.length+1}} / 4</small>
            <h2 id="quiz-title" tabindex="-1">평소 내 모습에 가까운 쪽은?</h2>
            <div class="letter-slots" aria-hidden="true"><span v-for="n in 4" :key="n">{{letters[n-1]||'·'}}</span></div>
          </div>
          <div class="options"><button v-for="o in axes[letters.length]" :key="o" @click="axis(o.charAt(0))">{{o}}</button></div>
        </template>
        <template v-else-if="step==='pass' && primary">
          <template v-if="card && info">
            <div class="ticket-text" :class="{'print-transcript':!printFailed}">
            <figure class="ticket-art">
              <div class="exposure"><img class="print" :src="cardUrl(card.id)" :alt="card.id+' '+card.line"></div>
              <figcaption aria-hidden="true">
                <small>{{card.id.replace('-',' · ')}}</small>
                <strong>{{card.name}}</strong>
                {{card.line}}
              </figcaption>
            </figure>
            <section class="ticket-copy">
              <h2 id="quiz-title" tabindex="-1"><span class="sr-only">{{card.name}}</span></h2>
              <p class="result-lead">{{sentences(card.story)}}</p>
              <ul class="frames" aria-label="성향별로 고른 장면 수">
                <li v-for="k in ranked" :key="k" :class="{chosen:k===primary}">
                  <span>{{traits[k][0]}}</span>
                  <i aria-hidden="true"><b v-for="n in 12" :key="n" :style="{'--frame':n}" :class="{on:n<=info.counts[k]}"></b></i>
                  <span>{{info.counts[k]}}장면</span>
                </li>
              </ul>
            </section>
            </div>
            <div v-if="owner && draft===current && !pending && !failed" class="notice">
              <p>로그인 전에 검사한 결과예요. 계정에 저장할까요?</p>
              <button class="save" @click="persist">저장하고 기존 결과 교체</button>
              <button @click="discard();dialog?.close()">이 결과 지우기</button>
            </div>
            <p v-if="pending" class="notice" role="status">계정에 저장 중…</p>
            <div v-if="failed" class="notice" role="alert"><p>결과를 저장하지 못했어요.</p><button class="save" @click="persist">다시 저장하기</button></div>
          </template>
          <template v-else>
            <h2 id="quiz-title" tabindex="-1">{{companionNames[primary]}}</h2>
            <div class="legacy" :style="scene(primary)"></div>
            <p>{{traits[primary][1]}}</p><p>다시 검사하면 나만의 MBTI 카드를 받을 수 있어요.</p>
          </template>
          <div v-if="!card" class="more">
            <button v-if="!landing" @click="dialog?.close();emit('search',traits[primary][2])">#{{traits[primary][2]}} 여행지 둘러보기</button>
            <RouterLink v-else-if="!owner" to="/login">로그인 후 저장</RouterLink>
            <button @click="show('intro')">다시 검사하고 카드 받기</button>
          </div>
          <div v-else-if="!invited || (landing && !owner)" class="ticket-context">
            <RouterLink v-if="landing && !owner" to="/login">로그인 후 저장</RouterLink>
            <button v-if="!invited" @click="sample">친구 없이 궁합 미리 보기</button>
          </div>
        </template>
        <form v-else-if="step==='name' && card" @submit.prevent="share(canShare)">
          <label class="name">닉네임
            <input :value="nickname" :maxlength="nameLimit" :placeholder="card.name" autocomplete="nickname" enterkeyhint="done" aria-describedby="name-help" @input="nickname=($event.target as HTMLInputElement).value">
          </label>
          <p id="name-help" class="help">최대 {{nameLimit}}자 · 비워 두면 캐릭터 이름을 써요.</p>
          <p class="help">친구에게 닉네임과 MBTI, 캐릭터가 공개돼요.</p>
          <p class="sent" role="status">{{message}}</p>
          <footer class="ticket-actions invite-actions">
            <button type="submit" class="accent"><TicketIcon :name="canShare?'share':'link'"/>{{canShare?'초대장 보내기':'초대 링크 복사'}}</button>
            <button v-if="canShare" type="button" @click="share()"><TicketIcon name="link"/>링크 복사</button>
            <button v-else type="button" @click="back"><TicketIcon name="result"/>내 결과</button>
          </footer>
        </form>
        <template v-else-if="step==='sample' && card">
          <h2 id="quiz-title" tabindex="-1">어떤 친구와 떠나 볼까요?</h2>
          <div class="samples" role="group" aria-label="친구의 여행 성향">
            <button v-for="c in interests" :key="c" :aria-pressed="sampleCode===c" @click="sampleCode=c"><span class="legacy" :style="scene(c)"></span>{{companionNames[c]}}</button>
          </div>
          <h3 class="ask">친구의 MBTI <small>모르면 고르지 않아도 돼요</small></h3>
          <div class="types" role="group" aria-label="친구의 MBTI">
            <button v-for="t in mbtis" :key="t" :aria-pressed="sampleMbti===t" @click="sampleMbti=sampleMbti===t?'':t">{{t}}</button>
          </div>
          <footer class="result-actions">
            <button class="primary" :disabled="!sampleCode" @click="preview">{{sampleCode?'궁합 보기':'동물을 골라 주세요'}}</button>
            <button class="secondary" @click="show('pass')">내 결과 보기</button>
          </footer>
        </template>
        <h2 v-else-if="step==='match' && !match" id="quiz-title" class="wait" tabindex="-1">궁합을 보고 있어요…</h2>
        <template v-else-if="step==='match' && match && primary && friend">
          <section class="pair-print" :class="{'print-transcript':!printFailed}">
            <div class="duo">
              <figure v-for="(id,j) in [card?.id,friendCard?.id]" :key="j">
                <img v-if="id && card && friendCard" :src="cardUrl(id)" alt="">
                <div v-else class="legacy" :style="scene(j?friend:primary)"></div>
                <figcaption>{{j?friendName:'나'}}<small>{{card&&friendCard?cards.get(id!)?.name:companionNames[j?friend:primary]}}</small></figcaption>
              </figure>
              <strong class="seal" :data-seal="match.seal" aria-hidden="true">{{match.seal}}</strong>
            </div>
            <div class="verdict">
              <h2 id="quiz-title" tabindex="-1"><span class="sr-only">{{match.seal}}, </span>{{match.title}}</h2>
              <p>{{match.line}}</p>
              <ul class="bars">
                <li v-for="(name,i) in barNames" :key="name">
                  <span>{{name}}</span>
                  <i aria-hidden="true"><b v-for="n in 5" :key="n" :style="{'--order':i*5+n}" :class="{on:n<=match.bars[i]!}"></b></i>
                  <span class="sr-only">5칸 중 {{match.bars[i]}}칸</span>
                </li>
              </ul>
            </div>
          </section>
          <div class="pair-copy">
            <section class="duo-details">
            <h3 class="sr-only">서로에게 어떤 여행 친구일까?</h3>
            <dl class="ties">
              <div><dt>{{named(friendName,'에게')}} 나는</dt><dd>{{match.toFriend}}</dd></div>
              <div><dt>나에게 {{named(friendName,'는')}}</dt><dd>{{match.toMe}}</dd></div>
            </dl>
            </section>
          </div>
          <div v-if="!invited" class="ticket-context">
            <button @click="sample">다른 친구 고르기</button>
          </div>
          <p v-if="printStatus" role="status" class="print-status">{{printStatus}}</p>
        </template>
        <nav v-if="(step==='pass' && card && primary) || (step==='match' && match)" class="ticket-actions" aria-label="결과 메뉴">
          <template v-if="step==='pass' && primary">
            <button v-if="invited" class="compare-action" aria-label="친구와 궁합 보기" @click="show('match')"><TicketIcon name="match"/>궁합 보기</button>
            <button v-else-if="!landing" :aria-label="'#'+traits[primary][2]+' 여행지 둘러보기'" @click="dialog?.close();emit('search',traits[primary][2])"><TicketIcon name="explore"/>여행지 탐색</button>
            <RouterLink v-else to="/search"><TicketIcon name="explore"/>여행지 탐색</RouterLink>
            <button class="travel-reset" :disabled="pending" @click="show('intro')"><TicketIcon name="reset"/>다시 검사</button>
            <button class="accent" aria-label="친구 초대하기" @click="invite"><TicketIcon name="invite"/>친구 초대</button>
          </template>
          <template v-else>
            <button aria-label="내 결과 보기" @click="show('pass')"><TicketIcon name="result"/>내 결과</button>
            <RouterLink to="/my-trips" aria-label="함께 여행 계획하기"><TicketIcon name="plan"/>여행 계획</RouterLink>
            <button class="accent" :disabled="!printFile||sharing" aria-label="궁합 공유하기" @click="shareMatch"><TicketIcon name="share"/>공유하기</button>
          </template>
          <button v-if="printFailed" @click="printRetry++"><TicketIcon name="reset"/>다시 만들기</button>
          <a v-else-if="step==='pass' && card" :href="downloadUrl||undefined" :aria-disabled="!printFile" :download="card.id+'.png'"><TicketIcon name="save"/>카드 저장</a>
          <button v-else :disabled="!printFile" @click="saveMatch"><TicketIcon name="save"/>카드 저장</button>
        </nav>
        <button v-if="['question','tie','mbti','axis'].includes(step)" class="back" @click="back">← 이전</button>
      </article>
    </dialog>
  </section>
</template>
<style scoped>
.quiz-link{display:block;margin:10px auto;color:#215680;font-size:14px;font-weight:700}
.quiz-v5{position:fixed;inset:0;margin:auto;width:min(94vw,560px);max-height:92dvh;overflow:auto;overscroll-behavior:contain;padding:0;border:0;border-radius:22px;background:#fff;color:#173450;text-align:center;word-break:keep-all;overflow-wrap:anywhere;line-height:1.55}
.quiz-v5{scrollbar-width:none}
.quiz-v5::-webkit-scrollbar{display:none}
.quiz-v5::backdrop{background:#142b4966;backdrop-filter:blur(6px)}
article{padding:0 clamp(16px,4vw,34px) 22px}
article:has(.result-actions){padding-bottom:0}
.top{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:10px;min-height:60px;padding:8px clamp(12px,3vw,20px);background:white}
.quiz-v5 :is(button,a){cursor:pointer;padding:10px;font-weight:650;font-size:15px;border-radius:12px}
.quiz-v5 :is(button,a):focus-visible{outline:3px solid #2972c2;outline-offset:2px}
.quiz-v5 h2{font-size:clamp(20px,4vw,25px);line-height:1.4;font-weight:750;letter-spacing:-.045em;margin:20px 0;outline:none;text-wrap:balance}
.quiz-v5 h2 small{display:block;margin-bottom:2px;font-size:13px;font-weight:600;letter-spacing:0;color:#566d82}
.quiz-v5 p,li{font-size:15px;margin:10px 0}
.quiz-v5 .close{display:grid;place-items:center;flex:none;margin-left:auto;width:44px;height:44px;font:22px/1 sans-serif;padding:0;background:#eef3f7;border-radius:50%}
.quiz-v5 .primary{display:block;width:100%;min-height:52px;background:var(--action-blue,#174f84);color:white;padding:14px;margin:18px auto 4px;border-radius:14px;font-size:16px;font-weight:700}
.journey article{--pad:clamp(14px,4vw,20px);padding:0 var(--pad) 8px}
.journey-head{padding:12px 0 18px;color:#172e40;text-wrap:balance}
.journey-head small{display:block;margin-top:16px;font-weight:700;color:#206252;font-size:14px}
.quiz-v5 .journey-head h2{font-size:clamp(20px,2.7dvh,24px);line-height:1.38;margin:16px auto 0;max-width:17em}
.quiz-v5 .journey-head p{margin:9px 0 0;color:#456075;font-size:15px;line-height:1.65}
.journey-head.cover{
  margin:0 calc(-1 * var(--pad));padding:14px 14px 24px;
  background:#fffaf3;border-bottom:2px dashed #d9d2c3;
}
.cover img,.photo-slot{display:block;width:100%;object-fit:cover;border-radius:10px}
.cover img{aspect-ratio:2.1;object-position:right center}
.quiz-v5 .cover h2{font-size:clamp(24px,3.4dvh,30px);margin-top:5px}
.quiz-v5 .start{margin:16px 0 8px;background:#173b57;display:flex;align-items:center;justify-content:space-between;padding-inline:18px}
.start span{font-size:13px;font-weight:500;color:#d1e3ef}
.film-progress{
  position:relative;display:flex;align-items:baseline;justify-content:space-between;
  font-size:13px;font-weight:600;color:#576c79;font-variant-numeric:tabular-nums;padding-bottom:9px;
}
.film-progress .current{color:#173b57;font-size:17px;font-weight:750}
.film-progress::after,.film-progress i{content:'';position:absolute;inset:auto 0 0;height:2px;background:#e6eaed}
.film-progress i{z-index:1;background:#206252;transform:scaleX(var(--progress));transform-origin:left}
.photo-slot{height:clamp(110px,26dvh,260px);margin-top:14px}
@media(prefers-reduced-motion:no-preference){
  .photo-slot,.cover img{animation:develop .38s ease-out}
  .film-progress i{animation:advance .35s ease-out}
}
@keyframes advance{from{transform:scaleX(var(--from))}}
@keyframes develop{from{opacity:.65;filter:sepia(.25)}}
.options,.types,.letter-slots{display:grid}
.types,.letter-slots{grid-template-columns:repeat(4,minmax(0,1fr))}
.letter-slots{max-width:164px;margin:14px auto 0;font:600 20px/36px monospace;color:#206252}
.types,.options{border-block:1px solid #e2e7e9}
.quiz-v5 :is(.options,.types) button{
  color:#20394c;min-height:52px;border:0;background:none;border-radius:0;
  font-size:15px;font-weight:550;transition:background-color .15s;
}
.quiz-v5 .types button{padding:12px 0;font-weight:650;letter-spacing:.035em}
.quiz-v5 .types button:not(:nth-child(4n)){border-right:1px solid #eaeef0}
.quiz-v5 .types button:nth-child(n+5),.quiz-v5 .options button+button{border-top:1px solid #eaeef0}
.quiz-v5 .options button{display:flex;align-items:center;gap:12px;text-align:left;padding:10px 8px;line-height:1.45}
.options span{flex:none;width:21px;text-align:center;color:#206252;font:italic 18px Georgia,serif}
.samples button[aria-pressed=true]{background:#edf5fc;border-color:#6a96c3}
.quiz-v5 .options button[aria-pressed=true]{background:#edf5f1;color:#155646;font-weight:700}
@media(hover:hover){
  .quiz-v5 :is(.options,.types) button:hover{background:#edf5f1;color:#155646}
  .quiz-v5 .start:hover{background:#20506e}
}
.quiz-v5 .journey-head+.types+.quiz-link{margin:12px auto 0;color:#206252}
.quiz-v5 .back{margin-top:4px;color:#486074;font-size:14px;min-height:44px}
@media(max-height:760px){
  .journey-head{padding-block:10px}
  .photo-slot{height:clamp(90px,22dvh,158px)}
  .quiz-v5 .journey-head h2{margin-top:10px}
  .quiz-v5 .options button{padding-block:7px;min-height:44px}
}
.print{display:block;width:min(100%,232px);margin:8px auto 18px;border-radius:16px;box-shadow:0 5px 24px #142b491c}
aside{background:#f2f6fa;text-align:left;padding:18px;border-radius:14px;margin:16px auto}
aside h3{font-size:17px;font-weight:800}
h2+.result-lead{margin-top:-8px}
.notice{margin:4px 0 18px;padding:12px 14px;border-radius:14px;background:#fff6e2;font-size:14px}
.quiz-v5 .notice p{margin:0;font-size:14px}
.quiz-v5 .notice button{margin-top:8px;padding:10px 12px;font-size:14px}
.quiz-v5 .notice .save{background:white;border:1px solid #d9c391}
.more{margin-top:22px;border-top:1px solid #e7edf3}
.more>*{border-bottom:1px solid #e7edf3}
.quiz-v5 .more>:is(button,a){display:flex;align-items:center;gap:10px;width:100%;min-height:50px;padding:12px 4px;border-radius:0;text-align:left;font-size:15px;font-weight:600;color:#2b4a66}
.more>:is(button,a):hover{background:#f5f9fc}
.more>:is(button,a)::after{content:'›';margin-left:auto;font-size:20px;line-height:1;color:#7890a5}
.more .material-symbols-rounded{font-size:20px;color:#56789a}
.samples{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.quiz-v5 .samples button{padding:6px 6px 9px;border:1px solid #d7e1eb;font-size:14px}
.samples .legacy{display:block;aspect-ratio:2;margin-bottom:6px;border-radius:8px}
.quiz-v5 :is(.types,.samples) button[aria-pressed=true]{box-shadow:0 0 0 2px #2972c2}
.ask{margin:20px 0 10px;text-align:left;font-size:15px;font-weight:750}
.ask small{margin-left:6px;font-size:13px;font-weight:500;color:#566d82}
.ask+.types{margin-bottom:20px}
.quiz-v5 .primary:disabled{background:#dfe7ee;color:#5a7085;cursor:default}
.samples button:hover{background:#edf5fc;border-color:#6a96c3}
.result-actions{position:sticky;bottom:0;z-index:2;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;margin:0 calc(-1 * clamp(16px,4vw,34px));padding:12px clamp(16px,4vw,34px) 16px;background:white;border-top:1px solid #e7edf3}
.quiz-v5 .result-actions>:is(button,a){display:flex;align-items:center;justify-content:center;gap:6px;width:auto;min-height:52px;margin:0;padding:8px 4px;white-space:nowrap}
.result-actions .primary:has(~.secondary){grid-column:span 3}
.result-actions .secondary{grid-column:span 2}
/* 보조 버튼이 둘이면 주 버튼 아래에 나란히 둔다. */
.quiz-v5:not(.pairing) .result-actions:has(.secondary~.secondary){grid-auto-flow:row;grid-template-columns:1fr 1fr}
.quiz-v5:not(.pairing) .result-actions:has(.secondary~.secondary) .primary{grid-column:1/-1}
.quiz-v5:not(.pairing) .result-actions:has(.secondary~.secondary) .secondary{grid-column:auto;min-height:46px}
.quiz-v5 .result-actions .secondary{background:#edf2f7;color:#214e78;font-size:14px}
.quiz-v5 .result-actions .secondary:hover{background:#dfe9f2}
.quiz-v5 .result-actions .primary:not(:disabled):hover{filter:brightness(1.12)}
.result-actions .material-symbols-rounded{font-size:20px}
.frames{list-style:none;margin:16px 0 18px;padding:14px 16px;border-radius:14px;background:#243344;color:#e8eef4}
.frames li{display:flex;align-items:center;gap:10px;margin:5px 0;font-size:13px}
.frames li>span{flex:none;width:2.2em}
.frames li>span:last-child{width:3.6em;text-align:right}
.frames i{flex:1;display:grid;grid-template-columns:repeat(12,1fr);gap:3px}
.frames b{height:16px;border-radius:3px;background:#425267}
.frames b.on{background:#9fb4c8}
.frames .chosen{font-weight:750;color:#ffe1aa}
.frames .chosen b.on{background:#ffe1aa}
.name{display:block;margin-top:20px;text-align:left;font-size:14px;font-weight:650}
.name input{display:block;width:100%;min-height:50px;margin-top:6px;padding:10px 14px;border:1px solid #b9c8d6;border-radius:12px;background:white;font-size:16px;font-weight:500}
.name input::placeholder{color:#6b7f92}
.name input:focus{outline:3px solid #2972c2;outline-offset:1px}
.quiz-v5 .help{margin:6px 0 0;text-align:left;font-size:13px;color:#566d82}
.quiz-v5 .sent{min-height:1.55em;margin:12px 0;font-size:14px;font-weight:650;color:#215680}
.legacy{aspect-ratio:1.5;background:url('@/assets/backgrounds/pass-scenes.jpg') 0 0/200% 200%;border-radius:14px}

/* The upper 68% of every v5 print is the photograph. */
.ticket{--ink:#24577e;--gutter:20px;scroll-padding-block:52px 126px}
.ticket[data-type="BITE"]{--ink:#9b4560}
.ticket[data-type="TREK"]{--ink:#206252}
.ticket[data-type="SNAP"]{--ink:#994f29}


.ticket article{padding:0 var(--gutter)}
.ticket-art{overflow:hidden;margin:0 calc(-1 * var(--gutter));background:#fffaf3;color:var(--ink)}
.ticket .print{width:100%;margin:0;border-radius:0;box-shadow:none}
.exposure{overflow:hidden;aspect-ratio:559/686}
.ticket-art figcaption{position:relative;padding:18px 18px 20px;border-top:2px dashed #d6cfc3;font-size:15px;font-weight:600;text-wrap:balance}
.ticket-art figcaption::before,.ticket-art figcaption::after{content:'';position:absolute;top:-11px;width:20px;height:20px;border-radius:50%;background:white;box-shadow:inset 0 1px 4px #142b4920}
.ticket-art figcaption::before{left:-10px}
.ticket-art figcaption::after{right:-10px}
.ticket-art small{font:700 14px Georgia,serif;letter-spacing:.14em}
.ticket-art strong{display:block;margin:4px 0;font-size:25px;letter-spacing:-.045em}
.ticket .notice{margin-top:16px}

.ticket .result-lead{color:#4a6174;text-wrap:pretty}
.ticket .frames{margin-bottom:0}

@media(prefers-reduced-motion:no-preference){
  .ticket-view .ready{animation:film-print .85s ease-out}
  .frames b.on{animation:light-frame .27s ease-out backwards;animation-delay:calc(.28s + var(--frame) * 45ms)}
}
@keyframes film-print{
  from{opacity:.32;filter:brightness(1.45) saturate(.15) contrast(.68)}
  to{opacity:1;filter:brightness(1) saturate(1) contrast(1)}
}
@keyframes light-frame{from{background:#425267;transform:scale(.88)}}



.invitation article,.pairing article{padding:0}
.pair-print{background:#fffaf3;border-bottom:2px dashed #d9d2c3}
.invite-copy{padding:20px 24px 24px}
.invitation h2,.pairing h2{margin:10px 0;text-wrap:balance}
.quiz-v5 :is(.invite-story,.result-lead,.verdict p,.verdict h2){
  white-space:pre-line;word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance
}
.invite-next strong{color:#185b79;font-weight:750}
.quiz-v5 .wait{padding:72px 24px}
.duo{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;overflow:hidden}
.duo figure{min-width:0;margin:0;overflow:hidden}
/* 카드 아래쪽에 박힌 이름이 보이지 않게 그림만 남긴다. */
.duo img{display:block;width:100%;aspect-ratio:559/640;object-fit:cover;object-position:top}
.duo .legacy{width:172%;margin-left:-36%;border-radius:0}
.duo figcaption{padding:7px 6px 0;color:#15293a;font-size:14px;font-weight:750;line-height:1.35}
.duo small{display:block;font-size:12px;font-weight:500;color:#4b6070}
.seal{
  --size:78.2px;
  position:absolute;top:40%;left:50%;display:grid;place-items:center;
  box-sizing:border-box;width:var(--size);height:var(--size);margin:calc(var(--size) / -2);padding-bottom:calc(var(--size) * .15);
  border-radius:50%;background:#fff5df url('/travel-quiz/passport-seals.jpg') 0 0 / 400% 200% no-repeat;
  box-shadow:0 0 0 2px #fffaf3,0 3px 7px #321e1326;
  color:#b22416;font-size:calc(var(--size) * .32);font-weight:900;
  letter-spacing:-.055em;line-height:1;white-space:nowrap;transform:rotate(-8deg)
}
.seal[data-seal="찰떡궁합"]{background-position:0 0;font-size:calc(var(--size) * .195)}
.seal[data-seal="꿀조합"]{background-position:33.3333% 0;font-size:calc(var(--size) * .25)}
.seal[data-seal="단짝"]{background-position:66.6667% 0}
.seal[data-seal="콤비"]{background-position:100% 0}
.seal[data-seal="케미"]{background-position:0 100%}
.seal[data-seal="흥부자"]{background-position:33.3333% 100%;font-size:calc(var(--size) * .25)}
.seal[data-seal="밀당"]{background-position:66.6667% 100%}
.seal[data-seal="맞수"]{background-position:100% 100%}
.verdict{padding:18px 20px 20px}
.quiz-v5 .verdict h2{margin:0;font-size:clamp(25px,7.4vw,29px);font-weight:850;line-height:1.28;color:#15293a}
.quiz-v5 .verdict p{margin:8px 0 0;color:#3a5061}
.bars{display:grid;grid-template-columns:1fr 1fr;gap:10px 20px;margin:16px 0 0;padding:0;list-style:none;text-align:left}
.bars li{display:grid;grid-template-columns:46px 1fr;align-items:center;margin:0;font-size:14px;font-weight:700}
.bars i{display:grid;grid-template-columns:repeat(5,1fr);gap:3px}
.bars b{height:12px;border-radius:4px;background:#e6dfd2}
.bars b.on{background:#1f6f5c}
.bars li:nth-child(even){grid-template-columns:60px 1fr}
.bars li:last-child b.on{background:#d9822b}
.pair-copy{padding:18px 20px;text-align:left}
.ties{display:grid;gap:12px;margin:0}
.ties dt{font-size:14px;color:#566d82}
.ties dd{margin:0;font-size:17px;font-weight:750;line-height:1.45;text-wrap:balance}
@media(prefers-reduced-motion:no-preference){
  .invite-art .print{animation:film-print .8s ease-out}
  .duo figure:first-child{animation:meet-left .45s ease-in}
  .duo figure:nth-child(2){animation:meet-right .45s ease-in}
  .seal{animation:stamp .4s .45s ease-in both}
  .verdict>*{animation:rise .4s .8s ease-out both}
  .bars b{transform-origin:left;animation:fill .2s calc(1.05s + var(--order) * 50ms) ease-out both}
}
@keyframes meet-left{from{transform:translateX(-100%)}70%{transform:translateX(3%)}}
@keyframes meet-right{from{transform:translateX(100%)}70%{transform:translateX(-3%)}}
@keyframes stamp{from{opacity:0;transform:rotate(-8deg) scale(2.6)}60%{opacity:1;transform:rotate(-8deg) scale(.92)}}
@keyframes rise{from{opacity:0;transform:translateY(12px)}}
@keyframes fill{from{transform:scaleX(0)}}

.quiz-v5 .print-status{font-size:13px;color:#31546a;text-align:center}

.quiz-v5:is(.ticket,.pairing){width:min(94vw,clamp(360px,60dvh - 90px,470px));background:white;overflow-anchor:none}
.ticket article,.pairing article{padding:0}
.ticket-view{position:relative;background:#fffaf3;aspect-ratio:1080/1350}
.ticket .ticket-view{aspect-ratio:1080/1645}
.ticket-view canvas{display:block;width:100%;height:100%;opacity:0}
.ticket-view .ready{opacity:1}
.ticket-view span{position:absolute;inset:0;display:grid;place-items:center;font-size:14px;color:#456257}
.ticket .notice{margin:0 18px}
.pairing .pair-copy{padding:16px 18px;text-align:left}
.pairing .ties{gap:10px}
.pairing .ties div{display:grid;grid-template-columns:31% 1fr;gap:10px;align-items:baseline}
.pairing .ties dt{font-size:13px;color:#52697b}
.pairing .ties dd{font-size:14px;font-weight:600;line-height:1.5;text-wrap:pretty}
@media(max-width:360px){
  .pairing .ties div{grid-template-columns:1fr;gap:2px}
}
.print-transcript{position:absolute;inset:0 0 auto;clip-path:inset(50%);pointer-events:none;height:1px;overflow:hidden;white-space:normal}
.ticket-text:not(.print-transcript){padding:0 20px}

.ticket-context{display:flex;justify-content:center;align-items:center;flex-wrap:wrap}
.quiz-v5 .ticket-context :is(a,button){font-size:13px;font-weight:600;color:#45627d;min-height:42px;display:grid;place-items:center}
.ticket-actions{
  position:sticky;bottom:0;z-index:2;background:white;border-top:1px solid #e3e9ed;
  display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:6px 5px 8px;
}
.quiz-v5 .ticket-actions :is(a,button){
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:5px;min-height:58px;padding:5px 0;margin:0;border:0;background:transparent;
  font-size:clamp(12px,3.35vw,13px);line-height:1.3;font-weight:650;color:#344f66;
  text-decoration:none;transition:background-color .16s;
}
.quiz-v5 .ticket-actions .accent{color:#206252;font-weight:700}
.quiz-v5 .ticket-actions :is(:disabled,[aria-disabled=true]){opacity:.5;pointer-events:none}
.quiz-v5 .ticket-actions :is(a,button):is(:hover,:focus-visible),
.quiz-v5 .ticket-context :is(a,button):hover{background:#edf5f1}

.quiz-v5:is(.ticket,.pairing,.invitation,.composing,.journey){
  overflow:visible;max-height:calc(100dvh - 80px);inset:52px 0 0;
}
.quiz-v5:is(.ticket,.pairing,.invitation,.composing,.journey) article{
  max-height:inherit;overflow:auto;overscroll-behavior:contain;
  border-radius:inherit;scrollbar-width:none;scroll-padding-bottom:80px;
}
.quiz-v5:is(.ticket,.pairing,.invitation,.composing,.journey) .top{
  position:absolute;top:-52px;right:0;min-height:0;padding:0;background:none;
}
.quiz-v5:is(.ticket,.pairing,.invitation,.composing,.journey) .close{
  background:white;color:#243948;box-shadow:0 3px 14px #15263b21;font-size:26px;
}


.quiz-v5:is(.invitation,.composing,.journey){width:min(94vw,clamp(360px,60dvh - 90px,470px))}
.quiz-v5.composing article{padding:0}
.invite-art{
  padding:14px 18px 18px;background:#fffaf3;border-bottom:2px dashed #d9d2c3;
  text-wrap:balance;color:#172e40;
}
.invite-art .print{
  width:min(86%,39dvh);aspect-ratio:732/786;object-fit:cover;object-position:center 5%;
  margin:0 auto;border-radius:14px;box-shadow:none;
}
.quiz-v5 .invite-from{margin:14px 0 4px;color:#206252;font-size:14px;font-weight:700}
.quiz-v5 .invite-art h2{margin:0;font-size:clamp(22px,3dvh,28px);line-height:1.3}
.quiz-v5 .invite-line{margin:7px 0 0;font-weight:650}
.quiz-v5 .invite-story{margin:12px 0 0;color:#41576a}
.invite-copy,.composing form{padding:0 20px 16px}
.invite-next{padding-top:16px}
.quiz-v5 .invite-next p{margin:0 0 12px;color:#41576a;font-size:14px}
.invite-next strong{color:#206252}
.quiz-v5 .invite-next .primary{display:flex;align-items:center;justify-content:center;gap:8px;margin:0;background:#173b57;padding-inline:18px}
.invite-next .primary span{margin-left:auto;font-size:13px;font-weight:500;color:#d1e3ef}
.composing .name{margin-top:16px}
.composing .sent:empty{display:none}
.composing form{padding-bottom:0}
.composing .invite-actions{margin:16px -20px 0;grid-template-columns:repeat(2,minmax(0,1fr))}
.quiz-v5 .invite-actions button{flex-direction:row;gap:8px;min-height:48px;font-size:14px}
.portraits{
  position:absolute;inset:2.6667% 3.3333% auto;height:42.5926%;
  display:grid;grid-template-columns:1fr 1fr;gap:.79365%;
}
.quiz-v5 .portraits button{
  position:relative;padding:0;border:0;background:transparent;cursor:zoom-in;
  border-radius:7% / 6%;touch-action:manipulation;
}
.portraits button canvas{
  position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  transform-origin:32% 24%;transition:opacity .18s,transform .3s ease,box-shadow .3s;
}
.portraits button:last-child canvas{transform-origin:68% 24%}
.portraits button[aria-pressed=true]{cursor:zoom-out}
.portraits button[aria-pressed=true]{z-index:1}
.portraits button[aria-pressed=true] canvas{
  opacity:1;transform:scale(1.12);box-shadow:0 8px 20px #15263b33;
}
@media(hover:hover) and (pointer:fine){
  .portraits button:hover{z-index:2}
  .portraits button:hover canvas{opacity:1;transform:scale(1.12);box-shadow:0 8px 20px #15263b33}
}
@media(prefers-reduced-motion:reduce){.portraits button canvas{transition:none}}
</style>
