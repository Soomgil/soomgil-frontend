import chemistry from './compatibility.json'
import type { TravelCode } from '@/composables/useTravelType'

type Seal='꿀조합'|'단짝'|'콤비'|'케미'|'찰떡궁합'|'흥부자'|'밀당'|'맞수'
/** 궁합 화면 한 장. 막대는 웃음, 추억, 편안함, 돌발상황 순서로 1~5칸이다. */
export type Reading={
  seal:Seal; bars:[number,number,number,number]; title:string; line:string
  toFriend:string; toMe:string
}
export type Matchups={
  titles:Record<string,Partial<Record<Seal,string>>>
  lines:Record<string,string[]>
  bonds:Record<string,string[]>
}
export const barNames=['웃음','추억','편안함','돌발상황'] as const

const traits:readonly TravelCode[]=['TREK','BITE','SNAP','REST']
const axes=['EI','SN','TF','JP'] as const
const trait=(id:string)=>id.slice(5) as TravelCode
const index=(id:string)=>traits.indexOf(trait(id))*16+axes.reduce((n,axis,i)=>n*2+axis.indexOf(id[i]!),0)
const pick=<T>(items:readonly T[],n:number)=>items[n%items.length]!
const limit=(n:number,low:number)=>Math.max(low,Math.min(5,n))

// 글 속 {a가}, {j는} 같은 자리에 나와 친구의 이름을 조사까지 맞춰 넣는다.
const mine:Record<string,string>={'':'나',가:'내가',는:'나는',의:'내'}
export function named(name:string,particle:string) {
  const last=name.charCodeAt(name.length-1)-0xac00
  // 한글이 아니면 받침을 알 수 없으므로 '님'을 붙여 받침을 정한다.
  const hangul=last>=0&&last<11172
  const batchim=!hangul||last%28>0
  const fitted={가:batchim?'이':'가',는:batchim?'은':'는'}[particle]??particle
  return name+(hangul?'':' 님')+fitted
}
function fill(text:string,isMe:(role:string)=>boolean,name:string) {
  return text.replace(/\{([a-z])([가-힣]*)\}/g,(_,role:string,particle:string)=>
    isMe(role)?mine[particle]!:named(name,particle))
}

// 문구 데이터가 커서 궁합을 볼 사람에게만 내려받는다.
export const loadMatchups=async()=>(await import('./matchups.json')).default as unknown as Matchups

/** 두 결과 ID만으로 정하므로 같은 조합은 언제나, 누가 보든 같은 도장과 막대가 나온다. */
function rule(a:string,b:string) {
  const ta=trait(a), tb=trait(b), pair=ta+'-'+tb
  const same=(i:number)=>a[i]===b[i]
  const count=(letter:string)=>Number(a.slice(0,4).includes(letter))+Number(b.slice(0,4).includes(letter))
  const has=(t:TravelCode)=>Number(ta===t||tb===t)
  // 걷기와 눕기가 제일 크게 부딪히고, 찍는 사람은 걷거나 먹는 사람을 기다리게 한다.
  const friction=pair==='TREK-REST'?2:pair==='TREK-SNAP'||pair==='BITE-SNAP'?1:0
  const blunt=count('T')===2

  // 둘이 얼마나 다른지는 도장에만 쓴다. 막대는 얼마나 즉흥적인지를 보여 준다.
  const clash=limit(1+Number(!same(0))+Number(!same(3))+Number(blunt)+friction,1)
  const surprise=limit(1+[0,1,3][count('P')]!+has('TREK')+Number(friction>0),1)
  const laugh=limit(1+count('E')+count('N')+has('BITE'),2)
  const ease=limit(1+Number(same(0))+Number(same(3))+has('REST')+Number(ta===tb)-Number(friction>0),2)
  let memory=limit(3+Number(count('F')>0)+has('SNAP')+has('TREK'),1)
  // 어떤 조합이든 자랑할 막대가 하나는 있게 한다.
  if(Math.max(laugh,memory,ease)<4)memory=4

  const alike=[0,1,2,3].filter(same).length
  const seal:Seal=ta===tb&&alike>=3?'찰떡궁합':clash>=4?(blunt?'맞수':'밀당'):ease>=4&&laugh>=4?'꿀조합'
    :laugh===5?'흥부자':ease>=4?'단짝':!same(3)?'콤비':'케미'

  const seed=index(a)*7+index(b)*3
  // 한 줄 풀이에 쓸 MBTI 글자와 글 번호. seed를 그대로 쓰면 홀짝이 J/P와 맞물려 안 나오는 글이 생긴다.
  const axis=Math.floor(seed/8)%4, turn=Math.floor(seed/32)
  return {pair,seal,turn,axis,bars:[laugh,memory,ease,surprise] as Reading['bars']}
}

export function matchup(data:Matchups,me:string,friend:string,name:string):Reading {
  const [a,b]=index(me)<=index(friend)?[me,friend]:[friend,me]
  const {pair,seal,turn,axis,bars}=rule(a,b)
  const letters=[a[axis]!,b[axis]!].sort((x,y)=>axes[axis]!.indexOf(x)-axes[axis]!.indexOf(y)).join('')
  return {
    seal,bars,
    title:data.titles[pair]![seal]!,
    // {e}나 {j} 같은 자리는 그 MBTI 글자를 가진 사람이다.
    line:fill(pick(data.lines[letters]!,turn),role=>role===me[axis]!.toLowerCase(),name),
    toFriend:data.bonds[me]![traits.indexOf(trait(friend))]!,
    // 같은 캐릭터끼리는 같은 말이 두 번 나오지 않게 다섯째 글을 쓴다.
    toMe:data.bonds[friend]![me===friend?4:traits.indexOf(trait(me))]!,
  }
}

/** 둘 중 하나라도 MBTI를 모를 때 쓰는, 여행 성향만의 궁합이다. */
export function compatibility(me:TravelCode,friend:TravelCode,name:string):Reading {
  const found=chemistry.pairs.find(({types:[a,b]})=>(a===me&&b===friend)||(a===friend&&b===me))
  if(!found)throw Error('Unknown pair')
  const bonds=chemistry.bonds as Record<TravelCode,Record<TravelCode,string>>
  return {
    seal:found.seal as Seal,bars:found.bars as Reading['bars'],title:found.title,
    line:fill(found.line,role=>found.types[role==='a'?0:1]===me,name),
    toFriend:bonds[me][friend],toMe:bonds[friend][me],
  }
}
