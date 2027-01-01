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

  test.describe(() => {
    test.use({hasTouch:width===390})
    test('v5 저장 및 재접속 ' + width, async ({ page, loginAs, mock }) => {
      await page.setViewportSize({width,height:844})
      await loginAs()
      mock.get('/trips/nearest',()=>({status:204}))
      mock.get('/award-photos',()=>({json:[]}))
      // A legacy type alone cannot restore a v5 ticket.
      let saved: unknown = {code:width===390 ? null : 'BITE'}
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
      await expect(dialog.locator('.result-lead')).toHaveText('어제 봐 둔 골목에 아침 일찍 다시 와요. 가게 문 열기 전 딱 이 빛을 기다렸거든요.')
      await expect(dialog.locator('h2')).toContainText('새벽부터 나온 햄스터')
      const fits=()=>dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)
      expect(await fits()).toBe(true)
      await expect(dialog.locator('.frames .chosen')).toHaveText('기록12장면')
      await expect(dialog).not.toContainText(/친구가 본 나|캐릭터예요|성향 해석|동행 팁|이 답들이 결과를 정했어요/)
      await dialog.evaluate(el=>{el.scrollTop=el.scrollHeight})
      await expect(dialog.getByRole('link',{name:'카드 저장'})).toBeInViewport({ratio:1})
      await dialog.getByRole('button',{name:'#야경 여행지 둘러보기'}).click()
      await expect(page).toHaveURL(url=>url.pathname==='/search'&&[...url.searchParams.values()].includes('야경'))
      // 이미 검사한 사람은 초대를 받아도 다시 검사하지 않는다.
      await page.goto('/#friend=v5-ENFP-TREK')
      await dialog.getByRole('button',{name:'궁합 보기',exact:true}).click()
      await expect(dialog.locator('.duo img').first()).toHaveAttribute('src',/INTJ-SNAP/)
      await expect(dialog.locator('.ties dd')).toHaveCount(2)
      const portrait=dialog.getByRole('button',{name:'내 캐릭터 확대'})
      const layer=portrait.locator('canvas')
      await expect(layer).toHaveAttribute('width','500')
      if(width===390) await portrait.tap()
      else await portrait.hover()
      await expect(layer).toHaveCSS('opacity','1')
      if(width===390) await portrait.tap()
      else await page.mouse.move(0,0)
      await expect(layer).toHaveCSS('opacity','0')
      await dialog.getByRole('button',{name:'내 결과 보기'}).click()
      await expect(dialog.locator('h2')).toContainText('새벽부터 나온 햄스터')
    })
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
  const checkInvitation=async()=>{
    await expect(dialog.locator('.invite-art img')).toBeVisible()
    expect(await dialog.locator('.invite-art img').evaluate(img=>img.clientWidth)).toBeGreaterThan(265)
    await expect(dialog.locator('.invite-actions .accent, .invite-next .primary')).toBeInViewport({ratio:1})
  }
  await checkInvitation()
  await dialog.getByLabel('닉네임').fill('')
  await expect(dialog.locator('.letter')).toContainText('나의 궁합 초대장')
  await dialog.getByLabel('닉네임').fill('철수&영희 100%')
  await expect(dialog.locator('.letter')).toContainText('철수&영희 100%의')
  await dialog.getByLabel('닉네임').press('Enter')
  await expect(page).toHaveTitle(/철수&영희 100%의 궁합 초대장/)
  const {url}=JSON.parse(await page.title())
  await page.goto('about:blank')
  await page.goto(url)
  await checkInvitation()
  await expect(dialog.locator('.invite-from')).toHaveText('철수&영희 100%의 궁합 초대장')
  await expect(dialog.locator('h2')).toHaveText('샛길로 새는 수달')
  await expect(dialog.locator('.invite-story')).toHaveText('“저기 뭐 있지?”라는 말을 가장 많이 해요. 친구가 대답할 때쯤엔 이미 저 앞에 있어요.')
  await expect(dialog.locator('.invite-copy button')).toHaveCount(1)
  await dialog.locator('.primary').click()
  await finish()
  await dialog.getByRole('button',{name:'친구와 궁합 보기'}).click()
  await expect(dialog.locator('.duo')).toContainText('철수&영희 100%')
  await expect(dialog.locator('.ties')).toContainText('나에게 철수&영희 100% 님은')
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
  await expect(dialog.locator('h2')).toHaveText('밀당, 이렇게 다른데 또 같이 가는 사이')
  await expect(dialog.locator('.duo')).toContainText('샛길로 새는 수달')
  await expect(dialog.locator('.bars li').last()).toContainText('돌발상황5칸 중 4칸')
  // MBTI 선택을 풀면 여행 성향만으로 설명한다.
  await dialog.getByRole('button',{name:'다른 친구 고르기'}).click()
  await dialog.getByRole('button',{name:'ENFP',pressed:true}).click()
  await dialog.getByRole('button',{name:'궁합 보기',exact:true}).click()
  await expect(dialog.locator('h2')).toHaveText('밀당, 이렇게 다른데 또 같이 가는 사이')
  await expect(dialog.locator('.duo')).toContainText('탐험 수달')
  await expect(dialog.locator('.duo img')).toHaveCount(0)
})

for(const width of [390,1440]){
  test('v5 키보드와 동점 처리 '+width,async({page,mock})=>{
    mock.get('/me/travel-type',()=>({json:{code:null}}))
    await page.setViewportSize({width,height:844})
    await page.goto(width===390?'/preview/travel-pass#friend=7':'/#friend=v5-INTJ-TREK')
    const dialog=page.locator('.quiz-v5[open]')
    await expect(dialog.locator('h2')).toContainText(width===390?'한입 토끼':'비 와도 끄떡없는 수달')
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
    await enter('.primary')
    await expect(dialog.locator('.cover img')).toBeVisible()
    await expect(dialog.locator('.start')).toBeInViewport({ratio:1})
    await enter('.start')
    const choices=dialog.locator('.options button')
    const overflow=()=>dialog.evaluate(el=>[el,...el.querySelectorAll('button,h2,p,li,aside')].some(e=>e.scrollWidth>e.clientWidth+1))
    for(const [i,q] of spec.questions.entries()){
      await expect(dialog.locator('h2')).toHaveText(q.question)
      expect(await overflow()).toBe(false)
      await expect(dialog.locator('.film-progress .current')).toHaveText(String(i+1).padStart(2,'0'))
      await expect(choices.last()).toBeInViewport({ratio:1})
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
    await expect(dialog.locator('.ticket-actions > *')).toHaveCount(4)
    await enter('.compare-action')
    await expect(dialog.locator('.duo')).toBeVisible()
    await expect(dialog.locator('.ticket-actions > *')).toHaveCount(4)
    await expect(dialog.locator('.duo-details')).toBeVisible()
    await expect(dialog.locator('.pair-print')).toHaveCSS('position','absolute')
    await expect(dialog.locator('.ties dd').last()).toBeInViewport({ratio:1})
    // 친구의 MBTI를 아는 초대만 두 캐릭터의 그림을 보여 준다.
    await expect(dialog.locator('.duo img')).toHaveCount(width===390?0:2)
    await expect(dialog.locator('.bars li')).toHaveCount(4)
    const [download]=await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button',{name:'카드 저장'}).click(),
    ])
    const png=await (await import('node:fs/promises')).readFile(await download.path())
    expect([png.readUInt32BE(16),png.readUInt32BE(20)]).toEqual([1080,1350])
    await page.evaluate(()=>{
      Object.defineProperties(navigator,{
        canShare:{value:()=>true},
        share:{value:async ({files}:ShareData)=>{
          const bytes=await files![0]!.arrayBuffer()
          document.body.dataset.shared=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join(',')
        }},
      })
    })
    await dialog.getByRole('button',{name:'궁합 공유하기'}).click()
    const hash=(await import('node:crypto')).createHash('sha256').update(png).digest()
    await expect(page.locator('body')).toHaveAttribute('data-shared',hash.join(','))
    expect(await overflow()).toBe(false)
  })
}

for (const action of ['save','keep','defer']) {
  test('guest quiz ' + action, async ({ page, loginAs, mock }) => {
    await page.setViewportSize({width:action==='save'?390:1440,height:844})
    await loginAs()
    const key = 'soomgil.travel.v5.pending'
    const result = {version:spec.version,primary:'SNAP',mbti:'INTJ',answers:Array(12).fill('c')}
    await page.addInitScript(({key,result})=>sessionStorage.setItem(key,JSON.stringify(result)),{key,result})
    mock.get('/me/travel-type',()=>({json:{code:action==='save'?null:'REST'}}))
    const writes:unknown[] = []
    mock.patch('/me/travel-type',({body})=>{ writes.push(body); return {status:204} })
    await page.goto('/home')
    const prompt = page.locator('.guest-quiz')
    await expect(prompt).toBeVisible()
    await expect(prompt.locator('p')).toHaveCount(action==='save'?0:1)
    if(action==='defer') await page.mouse.click(5,5)
    else await prompt.getByText(action==='save'?'새 결과 저장하기':'기존 결과 유지').click()
    await expect(prompt).toBeHidden()
    expect(writes).toHaveLength(action==='save'?1:0)
    expect(await page.evaluate(key=>sessionStorage.getItem(key),key)).toBe(action==='defer'?JSON.stringify(result):null)
    if(action==='save'){
      await page.locator('.travel-test .invite').click()
      await expect(page.locator('.quiz-v5 .print')).toHaveAttribute('src',/INTJ-SNAP.webp/)
      await expect(page.locator('.quiz-v5')).not.toContainText('로그인 전')
    }
  })
}
