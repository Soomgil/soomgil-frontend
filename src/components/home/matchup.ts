import type { TravelCode } from '@/composables/useTravelType'

type Four<T> = [T,T,T,T]
type Scene = { tags:string[]; clash:string; rule:string; plan:string }
type Voice = { clauses:string[]; says:string[]; fits:string[]; endClauses?:string[]; replies?:string[] }
type Text = Scene & { title:string; line:string; good:string; says:string[] }
export type Matchups = {
  scenes:Record<string,Scene & { titles?:string[] }>
  good:Record<string,string>
  voices:Record<string,Partial<Record<TravelCode,Voice>>>
  special:Record<string,Partial<Text>>
}

const traits:Four<TravelCode>=['TREK','BITE','SNAP','REST']
const axes:Four<string>=['EI','SN','TF','JP']
const subject={TREK:'수달은',BITE:'토끼는',SNAP:'햄스터는',REST:'물범은'}
const trait=(id:string)=>id.slice(5) as TravelCode
const index=(id:string)=>traits.indexOf(trait(id))*16+axes.reduce((n,axis,i)=>n*2+axis.indexOf(id[i]!),0)
const pick=<T>(items:readonly T[],n:number)=>items[n%items.length]!

// 문구 데이터가 커서 궁합을 볼 사람에게만 내려받는다.
export const loadMatchups=async()=>(await import('./matchups.json')).default as unknown as Matchups

// 두 결과 ID로만 글을 고르므로 같은 조합은 언제나, 누가 보든 같은 내용이다.
export function matchup(data:Matchups,me:string,friend:string) {
  const [a,b]=index(me)<=index(friend)?[me,friend]:[friend,me]
  const ia=index(a), ib=index(b), ta=trait(a), tb=trait(b)
  const first=data.voices[a]![tb]!, second=data.voices[b]![ta]!
  const cell=(i:number)=>{
    const letters=[a[i]!,b[i]!]
    if(ta===tb)letters.sort((x,y)=>axes[i]!.indexOf(x)-axes[i]!.indexOf(y))
    return ta+'-'+tb+':'+letters.join('')
  }

  // 요약에 나올 두 행동이 장면의 MBTI 글자를 실제로 보여 주는 조합을 먼저 고른다.
  const options=[0,1,2,3].flatMap(i=>[0,1].flatMap(va=>[0,1].map(vb=>({i,va,vb,
    score:(Number(first.fits[va]!.includes(a[i]!))+Number(second.fits[vb]!.includes(b[i]!)))*2+Number(a[i]!==b[i]),
  }))))
  const top=Math.max(...options.map(o=>o.score))
  const best=options.filter(o=>o.score===top)
  const main=pick([...new Set(best.map(o=>o.i))],ia*7+ib*3+Math.floor(ia/16)*5)
  const {va,vb}=pick(best.filter(o=>o.i===main),Math.floor(ia/2)+ib*3+ia)

  // 잘 맞는 순간은 남은 글자 중 두 사람이 같은 글자에서 먼저 고른다.
  const others=[0,1,2,3].filter(i=>i!==main)
  const same=others.filter(i=>a[i]===b[i])
  const good=data.good[cell(pick(same.length?same:others,Math.floor((ia*7+ib*3)/3)))]!

  const {titles=[],...scene}=data.scenes[cell(main)]!
  const who=(t:TravelCode)=>ta===tb?'한 명은':subject[t]
  const text:Text={
    ...scene,good,
    title:titles.length?pick(titles,ia*5+ib*11):'',
    line:who(ta)+' '+first.clauses[va]+', '+who(tb)+' '+(second.endClauses??second.clauses)[vb]+'.',
    says:[first.says[va]!,(second.replies??second.says)[vb]!],
    ...data.special[a+'|'+b],
  }
  // 대사는 제안 다음 대답 순서를 지키고, 누가 한 말인지만 바꿔 붙인다.
  return {...text,says:text.says.map((line,i)=>({id:i?b:a,mine:i===(a===me?0:1),line}))}
}
