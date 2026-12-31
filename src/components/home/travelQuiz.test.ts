import { describe, expect, it } from 'vitest'
import { interests, questions, travelResult, type Choice } from './travelQuiz'

describe('여행 취향 검사', () => {
  it('모든 질문의 선택지가 각 성향에 한 번씩 대응하고 사진이 중복되지 않는다', () => {
    expect(questions).toHaveLength(8)
    const photos = questions.flatMap(q=>q.answers.flatMap(a=>a.photo===undefined?[]:[a.photo]))
    expect(new Set(photos).size).toBe(12)
    questions.forEach(({answers}, i) => {
      const options = i<5 ? [...interests] : ['free','planned']
      expect(answers.map(a=>a.value).sort()).toEqual(options.sort())
      expect(answers.every(a=>a.text && (a.photo!==undefined)===[0,2,4].includes(i))).toBe(true)
    })
  })
  it('8,192가지 응답 조합이 기존 공유 코드 8종에 균등하게 대응한다', () => {
    const counts = Array<number>(8).fill(0)
    function visit(answers:Choice[]):void{
      const next=questions[answers.length]
      if(next) return next.answers.forEach(a=>visit([...answers,a]))
      const code=travelResult(answers)
      counts[code]=counts[code]!+1
    }
    visit([])
    expect(counts).toEqual(Array(8).fill(1024))
  })
  it('동률이면 꼭 남길 경험을 우선하고 계획 방식은 3개 중 다수로 정한다', () => {
    const select=(indices:number[])=>travelResult(indices.map((n,i)=>questions[i]!.answers[n]!))
    expect(select([0,0,3,2,1,0,0,0])).toBe(5)
    expect(select([0,0,3,2,1,1,0,0])).toBe(4)
  })
})
