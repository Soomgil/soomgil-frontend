<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from 'vue'
import { companionNames, useTravelType, type TravelCode } from '@/composables/useTravelType'
import { analyze, cards, cardUrl, cleanName, compatibility, interests, inviteHash, mbtis, nameLimit, questions, readFriend, score, shuffle,
  tieBreaker, validQuiz, version, why, type Quiz } from './travelQuiz'
import { useAuthStore } from '@/stores/auth.store'
import { loadMatchups, matchup, type Matchups } from './matchup'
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
const summary=computed(()=>{
  const r=info.value
  if(!r)return ''
  const second=traits[r.secondary[0]!][0]
  switch(r.mode){
    case 'solo':return ''
    case 'mixed':return '다른 취향도 골고루 섞여 있어요'
    case 'both':return second+' 취향도 거의 반반이에요'
    case 'also':return second+' 기질도 있어요'
    case 'strong':return '그다음은 '+second+' 쪽이에요'
  }
})
const ranked=computed(()=>{
  const counts=info.value?.counts
  if(!counts)return []
  return interests.filter(k=>counts[k]).sort((a,b)=>counts[b]-counts[a]||Number(b===primary.value)-Number(a===primary.value))
})
const reason=computed(()=>{
  const r=info.value
  if(!r)return ''
  const first=traits[r.primary][0], names=(list:TravelCode[])=>list.map(k=>traits[k][0]).join('·')
  if(r.leaders.length>1)return names(r.leaders)+' 성향이 똑같이 나왔어요. 마지막 한 장에서 고른 '+first+' 쪽으로 정했어요.'
  const even=interests.filter(k=>r.counts[k]===r.counts[r.primary])
  if(even.length>1)return names(even)+' 쪽 답을 똑같이 골랐어요. 답에 함께 담긴 다른 취향까지 더하니 '+first+' 성향이 조금 앞섰어요.'
  return '열두 장면 중 '+r.counts[r.primary]+'장면에서 '+first+' 성향에 가까운 답을 골랐어요.'+(['solo','strong'].includes(r.mode)?' '+first+' 성향이 뚜렷한 편이에요.':'')
})
const matchups=shallowRef<Matchups>()
const pair=computed(()=>{
  if(matchups.value&&card.value&&friendCard.value)return matchup(matchups.value,card.value.id,friendCard.value.id)
})
// MBTI를 모르는 초대나 미리 보기, 문구를 내려받지 못했을 때는 여행 성향만으로 설명한다.
const basic=computed(()=>{
  if(friend.value&&primary.value)return compatibility(primary.value,friend.value)
})
const match=computed(()=>pair.value??basic.value)
function prepare(){
  if(!matchups.value)loadMatchups().then(data=>{matchups.value=data}).catch(()=>{})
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
const interpretation = ref(false)
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
const scene = (k: TravelCode) => {
  const i = interests.indexOf(k)
  return { backgroundPosition: (i % 2) * 100 + '% ' + Math.floor(i / 2) * 100 + '%' }
}
const photoUrl = (id: string) => '/travel-quiz/scenes/' + id + '.jpg'
async function show(next:Step){
  interpretation.value = false
  step.value=next
  message.value=''
  await nextTick()
  const el=dialog.value
  if(!el)return
  if(!el.open)el.showModal()
  el.scrollTop=0
  el.querySelector('h2')?.focus({preventScroll:true})
}
function tab(value:boolean){
  interpretation.value=value
  if(dialog.value)dialog.value.scrollTop=0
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
    if(native&&navigator.share)await navigator.share({title:'숨길 여행 궁합',text:sender.value+'의 궁합 초대장이 도착했어요. 우리 둘이 여행을 가면 어떨까요?',url:link.value})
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
    <dialog ref="dialog" class="quiz-v5" aria-labelledby="quiz-title" @click.self="dismiss" @keydown.stop @wheel.stop>
      <header class="top">
        <div v-if="step==='pass' && card && info" class="pass-tabs" role="group" aria-label="결과 보기">
          <button :aria-pressed="!interpretation" @click="tab(false)">결과 카드</button>
          <button :aria-pressed="interpretation" @click="tab(true)">성향 해석</button>
        </div>
        <button class="close" aria-label="닫기" @click="dialog?.close()">×</button>
      </header>
      <article :key="step+index+letters">
        <template v-if="step==='invite' && invited">
          <h2 id="quiz-title" tabindex="-1">{{invited.name??friendCard?.name??companionNames[invited.code]}}의 궁합 초대장</h2>
          <img v-if="friendCard" class="print" :src="cardUrl(friendCard.id)" :alt="friendCard.line">
          <p>우리 둘이 여행을 가면 어떨까요?</p>
          <template v-if="mine">
            <button class="primary" @click="compare">내 결과로 궁합 보기 →</button>
            <button class="quiz-link" @click="show('intro')">다시 검사하고 보기</button>
          </template>
          <button v-else class="primary" @click="show('intro')">나도 검사하고 궁합 보기 →</button>
        </template>
        <template v-else-if="step==='intro'">
          <h2 id="quiz-title" tabindex="-1">나의 여행 친구 찾기</h2>
          <p>누군가와 떠난 1박 2일을 떠올려 주세요</p>
          <p>열두 장면에서 내 모습에 가까운 답을 골라 보세요.</p>
          <button class="primary start" @click="start">검사 시작하기 →</button>
        </template>
        <template v-else-if="step==='question'||step==='tie'">
          <div class="film-progress" role="progressbar" aria-label="검사 진행" :aria-valuenow="index+1" aria-valuemin="1" aria-valuemax="12">
            <span v-for="n in 12" :key="n" :class="{active:n<=index+1}">{{String(n).padStart(2,'0')}}</span>
          </div>
          <img v-if="step==='question'" class="photo-slot" :key="question.id" :src="photoUrl(question.id)" alt="">
          <img v-if="step==='question' && questions[index+1]" hidden :src="photoUrl(questions[index+1]!.id)" alt="">
          <p v-if="step==='tie'">{{tieBreaker.intro}}</p>
          <h2 id="quiz-title" tabindex="-1">{{step==='tie'?tieBreaker.question:question.question}}</h2>
          <div v-if="step==='question'" class="options">
            <button v-for="(o,j) in order[index]" :key="o.id" :aria-pressed="answers[index]===o.id" @click="answer(o.id)"><span>{{'ABCD'[j]}}</span>{{o.label}}</button>
          </div>
          <div v-else class="options">
            <button v-for="o in extra.filter(o=>leaders.some(k=>k===o.code))" :key="o.code" :aria-pressed="tie===o.code" @click="tie=o.code as TravelCode;show('mbti')">{{o.label}}</button>
          </div>
        </template>
        <template v-else-if="step==='mbti'">
          <h2 id="quiz-title" tabindex="-1">나의 MBTI는?</h2>
          <div class="types"><button v-for="t in mbtis" :key="t" @click="finish(t)">{{t}}</button></div>
          <button class="quiz-link" @click="letters='';show('axis')">내 MBTI를 몰라요</button>
        </template>
        <template v-else-if="step==='axis'">
          <h2 id="quiz-title" tabindex="-1">평소 내 모습에 가까운 쪽은?</h2>
          <p>{{letters.padEnd(4,'·')}}</p>
          <div class="options"><button v-for="o in axes[letters.length]" :key="o" @click="axis(o.charAt(0))">{{o}}</button></div>
        </template>
        <template v-else-if="step==='pass' && primary">
          <template v-if="card && info">
            <div v-if="owner && draft===current && !pending && !failed" class="notice">
              <p>로그인 전에 검사한 결과예요. 계정에 저장할까요?</p>
              <button class="save" @click="persist">저장하고 기존 결과 교체</button>
              <button @click="discard();dialog?.close()">이 결과 지우기</button>
            </div>
            <p v-if="pending" class="notice" role="status">계정에 저장 중…</p>
            <div v-if="failed" class="notice" role="alert"><p>결과를 저장하지 못했어요.</p><button class="save" @click="persist">다시 저장하기</button></div>
            <section v-if="!interpretation">
              <img class="print" :src="cardUrl(card.id)" :alt="card.id+' '+card.line">
              <h2 id="quiz-title" tabindex="-1"><span class="sr-only">{{card.name}}, </span><small>친구가 본 나</small>{{card.meme}}</h2>
              <p class="result-lead">{{card.story}}</p>
              <dl class="facts">
                <div><dt>동행 팁</dt><dd>{{card.tip}}</dd></div>
              </dl>
            </section>
            <section v-else class="reading">
              <h2 id="quiz-title" tabindex="-1">왜 {{companionNames[primary]}}일까요?</h2>
              <p class="result-lead">{{reason}}</p>
              <ul class="frames" aria-label="성향별로 고른 장면 수">
                <li v-for="k in ranked" :key="k" :class="{chosen:k===primary}">
                  <span>{{traits[k][0]}}</span>
                  <i aria-hidden="true"><b v-for="n in 12" :key="n" :class="{on:n<=info.counts[k]}"></b></i>
                  <span>{{info.counts[k]}}장면</span>
                </li>
              </ul>
              <h3>이 답들이 결과를 정했어요</h3>
              <ol class="evidence">
                <li v-for="p in info.evidence" :key="p.question.id">
                  <small>{{p.question.question}}</small>
                  <strong>{{p.option.label}}</strong>
                  <span>{{why(p.question.id,primary)}}</span>
                </li>
              </ol>
              <template v-if="summary">
                <h3>{{summary}}</h3>
                <p v-if="info.mode==='mixed'">{{info.secondary.map(k=>traits[k][0]).join(', ')}} 취향이 비슷하게 나왔어요.</p>
                <p v-else>{{traits[info.secondary[0]!][1]}}</p>
              </template>
              <h3>{{card.name}}인 이유</h3>
              <p>“{{traits[primary][3]}}”인 {{companionNames[primary]}}에 직접 고른 {{current?.mbti}}의 성격을 더한 캐릭터예요. MBTI는 여행 성향을 정하는 데 쓰지 않았어요.</p>
            </section>
          </template>
          <template v-else>
            <h2 id="quiz-title" tabindex="-1">{{companionNames[primary]}}</h2>
            <div class="legacy" :style="scene(primary)"></div>
            <p>{{traits[primary][1]}}</p><p>다시 검사하면 나만의 MBTI 카드를 받을 수 있어요.</p>
          </template>
          <div class="more">
            <button v-if="!landing" @click="dialog?.close();emit('search',traits[primary][2])"><span class="material-symbols-rounded" aria-hidden="true">travel_explore</span>#{{traits[primary][2]}} 여행지 둘러보기</button>
            <RouterLink v-else-if="!owner" to="/login"><span class="material-symbols-rounded" aria-hidden="true">login</span>로그인하고 홈에서 결과 저장하기</RouterLink>
            <button v-if="card && !invited" @click="sample"><span class="material-symbols-rounded" aria-hidden="true">group</span>친구 없이 궁합 미리 보기</button>
            <button v-if="card" class="travel-reset" :disabled="pending" @click="show('intro')"><span class="material-symbols-rounded" aria-hidden="true">refresh</span>다시 검사하기</button>
          </div>
          <footer class="result-actions">
            <template v-if="card">
              <button v-if="invited" class="primary" @click="show('match')">친구와 궁합 보기</button>
              <button v-else class="primary" @click="invite"><span class="material-symbols-rounded" aria-hidden="true">mail</span>친구 초대하기</button>
              <button v-if="invited" class="secondary" @click="invite">친구 초대</button>
              <a class="secondary" :href="cardUrl(card.id,'png')" :download="card.id+'.png'"><span class="material-symbols-rounded" aria-hidden="true">download</span>카드 저장</a>
            </template>
            <button v-else class="primary" @click="show('intro')">다시 검사하고 카드 받기</button>
          </footer>
        </template>
        <form v-else-if="step==='name' && card" @submit.prevent="share(canShare)">
          <h2 id="quiz-title" tabindex="-1">누구의 초대장인가요?</h2>
          <div class="letter">
            <img :src="cardUrl(card.id)" alt="">
            <p><strong>{{sender}}의<br>궁합 초대장</strong><span>우리 둘이 여행을 가면 어떨까요?</span></p>
          </div>
          <label class="name">닉네임
            <input :value="nickname" :maxlength="nameLimit" :placeholder="card.name" autocomplete="nickname" enterkeyhint="done" aria-describedby="name-help" @input="nickname=($event.target as HTMLInputElement).value">
          </label>
          <p id="name-help" class="help">최대 {{nameLimit}}자예요. 비워 두면 캐릭터 이름으로 보내요.</p>
          <p class="help">링크를 받은 사람은 닉네임, MBTI, 캐릭터를 볼 수 있어요.</p>
          <p class="sent" role="status">{{message}}</p>
          <footer class="result-actions">
            <button class="primary"><span class="material-symbols-rounded" aria-hidden="true">{{canShare?'ios_share':'link'}}</span>{{canShare?'초대장 보내기':'초대 링크 복사'}}</button>
            <button v-if="canShare" type="button" class="secondary" @click="share()"><span class="material-symbols-rounded" aria-hidden="true">link</span>링크 복사</button>
            <button v-else type="button" class="secondary" @click="back">내 결과 보기</button>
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
        <template v-else-if="step==='match' && match && primary && friend">
          <h2 id="quiz-title" tabindex="-1">{{match.title}}</h2>
          <div class="duo">
            <div v-for="(id,j) in [card?.id,friendCard?.id]" :key="j">
              <img v-if="id && card && friendCard" :src="cardUrl(id)" :alt="cards.get(id)?.name">
              <div v-else class="legacy" :style="scene(j?friend:primary)"></div>
              {{j?friendName:'나'}}<template v-if="!card||!friendCard"> · {{companionNames[j?friend:primary]}}</template>
            </div>
          </div>
          <p>{{match.line}}</p>
          <template v-if="pair">
            <p class="tags"><span v-for="t in pair.tags" :key="t">{{t}}</span></p>
            <ul class="chat" aria-label="서로에게 하는 말">
              <li v-for="s in pair.says" :key="s.line" :class="{mine:s.mine}">
                <small>{{s.mine?'나':friendName}} · {{cards.get(s.id)?.name}}</small>
                <span>{{s.line}}</span>
              </li>
            </ul>
          </template>
          <section class="reading">
            <h3>잘 맞는 순간</h3><p>{{match.good}}</p>
            <h3>{{pair?'속도가 달라질 때':'부딪히는 순간'}}</h3><p>{{match.clash}}</p>
            <aside><h3>둘만의 여행 약속</h3><p>{{match.rule}}</p></aside>
            <template v-if="pair"><h3>추천 여행 방식</h3><p>{{pair.plan}}</p></template>
            <template v-else-if="basic"><h3>추천 코스</h3><p>{{basic.course}}</p></template>
          </section>
          <footer class="result-actions">
            <RouterLink class="primary" to="/my-trips">함께 여행 계획하기</RouterLink>
            <button v-if="!invited" class="secondary" @click="sample">다른 친구 고르기</button>
            <button class="secondary" @click="show('pass')">내 결과 보기</button>
          </footer>
        </template>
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
.quiz-v5 .close{flex:none;margin-left:auto;width:44px;height:44px;font:22px/1 sans-serif;padding:0;background:#eef3f7;border-radius:50%}
.quiz-v5 .primary{display:block;width:100%;background:var(--action-blue,#174f84);color:white;padding:14px;margin:18px auto 4px}
.film-progress{display:grid;grid-template-columns:repeat(12,1fr);gap:3px;background:#243344;border-block:4px dashed white;padding:5px;margin-top:4px}
.film-progress span{font:12px/2 monospace;background:#425267;color:#e8eef4}
.film-progress .active{background:#ffe1aa;color:#283348}
.photo-slot{display:block;width:100%;height:clamp(94px,20dvh,164px);object-fit:cover;margin-top:16px;border-radius:12px}
@media(prefers-reduced-motion:no-preference){.photo-slot{animation:develop .22s ease-out}}
@keyframes develop{from{opacity:.6}}
.options,.types,.duo{display:grid;gap:9px}
.types{grid-template-columns:repeat(4,1fr);gap:6px}
.quiz-v5 .types button{padding:12px 0;font-size:14px}
.quiz-v5 .options button,.types button{border:1px solid #d7e1eb;background:white}
.quiz-v5 .options button{display:flex;align-items:center;gap:12px;text-align:left;min-height:52px;padding:12px 14px}
.options span{font:italic bold 16px Georgia;color:#56789a}
:is(.options,.types,.samples) button[aria-pressed=true],.types button:hover,.options button:hover{background:#edf5fc;border-color:#6a96c3}
.back{margin-top:10px}
.print{display:block;width:min(100%,232px);margin:8px auto 18px;border-radius:16px;box-shadow:0 5px 24px #142b491c}
aside{background:#f2f6fa;text-align:left;padding:18px;border-radius:14px;margin:16px auto}
aside h3{font-size:17px;font-weight:800}
h2+.result-lead{margin-top:-8px}
.pass-tabs{flex:1;display:flex;gap:4px;padding:4px;background:#eff3f7;border-radius:14px}
.pass-tabs button{flex:1;min-height:40px;padding:6px;color:#4f687f}
.pass-tabs button[aria-pressed=true]{background:white;color:#163e66;box-shadow:0 2px 5px #15334e15}
.facts{display:grid;gap:12px;margin:18px 0;padding:16px 18px;border-radius:14px;background:#f2f6fa;text-align:left}
.facts dt{font-size:13px;color:#566d82}
.facts dd{margin:2px 0 0;font-size:15px;font-weight:650}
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
.result-actions{position:sticky;bottom:0;z-index:2;width:auto;max-width:none;display:flex;flex-wrap:wrap;gap:8px;margin:0 calc(-1 * clamp(16px,4vw,34px));padding:10px clamp(16px,4vw,34px) 16px;background:white;border-top:1px solid #e7edf3}
.quiz-v5 .result-actions p{flex:1 0 100%;margin:0;font-size:12px;color:#566d82}
.quiz-v5 .result-actions>:is(button,a){display:flex;align-items:center;justify-content:center;gap:6px;flex:1 1 0;min-height:48px;margin:0;padding:10px 8px;white-space:nowrap}
.quiz-v5 .result-actions .primary{width:auto}
.quiz-v5 .result-actions .primary:has(~.secondary~.secondary){flex-basis:100%}
.quiz-v5 .result-actions .secondary{border:1px solid #c9d6e2;color:#214e78}
.result-actions .secondary:hover{background:#edf5fc}
.result-actions .material-symbols-rounded{font-size:20px}
.frames,.evidence{list-style:none;padding:0;margin:16px 0 26px}
.frames{padding:14px 16px;border-radius:14px;background:#243344;color:#e8eef4}
.frames li{display:flex;align-items:center;gap:10px;margin:5px 0;font-size:13px}
.frames li>span{flex:none;width:2.2em}
.frames li>span:last-child{width:3.6em;text-align:right}
.frames i{flex:1;display:grid;grid-template-columns:repeat(12,1fr);gap:3px}
.frames b{height:16px;border-radius:3px;background:#425267}
.frames b.on{background:#9fb4c8}
.frames .chosen{font-weight:750;color:#ffe1aa}
.frames .chosen b.on{background:#ffe1aa}
.evidence li{display:grid;gap:3px;margin:0;padding:14px 0;border-bottom:1px solid #e7edf3}
.evidence small{font-size:13px;color:#566d82}
.evidence strong{font-size:15px;font-weight:750}
.evidence span{font-size:14px;color:#41576a}
.reading{text-align:left;line-height:1.7}
.reading h3{font-size:16px;font-weight:750}
.reading h2{margin-top:10px}
.reading p{margin:4px 0 16px;color:#41576a}
.reading aside p:last-child{margin-bottom:0}
.duo{grid-template-columns:1fr 1fr;align-items:center}
.duo img{width:100%;border-radius:12px}
.duo .legacy{margin-bottom:6px}
.letter{display:flex;align-items:center;gap:16px;padding:14px;border-radius:14px;background:#f2f6fa;text-align:left}
.letter img{flex:none;width:92px;border-radius:8px}
.quiz-v5 .letter p{min-width:0;margin:0}
.letter strong{display:block;font-size:16px;font-weight:750;line-height:1.4}
.letter span{display:block;margin-top:6px;font-size:14px;color:#41576a}
.name{display:block;margin-top:20px;text-align:left;font-size:14px;font-weight:650}
.name input{display:block;width:100%;min-height:50px;margin-top:6px;padding:10px 14px;border:1px solid #b9c8d6;border-radius:12px;background:white;font-size:16px;font-weight:500}
.name input::placeholder{color:#6b7f92}
.name input:focus{outline:3px solid #2972c2;outline-offset:1px}
.quiz-v5 .help{margin:6px 0 0;text-align:left;font-size:13px;color:#566d82}
.quiz-v5 .sent{min-height:1.55em;margin:12px 0;font-size:14px;font-weight:650;color:#215680}
.tags{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}
.tags span{padding:4px 11px;border-radius:99px;background:#edf5fc;color:#215680;font-size:13px;font-weight:650}
.chat{display:grid;gap:10px;list-style:none;margin:18px 0 24px;padding:16px;border-radius:14px;background:#f2f6fa;text-align:left}
.chat li{justify-self:start;max-width:86%;margin:0}
.chat .mine{justify-self:end}
.chat small{display:block;margin:0 4px 3px;font-size:12px;color:#566d82}
.chat .mine small{text-align:right}
.chat span{display:block;padding:10px 14px;border-radius:4px 14px 14px;background:white;font-size:15px}
.chat .mine span{border-radius:14px 4px 14px 14px;background:var(--action-blue,#174f84);color:white}
.legacy{aspect-ratio:1.5;background:url('@/assets/backgrounds/pass-scenes.jpg') 0 0/200% 200%;border-radius:14px}
</style>
