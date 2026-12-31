// The result code is shared in invitation links. Keep the REST/SNAP/TREK/BITE order stable.
export const interests = ['REST', 'SNAP', 'TREK', 'BITE'] as const
type Interest = typeof interests[number]
type Pace = 'free' | 'planned'
export type Choice = { text: string, value: Interest | Pace, photo?: number }
export const questions: { q:string, answers:Choice[] }[] = [
  { q:'이번 여행에서 가장 기다려지는 순간은?', answers:[
    {text:'파도 소리 들으며 쉬기',value:'REST',photo:0},
    {text:'벚꽃 골목에서 사진 찍기',value:'SNAP',photo:1},
    {text:'기차 타고 낯선 마을로',value:'TREK',photo:2},
    {text:'갓 구운 빵으로 아침 먹기',value:'BITE',photo:3},
  ]},
  { q:'여행을 앞두고 친구가 보낸 링크, 뭘 먼저 열어볼까요?', answers:[
    {text:'동네 주민이 추천한 골목 산책 코스',value:'TREK'},
    {text:'지금이 제철인 지역 별미 지도',value:'BITE'},
    {text:'조용히 쉬기 좋은 바닷가 숙소',value:'REST'},
    {text:'사진작가가 고른 노을 명소',value:'SNAP'},
  ]},
  { q:'여행지에서 반나절이 비었어요. 뭘 할까요?', answers:[
    {text:'카약으로 강 따라 탐험하기',value:'TREK',photo:8},
    {text:'감성 책방의 풍경 담기',value:'SNAP',photo:9},
    {text:'바닷가 디저트 맛보기',value:'BITE',photo:10},
    {text:'차밭을 바라보며 쉬기',value:'REST',photo:11},
  ]},
  { q:'갑자기 비가 쏟아져요. 친구에게 뭐라고 할까요?', answers:[
    {text:'“우산 쓰고 빗길에 비친 불빛을 찍어볼까?”',value:'SNAP'},
    {text:'“숙소에서 빗소리 들으며 좀 쉬자.”',value:'REST'},
    {text:'“시장에 가서 따끈한 국수 한 그릇 할까?”',value:'BITE'},
    {text:'“근처에 실내 암벽장이 있대. 도전해 볼래?”',value:'TREK'},
  ]},
  { q:'일정을 줄여도 꼭 남기고 싶은 건?', answers:[
    {text:'야시장 먹거리 투어',value:'BITE',photo:7},
    {text:'일출 보러 정상 오르기',value:'TREK',photo:5},
    {text:'해먹에서 낮잠 한숨',value:'REST',photo:6},
    {text:'도시의 야경 찍기',value:'SNAP',photo:4},
  ]},
  { q:'여행 전날 밤, 내일 일정은 어디까지 정할까요?', answers:[
    {text:'이동 시간까지 계산해서 방문 순서를 정해 둬요.',value:'planned'},
    {text:'첫 목적지만 고르고, 나머지는 가서 정해요.',value:'free'},
  ]},
  { q:'산책길에 작은 축제가 열렸어요. 오후 계획은?', answers:[
    {text:'축제부터 즐기고, 남은 일정은 그때 다시 짜요.',value:'free'},
    {text:'원래 동선을 확인하고 축제에 머물 시간을 정해요.',value:'planned'},
  ]},
  { q:'내일 오전에 혼자 쓸 시간이 생겼어요. 어떻게 보낼까요?', answers:[
    {text:'오늘 저녁에 가고 싶은 곳과 가는 길을 정해 둬요.',value:'planned'},
    {text:'내일 아침 기분에 따라 발길 닿는 대로 걸어요.',value:'free'},
  ]},
]

export function travelResult(answers:Choice[]){
  const score = (type:Interest) => answers.filter(a=>a.value===type).length
  const top = Math.max(...interests.map(score))
  // On a 2–2–1 split prefer the must-keep experience, then the latest tied preference.
  const winner = [...answers].reverse().find(a=>
    interests.some(type=>type===a.value && score(type)===top))
  const index = interests.findIndex(type=>type===winner?.value)
  if(index<0) throw new Error('Missing travel preference')
  return index*2 + Number(answers.filter(a=>a.value==='planned').length>=2)
}
