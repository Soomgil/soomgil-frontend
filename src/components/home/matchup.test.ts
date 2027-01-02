import { expect, it } from 'vitest'
import { cards, interests } from './travelQuiz'
import { compatibility, loadMatchups, matchup, named, type Reading } from './matchup'

const data=await loadMatchups()
const ids=[...cards.keys()]
const written=(r:Reading)=>[r.seal,r.title,r.line,r.toFriend,r.toMe]
const complete=(r:Reading)=>written(r).every(t=>t&&!/[{}]|undefined/.test(t))&&r.bars.every(n=>n>=1&&n<=5)
// 두 사람을 같은 표시로 바꾸면, 누가 보든 같은 글이어야 한다. 따옴표 속 '나'는 대사라서 뺀다.
const neutral=(r:Reading,me:string,friend:string)=>r.line.replace(/“[^”]*”/g,'')
  .replace(/(?<![가-힣])(내가|나는|나(?= 때문)|내(?= ))/g,me).replace(/민지(가|는|의)?/g,friend)
const bare=(t:string)=>t.replace(/“[^”]*”/g,q=>q.replace(/나/g,'#')).replace(/\{[a-z][가-힣]*\}|민지(가|는|의)?|(?<![가-힣])(내가|나는|내(?= ))/g,'')

it('fills all 4,096 pairs and gives both friends the same result',()=>{
  const problems:string[]=[], used=new Set<string>(), seals=new Set<string>(), lines=new Set<string>()
  for(const me of ids)for(const friend of ids){
    const mine=matchup(data,me,friend,'민지'), theirs=matchup(data,friend,me,'민지')
    const shared=(r:Reading)=>JSON.stringify([r.seal,r.bars,r.title])
    if(!complete(mine)||shared(mine)!==shared(theirs)||mine.toFriend!==theirs.toMe&&me!==friend
      ||Math.max(...mine.bars.slice(0,3))<4||mine.toFriend===mine.toMe
      ||neutral(mine,'<1>','<2>')!==neutral(theirs,'<2>','<1>')&&me!==friend)problems.push(me+' '+friend)
    seals.add(mine.seal);used.add(mine.title)
    // 이름이 들어간 자리를 지워 원래 글과 비교한다.
    lines.add(bare(mine.line))
  }
  expect(problems).toEqual([])
  expect(seals.size).toBe(8)
  // 쓰이지 않는 제목이 남아 있으면 규칙과 글이 어긋난 것이다.
  expect(used.size).toBe(Object.values(data.titles).flatMap(t=>Object.values(t)).length)
  expect(Object.values(data.lines).flat().filter(t=>!lines.has(bare(t)))).toEqual([])
})
it('keeps the approved result and swaps only who is who',()=>{
  const mine=matchup(data,'ENTP-BITE','ISTJ-SNAP','민지')
  expect(mine).toMatchObject({seal:'맞수',bars:[4,4,2,3],title:'맛이냐 사진이냐로\n하루가 다 가는 사이'})
  expect(matchup(data,'ESTP-TREK','INFP-REST','민지')).toMatchObject({seal:'밀당',bars:[3,5,2,5]})
  expect(matchup(data,'ENTP-BITE','ENFP-REST','민지')).toMatchObject({seal:'꿀조합',bars:[5,4,4,4]})
})
it('explains every pair of travel types without MBTI',()=>{
  const titles=new Set<string>()
  for(const a of interests)for(const b of interests){
    const result=compatibility(a,b,'친구')
    expect(complete(result)).toBe(true)
    expect(result.toFriend).toBe(compatibility(b,a,'친구').toMe)
    titles.add(result.title)
  }
  expect(titles.size).toBe(10)
  expect(compatibility('TREK','BITE','민지').line).toBe('길은 내가 앞장서는데\n민지의 코가 자꾸 방향을 바꿔요.')
})
it('fits Korean particles to any nickname',()=>{
  expect([named('민지','가'),named('수현','가'),named('준','는'),named('Kim','가'),named('철수100%','는')])
    .toEqual(['민지가','수현이','준은','Kim 님이','철수100% 님은'])
})
