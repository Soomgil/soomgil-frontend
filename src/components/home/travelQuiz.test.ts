import { expect, it } from 'vitest'
import { analyze, cards, compatibility, interests, inviteHash, mbtis, questions, readFriend, score, why } from './travelQuiz'

it.each([
  ['a'.repeat(12),36,1,1,1,'TREK'],
  ['b'.repeat(12),1,36,1,1,'BITE'],
  ['c'.repeat(12),1,1,36,1,'SNAP'],
  ['d'.repeat(12),1,1,1,36,'REST'],
  ['cccbccbcbccb',1,13,24,1,'SNAP'],
] as const)('scores %s',(ids,TREK,BITE,SNAP,REST,primary)=>{
  const result=analyze([...ids])
  expect(result.scores).toEqual({TREK,BITE,SNAP,REST})
  expect(result.primary).toBe(primary)
  if(BITE===13)expect(result.secondary).toEqual(['BITE'])
  else {
    expect(result.mode).toBe('solo')
    expect(result.evidence.map(x=>x.question.id)).toEqual(['one-thing-left','wasted-moment','photo-album'])
  }
})
it('resolves a tie only among leaders without changing scores',()=>{
  const ids=[...'bddbbdbdbbdd']
  expect(score(ids).scores).toEqual({TREK:2,BITE:19,SNAP:1,REST:19})
  expect(score(ids).leaders.sort()).toEqual(['BITE','REST'])
  expect(()=>analyze(ids,'TREK')).toThrow()
  expect(analyze(ids,'REST')).toMatchObject({primary:'REST',secondary:['BITE'],mode:'both'})
})
it('supports every old and new invite',()=>{
  expect(mbtis).toHaveLength(16)
  expect(cards.size).toBe(64)
  for (const [i,k] of interests.entries()){
    for(const raw of [2*i,2*i+1])expect(readFriend('#friend='+raw)?.code).toBe(k)
    for(const t of mbtis){
      const id=t+'-'+k
      expect(readFriend('#friend=v5-'+id)).toEqual({id,code:k})
      const c=cards.get(id)!
      expect([c.name,c.story,c.tip,c.line,c.meme].every(Boolean)).toBe(true)
    }
  }
  expect(readFriend('#friend=8')).toBeUndefined()
})
it.each([
  ['민지','민지'],
  ['철수&영희 100%','철수&영희 100%'],
  ['&friend=3','&friend=3'],
  ['  여행\n가자\u202e ','여행 가자'],
  ['🐰'.repeat(20),'🐰'.repeat(12)],
  ['   ',undefined],
])('carries the nickname %j in the invite',(input,name)=>{
  const hash=inviteHash('ENFP-TREK',input)
  expect(readFriend(hash)).toEqual({id:'ENFP-TREK',code:'TREK',name})
  // vue-router가 다시 쓴 주소에서도 같아야 한다.
  expect(readFriend(encodeURI(decodeURIComponent(hash)))).toEqual({id:'ENFP-TREK',code:'TREK',name})
})
it('ignores a broken nickname but keeps the invite',()=>{
  expect(readFriend('#name=%E0%A4&friend=v5-ENFP-TREK')).toEqual({id:'ENFP-TREK',code:'TREK',name:undefined})
})

it('explains results with the answers that were chosen',()=>{
  const result=analyze([...'cccbccbcbccb'])
  expect(result.counts).toEqual({TREK:0,BITE:4,SNAP:8,REST:0})
  expect(result.leaders).toEqual(['SNAP'])
  for(const q of questions)for(const k of interests)expect(why(q.id,k)).toBeTruthy()
})
it('explains every pair the same way from both sides',()=>{
  const titles=new Set<string>()
  for(const a of interests)for(const b of interests){
    const result=compatibility(a,b)
    expect(result).toEqual(compatibility(b,a))
    expect([result.line,result.good,result.clash,result.rule,result.course].every(Boolean)).toBe(true)
    titles.add(result.title)
  }
  expect(titles.size).toBe(10)
})
it.each([
  ['aaaaaaaaccdd','mixed'],
  ['aaaaaaabbbbc','also'],
  ['aaaaaaabbbbd','strong'],
  ['aaaaaabbbbbc','both'],
  ['aaaaaabbbbbd','also'],
])('uses the correct explanation for %s',(ids,mode)=>{
  expect(analyze([...ids]).mode).toBe(mode)
})
