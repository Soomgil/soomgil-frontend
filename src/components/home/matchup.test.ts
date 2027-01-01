import { expect, it } from 'vitest'
import { cards } from './travelQuiz'
import { loadMatchups, matchup } from './matchup'

const data=await loadMatchups()
const ids=[...cards.keys()]

it('fills all 4,096 pairs and tells both friends the same story',()=>{
  const problems:string[]=[]
  for(const me of ids)for(const friend of ids){
    const mine=matchup(data,me,friend), theirs=matchup(data,friend,me)
    const text=[mine.title,mine.line,mine.good,mine.clash,mine.rule,mine.plan,...mine.tags,...mine.says.map(s=>s.line)]
    const story=({says,...rest}:typeof mine)=>JSON.stringify([rest,says.map(s=>[s.id,s.line])])
    const speaker=(m:typeof mine,own:boolean)=>m.says.filter(s=>s.mine===own).map(s=>s.id).join()
    if(text.length!==10||!text.every(Boolean)||text.join().includes('undefined')
      ||story(mine)!==story(theirs)
      ||speaker(mine,true)!==me||speaker(mine,false)!==friend
      ||speaker(theirs,true)!==friend||speaker(theirs,false)!==me)problems.push(me+' '+friend)
  }
  expect(problems).toEqual([])
})
it('keeps the approved text and swaps only who is speaking',()=>{
  const mine=matchup(data,'ISTJ-REST','ENFP-TREK')
  expect(mine).toMatchObject({title:'산책은 즉흥 휴식은 예약',tags:['#금방올게','#몇시에와']})
  expect(mine.says).toEqual([
    {id:'ENFP-TREK',mine:false,line:'저기 샛길 봤어? 나랑 5분만 나가자!'},
    {id:'ISTJ-REST',mine:true,line:'온천이 8시 마감이야. 7시 반까지만.'},
  ])
  expect(matchup(data,'ENFP-TREK','ISTJ-REST').says.map(s=>s.mine)).toEqual([true,false])
})
it('builds a pair without its own text from the shared scenes',()=>{
  expect(data.special['ENTJ-TREK|ESFP-REST']).toBeUndefined()
  expect(matchup(data,'ENTJ-TREK','ESFP-REST')).toMatchObject({
    title:'조식은 8시 기상은 글쎄',
    line:'수달은 낮잠 시간까지 원정에 넣고, 물범은 누워서도 어깨춤을 추고 있어요.',
  })
})
