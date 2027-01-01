import spec from './questions.json'
import results from './results.json'
import chemistry from './compatibility.json'
import reasons from './reasons.json'
import type { TravelCode } from '@/composables/useTravelType'

export const interests = ['REST','SNAP','TREK','BITE'] as const
export const { questions, tieBreaker, version } = spec
export const cards = new Map(results.map(r => [r.id,r]))
export const mbtis = [...new Set(results.map(r=>r.id.split('-')[0]!))].sort()
export type Submission = { version:string; answers:string[]; mbti:string }
export type Quiz = Submission & { primary:TravelCode }
// 화면에는 가벼운 webp를 보여 주고, 저장할 때는 어디서나 열리는 png를 준다.
export const cardUrl = (id:string,type='webp') => '/travel-quiz/cards/'+id+'.'+type

export const why = (question:string,code:TravelCode) => (reasons as Record<string,Record<TravelCode,string>>)[question]![code]

export const nameLimit = 12
// 줄바꿈이나 글자 방향을 바꾸는 문자처럼 보이지 않는 글자는 초대장 모양을 깨뜨리므로 뺀다.
export const cleanName = (name:string) =>
  [...name.replace(/[\p{Cc}\p{Zl}\p{Zp}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,' ').replace(/\s+/g,' ').trim()].slice(0,nameLimit).join('').trim()

// 메신저가 링크 끝의 문장 부호를 잘라도 닉네임이 온전하도록 닉네임을 앞에 둔다.
export const inviteHash = (id:string,name='') =>
  '#'+(cleanName(name)?'name='+encodeURIComponent(cleanName(name))+'&':'')+'friend=v5-'+id

export function readFriend(hash:string) {
  const [,encoded='',raw=''] = hash.match(/^#(?:name=(.*)&)?friend=([^&]*)/) ?? []
  // 라우터가 주소를 다시 쓰면서 &의 인코딩을 풀어 URLSearchParams로는 닉네임이 잘린다.
  let name:string|undefined
  try {name=cleanName(decodeURIComponent(encoded))||undefined} catch { /* 깨진 닉네임은 쓰지 않는다. */ }
  if (/^[0-7]$/.test(raw)) return {code:interests[Math.floor(Number(raw)/2)]!,name}
  const id = raw.slice(3)
  if (raw.startsWith('v5-') && cards.has(id)) return {code:id.split('-')[1] as TravelCode,id,name}
}

export function shuffle<T>(items:readonly T[]) {
  const copy = [...items]
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[copy[i],copy[j]]=[copy[j]!,copy[i]!]
  }
  return copy
}

export function score(answers:readonly string[]) {
  if(answers.length!==questions.length) throw Error('Incomplete quiz')
  const scores={TREK:0,BITE:0,SNAP:0,REST:0}
  const picks=questions.map((q,i)=>{
    const option=q.options.find(o=>o.id===answers[i])
    if(!option) throw Error('Invalid answer')
    for(const k of interests) scores[k]+=option.scores[k]
    return {question:q,option}
  })
  const highest=Math.max(...Object.values(scores))
  const leaders=interests.filter(k=>scores[k]===highest)
  return {scores,leaders,picks}
}

const priority=['one-thing-left','wasted-moment','photo-album']
export function analyze(answers:readonly string[],choice?:TravelCode) {
  const {leaders,scores,picks}=score(answers)
  const primary=leaders.length===1?leaders[0]:choice
  if(!primary || !leaders.includes(primary)) throw Error('Choose a tied preference')
  const second=Math.max(...interests.filter(k=>k!==primary).map(k=>scores[k]))
  const secondary=interests.filter(k=>k!==primary && scores[k]===second)
  const gap=scores[primary]-second
  const rank=(id:string)=>priority.includes(id)?priority.indexOf(id):priority.length
  const counts={TREK:0,BITE:0,SNAP:0,REST:0}
  for(const {option} of picks) counts[interests.find(k=>option.scores[k]===3)!]++
  const evidence=picks.filter(p=>p.option.scores[primary]===3)
    .sort((a,b)=>rank(a.question.id)-rank(b.question.id)).slice(0,3)
  const mode=second<=6?'solo':secondary.length>1?'mixed':gap<=3?'both':gap<=9?'also':'strong'
  return {primary,secondary,leaders,scores,counts,evidence,mode}
}

// 둘 중 하나라도 MBTI를 모를 때 쓰는, 여행 성향만의 궁합이다. 둘 다 알면 matchup.ts를 쓴다.
export function compatibility(mine:TravelCode,friend:TravelCode) {
  const pair=chemistry.pairs.find(({types:[a,b]})=>(a===mine&&b===friend)||(a===friend&&b===mine))
  if(!pair) throw Error('Unknown pair')
  return pair
}

export function validQuiz(q?:Quiz): q is Quiz {
  if(!q || q.version!==version || !cards.has(q.mbti+'-'+q.primary))return false
  try {return analyze(q.answers,q.primary).primary===q.primary} catch {return false}
}
