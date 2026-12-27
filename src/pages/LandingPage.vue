<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import TravelTest from '@/components/home/TravelTest.vue'
import { useAuthStore } from '@/stores/auth.store'
import AppFooter from '@/components/layout/AppFooter.vue'
import HomeFilm from '@/components/home/HomeFilm.vue'
import { destinations } from '@/components/home/dailyDestination'
import collection from '@/assets/backgrounds/collection-scene-editorial.jpg'
import trips from '@/assets/backgrounds/trips-scene-editorial.jpg'
import community from '@/assets/backgrounds/community-scene-editorial.jpg'

const router = useRouter()
const auth = useAuthStore()
const resume = router.currentRoute.value.query.travelResult
const city = ref(destinations[1]!)
const active = ref(0)
const chapters = [
  {name:'취향 수집',title:'마음에 드는 풍경부터 골라요',body:'가보고 싶은 장소에 별을 눌러보세요. 고른 사진이 쌓일수록 나만의 여행 취향이 선명해져요.',art:collection,path:'/swipe'},
  {name:'내 여행',title:'친구와 한 지도에서 계획해요',body:'여행방에 친구를 초대해 함께 갈 곳을 투표로 정하고, AI가 제안한 동선을 보며 일정을 다듬어요.',art:trips,path:'/my-trips'},
  {name:'커뮤니티',title:'여행기 속 코스를 내 일정으로',body:'다른 여행자가 걸었던 길을 따라가 볼까요? 마음에 드는 여행기의 일정을 가져와 우리만의 코스로 바꿔보세요.',art:community,path:'/community'},
]
const journeys = [
  ['jeju','제주','바다를 따라 걷는 동쪽 제주'],
  ['jeonju','전주','한옥마을 골목에서 보낸 오후'],
  ['gyeongju','경주','오래된 도시의 새로운 풍경'],
]
</script>

<template>
  <div class="welcome">
    <header class="wrap">
      <img src="@/assets/images/soomgil.svg" width="154" alt="Soomgil">
      <nav v-if="auth.isAuthenticated"><button class="pill" @click="router.push('/home')">홈으로 이동</button></nav>
      <nav v-else><button @click="router.push('/login')">로그인</button><button class="pill" @click="router.push('/register')">회원가입</button></nav>
    </header>
    <main>
      <section class="intro">
        <HomeFilm landing :destination="city" @choose="city=$event"/>
        <div class="wrap">
          <h1>나의 여행 취향은?<br><em>사진 네 장으로 찾아요</em></h1>
          <p>숨길은 친구와 취향을 모아 갈 곳을 고르고<br>한 지도에서 일정을 함께 짜는 여행 서비스예요.</p>
          <TravelTest preview :resume="typeof resume === 'string' ? resume : undefined">
            <template #start="{open,done}">
              <button class="pill" @click="open">{{ done ? '내 여행 탑승권 보기' : '여행 MBTI 검사하기' }}　→</button>
              <small v-if="!auth.isAuthenticated">로그인 없이 바로 체험</small>
            </template>
            <template #result="{result,saved,save,pending}">
              <p class="next-step">친구와 가고 싶은 곳을 모아 우리만의 여행 일정을 만들어보세요.</p>
              <button v-if="!auth.isAuthenticated" class="pill" @click="router.push({path:'/login',query:{redirect:'/?travelResult='+result.code}})">로그인하고 결과 이어보기</button>
              <button v-else-if="!saved" class="pill" :disabled="pending" @click="save">{{ pending ? '저장 중…' : '이 결과로 내 여행 MBTI 저장' }}</button>
              <button v-else class="pill" @click="router.push('/my-trips')">친구와 여행 계획하기 →</button>
            </template>
          </TravelTest>
        </div>
      </section>
      <div class="wrap body">
        <section>
          <div class="line">
            <h2>숨길로 떠나는 방법</h2>
            <div class="tabs"><button v-for="(item,i) in chapters" :key="item.name" :aria-pressed="active===i" @click="active=i">{{ item.name }}</button></div>
          </div>
          <template v-for="(item,i) in chapters" :key="item.name">
            <article v-if="active===i" class="feature">
              <img :src="item.art" alt="">
              <div><h3>{{ item.title }}</h3><p>{{ item.body }}</p>
                <button @click="router.push(item.path)">{{ item.name }} 둘러보기　→</button>
              </div>
            </article>
          </template>
        </section>
        <section>
          <div class="line"><h2>다음 여행은 어디로 갈까요?</h2></div>
          <div class="journeys">
            <button v-for="[image,region,title] in journeys" :key="region" @click="router.push({path:'/search',query:{q:region}})">
              <img :src="'/images/랜딩페이지/'+image+'.png'" alt="" loading="lazy">
              <span>{{ region }}</span><strong>{{ title }}</strong>
            </button>
          </div>
        </section>
        <section class="feature final">
          <div><h2>여행 여권에 첫 도장을 찍어보세요</h2><p>다녀온 지역을 기록하고 전국 17개 시도의 스탬프를 모아보세요.</p>
            <button class="pill landing-button--light" @click="router.push(auth.isAuthenticated ? '/mypage' : '/login')">내 여행 여권 만들기　→</button>
          </div>
        </section>
      </div>
    </main>
    <AppFooter />
  </div>
</template>

<style scoped>
.welcome{background:white;color:#122947;word-break:keep-all;letter-spacing:-.035em}
.wrap{width:min(1160px,91%);margin:auto}
header,nav,.line,.tabs{display:flex;align-items:center;gap:20px}
header,.line{justify-content:space-between}
header{height:74px}
button{font-weight:750;font-size:15px}
.pill{border-radius:40px;background:#146cef;color:white;padding:15px 25px;box-shadow:0 5px 14px #1864c522}
.pill:hover{background:#0856c6}
nav .pill{padding:10px 19px}
.intro{position:relative;isolation:isolate;background:#d9f1ff}
.intro .wrap{position:relative;pointer-events:none;min-height:clamp(400px,34vw,580px);display:flex;flex-direction:column;align-items:flex-start;justify-content:center;padding:36px 0}
.intro .travel-test{pointer-events:auto}
.intro small{display:inline-block;margin-left:14px;color:#405b79;font-weight:650}
.intro .next-step{font-size:14px;margin:16px 0}
@media(max-width:960px){.intro small{display:block;margin:8px 0 0}}

h1,h2,h3{font-family:inherit;color:inherit;font-weight:880;margin:0;letter-spacing:-.05em;line-height:1.23}
h1{font-size:clamp(35px,3.8vw,60px)}
em{font-style:normal;color:#1164ce}
p{line-height:1.65;margin:16px 0 24px;color:#415979;font-size:16px}
.intro p{font-size:clamp(15px,1.3vw,19px)}
.body{display:grid;gap:62px;padding:54px 0 70px}
h2,h3{font-size:clamp(23px,2.2vw,32px)}
.line{margin-bottom:20px;flex-wrap:wrap}
.tabs{padding:5px;border-radius:40px;background:#eff5fc;gap:2px}
.tabs button{padding:10px 18px;border-radius:30px;color:#536983}
.tabs [aria-pressed=true]{background:white;color:#1267de;box-shadow:0 3px 8px #31559017}
.feature{position:relative;overflow:hidden;border-radius:26px;background:#eef5fd}
.feature img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:70% center}
.feature>div{position:relative;padding:5%;width:52%;background:linear-gradient(90deg,#f6faffed 0%,#f6faffbe 67%,transparent)}
.feature p{max-width:390px}
.feature button:not(.pill){color:#115cc6}
.journeys{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.journeys button{position:relative;text-align:left;font-size:19px}
.journeys img{width:100%;aspect-ratio:1.6;display:block;object-fit:cover;border-radius:20px;margin-bottom:14px}
.journeys span{position:absolute;top:14px;left:14px;padding:6px 13px;border-radius:20px;background:white;font-size:14px}
.final{min-height:min(30vw,350px);display:flex;align-items:center;background:#e6ddff url('@/assets/backgrounds/friends-airport.jpg') center/contain no-repeat}
.final>div{background:linear-gradient(90deg,#ebe5ff,#ebe5ffcf 72%,transparent);width:50%}
@media(prefers-reduced-motion:no-preference){article{animation:enter .4s ease-out}@keyframes enter{from{opacity:.55;transform:translateY(6px)}}}
@media(max-width:960px){.intro .wrap{min-height:330px}.feature>div{width:58%}.journeys button{font-size:16px}}
@media(max-width:720px){
header{height:62px}header img{width:110px}nav{gap:12px}button{font-size:14px}nav .pill{padding:9px 13px}
.intro .wrap{padding:44vw 0 30px;align-items:center;text-align:center}
.intro :deep(.art){width:145%;right:0}
.intro :deep(.film:after){background:linear-gradient(transparent 32vw,#d9f1ff 48vw)}
h1{font-size:34px}.intro p{margin:12px 0 20px}
.line{gap:14px}.tabs{width:100%}.tabs button{flex:1;padding:9px 0}
.body{padding:32px 0;gap:36px}.feature>div{width:100%;padding:44vw 6% 24px;background:linear-gradient(transparent 30vw,#f3f7ff 45vw)}
.feature img{height:46vw;object-position:82% center}
.journeys{grid-template-columns:1fr;gap:14px}.journeys button{display:flex;align-items:center;gap:14px}.journeys img{width:34%;margin:0;border-radius:13px}.journeys span{top:6px;left:6px;font-size:11px;padding:3px 8px}
.final{display:block;background-size:145% auto;background-position:90% bottom}
.final>div{background:linear-gradient(#e8dfff 0%,#e8dfff calc(100% - 43vw),transparent calc(100% - 34vw));padding:26px 6% 44vw}
}
</style>
