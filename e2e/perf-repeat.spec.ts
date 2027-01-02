import {test} from './fixtures/test'
test('revisit performance',async({page,loginAs,mock})=>{
 test.setTimeout(90000)
 await loginAs()
 const rows=Array.from({length:12},(_,i)=>({id:String(i),title:'Trip '+i,summary:'Trip',publishedAt:'2026-09-17T00:00:00Z',publishedBy:null,hashtags:[],likeCount:2,commentCount:1}))
 const paged={items:[],page:{page:0,size:20,totalPages:1,totalElements:0,last:true}}
 let count=0
 for(const [path,json] of Object.entries({'/trips':{...paged,items:rows.map(r=>({id:r.id,title:r.title,status:'ACTIVE',members:[],createdAt:r.publishedAt}))},'/stories':{...paged,items:rows},'/award-photos':rows.slice(0,10).map(r=>({...r,imageUrl:'/src/assets/film/friends.jpg'})), '/me/saved-places':paged,'/users/:id/followers':paged,'/users/:id/following':paged,'/me/preferences':{topCategories:[]}})){
 mock.get(path,async()=>{count++;await new Promise(r=>setTimeout(r,100));return {json}})
 }
 mock.get('/me/travel-type',()=>({json:{code:null}}))
 mock.get('/trips/nearest',()=>({status:204}))
 mock.get('/trips/:id/members',()=>({json:[]}))
 mock.get('/notifications',()=>({json:paged}))
 await page.setViewportSize({width:1440,height:900})
 await page.goto('/home')
 await page.locator('.gallery-grid img').first().waitFor()
 for(let i=0;i<4;i++){
 count=0
 const timings:number[]=[]
 for(const [path,selector] of [['/my-trips','.timeline-card'],['/community','.story-tile'],['/mypage','[data-mypage-stories-list]'],['/home','.gallery-grid img']]){
 const ms=await page.evaluate(async ([path,selector])=>{
 const router=(await import('/src/router/index.ts' as string)).default
 const start=performance.now()
 await router.push(path)
 while(!document.querySelector(selector)&& performance.now()-start<6000)await new Promise(requestAnimationFrame)
 if(!document.querySelector(selector))throw Error('missing '+selector)
 await new Promise(requestAnimationFrame)
 return Math.round(performance.now()-start)
 },[path,selector])
 timings.push(ms)
 await page.waitForTimeout(220)
 }
 console.log('PERF',i,count,timings)
 }
})
