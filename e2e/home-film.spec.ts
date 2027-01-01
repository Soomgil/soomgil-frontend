import spec from '../src/components/home/questions.json' with { type:'json' }
import { test, expect } from './fixtures/test'

for (const width of [390, 1440]) {
  test('부산 배너 ' + width, async ({ page, loginAs }) => {
    await page.setViewportSize({width,height:900})
    await page.clock.setFixedTime(new Date('2026-12-22T12:00:00+09:00'))
    await loginAs()
    await page.goto('/home')
    const controls = page.getByRole('group',{name:'여행 지역 선택'})
    const caption = page.locator('p.destination')
    const selected = controls.locator('[aria-pressed=true]')
    await expect(caption).toContainText('부산 · 해운대 스카이캡슐')
    await expect(selected).toHaveAccessibleName('부산')
    await controls.getByLabel('제주').click()
    await expect(caption).toContainText('제주 · 성산 해안도로')
    await expect(selected).toHaveAccessibleName('제주')
  })

  test('v5 저장 및 재접속 ' + width, async ({ page, loginAs, mock }) => {
    await page.setViewportSize({width,height:844})
    await loginAs()
    mock.get('/trips/nearest',()=>({status:204}))
    mock.get('/award-photos',()=>({json:[]}))
    let saved: unknown = {code:null}
    mock.get('/me/travel-type',()=>({json:saved}))
    mock.patch('/me/travel-type',({body})=>{
      const {code,quiz}=body as {code:string;quiz:object}
      saved={code,quiz:{...quiz,primary:code}}
      return {status:204}
    })
    await Promise.all([page.waitForResponse(r=>r.url().endsWith('/me/travel-type')),page.goto('/home')])
    await page.locator('.travel-test .invite').click()
    const dialog=page.locator('.quiz-v5')
    await dialog.locator('.start').click()
    for(const q of spec.questions) {
      await dialog.locator('.options button').filter({hasText:q.options.find(o=>o.id==='c')!.label}).click()
    }
    await dialog.getByText('INTJ',{exact:true}).click()
    await expect.poll(()=>saved).toMatchObject({code:'SNAP',quiz:{mbti:'INTJ',answers:Array(12).fill('c')}})
    await Promise.all([page.waitForResponse(r=>r.url().endsWith('/me/travel-type')),page.reload()])
    await page.locator('.travel-test .invite').click()
    await expect(dialog.locator('.print')).toHaveAttribute('src',/INTJ-SNAP.webp/)
    await expect(dialog).not.toContainText('TRAVEL PASS')
    await expect(dialog.locator('.result-lead')).toHaveText('붐비는 골목도 빛이 들어오는 시간만 알면 둘만의 스튜디오예요.')
    await expect(dialog.locator('h2')).toContainText('일출보다 먼저 출근한 그림자 감독')
    const fits=()=>dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)
    expect(await fits()).toBe(true)
    await dialog.getByRole('button',{name:'성향 해석'}).click()
    await expect(dialog.locator('.result-lead')).toContainText('열두 장면 중 12장면에서 기록 성향')
    await expect(dialog.locator('.evidence li')).toHaveCount(3)
    await expect(dialog.locator('.evidence')).toContainText('숨은 노을 명소에 시간 맞춰 가기')
    expect(await fits()).toBe(true)
    // 끝까지 내려도 탭과 주요 버튼은 화면에 남는다.
    await dialog.evaluate(el=>{el.scrollTop=el.scrollHeight})
    await expect(dialog.getByRole('button',{name:'결과 카드'})).toBeInViewport({ratio:1})
    await expect(dialog.getByRole('link',{name:'카드 저장'})).toBeInViewport({ratio:1})
    await dialog.getByRole('button',{name:'#야경 여행지 둘러보기'}).click()
    await expect(page).toHaveURL(url=>url.pathname==='/search'&&[...url.searchParams.values()].includes('야경'))
    // 이미 검사한 사람은 초대를 받아도 다시 검사하지 않는다.
    await page.goto('/#friend=v5-ENFP-TREK')
    await dialog.getByRole('button',{name:'내 결과로 궁합 보기'}).click()
    await expect(dialog.locator('.duo img').first()).toHaveAttribute('src',/INTJ-SNAP/)
    await expect(dialog.locator('.chat li')).toHaveCount(2)
    await dialog.getByRole('button',{name:'내 결과 보기'}).click()
    await expect(dialog.locator('h2')).toContainText('일출보다 먼저 출근한 그림자 감독')
  })
}

test('닉네임이 담긴 초대장을 보내고 받기',async({page,loginAs,mock})=>{
  await loginAs()
  mock.get('/trips/nearest',()=>({status:204}))
  mock.get('/award-photos',()=>({json:[]}))
  mock.get('/me/travel-type',()=>({json:{code:null}}))
  mock.patch('/me/travel-type',()=>({status:204}))
  await page.addInitScript(()=>{navigator.share=async data=>{document.title=JSON.stringify(data)}})
  await page.setViewportSize({width:390,height:844})
  await page.goto('/home')
  const dialog=page.locator('.quiz-v5')
  await page.locator('.travel-test .invite').click()
  const finish=async()=>{
    await dialog.locator('.start').click()
    for(const q of spec.questions)await dialog.locator('.options button').filter({hasText:q.options.find(o=>o.id==='a')!.label}).click()
    await dialog.getByText('ENFP',{exact:true}).click()
  }
  await finish()
  await dialog.getByRole('button',{name:'친구 초대하기'}).click()
  await dialog.getByLabel('닉네임').fill('')
  await expect(dialog.locator('.letter')).toContainText('샛길 발견 수달의궁합 초대장')
  await dialog.getByLabel('닉네임').fill('철수&영희 100%')
  await expect(dialog.locator('.letter')).toContainText('철수&영희 100%의')
  await dialog.getByLabel('닉네임').press('Enter')
  await expect(page).toHaveTitle(/철수&영희 100%의 궁합 초대장/)
  const {url}=JSON.parse(await page.title())
  await page.goto('about:blank')
  await page.goto(url)
  await expect(dialog.locator('h2')).toHaveText('철수&영희 100%의 궁합 초대장')
  await dialog.locator('.primary').click()
  await finish()
  await dialog.getByRole('button',{name:'친구와 궁합 보기'}).click()
  await expect(dialog.locator('.duo')).toContainText('철수&영희 100%')
  await expect(dialog.locator('.chat')).toContainText('철수&영희 100% · 샛길 발견 수달')
})

test('친구 없이 궁합 미리 보기',async({page,loginAs,mock})=>{
  await loginAs()
  mock.get('/trips/nearest',()=>({status:204}))
  mock.get('/award-photos',()=>({json:[]}))
  mock.get('/me/travel-type',()=>({json:{code:'REST',quiz:{version:spec.version,mbti:'ISTJ',primary:'REST',answers:Array(12).fill('d')}}}))
  await page.setViewportSize({width:390,height:844})
  await Promise.all([page.waitForResponse(r=>r.url().endsWith('/me/travel-type')),page.goto('/home')])
  const dialog=page.locator('.quiz-v5')
  await page.locator('.travel-test .invite').click()
  await dialog.getByRole('button',{name:'친구 없이 궁합 미리 보기'}).click()
  await expect(dialog.getByRole('button',{name:'동물을 골라 주세요'})).toBeDisabled()
  await dialog.getByRole('button',{name:'탐험 수달'}).click()
  await dialog.getByRole('button',{name:'ENFP'}).click()
  await dialog.getByRole('button',{name:'궁합 보기',exact:true}).click()
  await expect(dialog.locator('h2')).toHaveText('산책은 즉흥 휴식은 예약')
  await expect(dialog.locator('.chat')).toContainText('친구 · 샛길 발견 수달')
  // MBTI 선택을 풀면 여행 성향만으로 설명한다.
  await dialog.getByRole('button',{name:'다른 친구 고르기'}).click()
  await dialog.getByRole('button',{name:'ENFP',pressed:true}).click()
  await dialog.getByRole('button',{name:'궁합 보기',exact:true}).click()
  await expect(dialog.locator('h2')).toHaveText('10분만 더, 한 군데만 더')
  await expect(dialog.locator('.chat')).toHaveCount(0)
})

for(const width of [390,1440]){
  test('v5 키보드와 동점 처리 '+width,async({page,mock})=>{
    mock.get('/me/travel-type',()=>({json:{code:null}}))
    await page.setViewportSize({width,height:844})
    await page.goto(width===390?'/preview/travel-pass#friend=7':'/#friend=v5-INTJ-TREK')
    const dialog=page.locator('.quiz-v5[open]')
    await expect(dialog.locator('h2')).toContainText(width===390?'한입 토끼':'우천 대비 수달')
    async function enter(selector:string){
      await expect(dialog.locator(selector).first()).toBeVisible()
      for(let j=0;j<24;j++){
        if(await dialog.locator(selector).evaluateAll(es=>es.includes(document.activeElement))){
          await page.keyboard.press('Enter')
          return
        }
        await page.keyboard.press('Tab')
      }
      throw Error('Focus not reachable: '+selector)
    }
    for(const selector of ['.primary','.start'])await enter(selector)
    const choices=dialog.locator('.options button')
    const overflow=()=>dialog.evaluate(el=>[el,...el.querySelectorAll('button,h2,p,li,aside')].some(e=>e.scrollWidth>e.clientWidth+1))
    for(const [i,q] of spec.questions.entries()){
      await expect(dialog.locator('h2')).toHaveText(q.question)
      expect(await overflow()).toBe(false)
      const texts=await choices.allTextContents()
      if(i===1){
        await enter('.back')
        await enter('.options button[aria-pressed=true]')
        expect(await choices.allTextContents()).toEqual(texts)
      }
      const label=q.options.find(o=>o.id==='bddbbdbdbbdd'[i])!.label
      await enter('.options button:nth-child('+(1+texts.findIndex(t=>t.includes(label)))+')')
    }
    await expect(dialog.locator('h2')).toHaveText(spec.tieBreaker.question)
    expect((await choices.allTextContents()).sort()).toEqual(spec.tieBreaker.options.filter(o=>['BITE','REST'].includes(o.code)).map(o=>o.label).sort())
    await enter('.options button')
    await enter('.back')
    await enter('.back')
    const last=await choices.allTextContents()
    for(const id of ['b','d']){
      const label=spec.questions[11]!.options.find(o=>o.id===id)!.label
      await enter('.options button:nth-child('+(1+last.findIndex(t=>t.includes(label)))+')')
      if(id==='b')await enter('.back')
    }
    await expect(dialog.locator('.options button[aria-pressed=true]')).toHaveCount(0)
    await enter('.options button')
    await enter('.quiz-link')
    for(let j=0;j<4;j++) await enter('.options button')
    await expect(dialog.locator('.print')).toHaveAttribute('src',/ESTJ-/)
    expect(await overflow()).toBe(false)
    await enter('.primary')
    await expect(dialog.locator('.duo')).toBeVisible()
    // 친구의 MBTI를 아는 초대만 두 캐릭터의 대화를 보여 준다.
    await expect(dialog.locator('.chat li')).toHaveCount(width===390?0:2)
    await expect(dialog.locator('.chat .mine')).toHaveCount(width===390?0:1)
    expect(await overflow()).toBe(false)
  })
}
