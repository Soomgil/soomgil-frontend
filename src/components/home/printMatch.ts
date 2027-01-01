import legacy from '@/assets/backgrounds/pass-scenes.jpg'
import { barNames, type Reading } from './matchup'
import { cardUrl, interests } from './travelQuiz'

type Person = { label:string; name:string; id?:string; code:typeof interests[number] }
const seals:Record<Reading['seal'], number> = {
  찰떡궁합:0, 꿀조합:1, 단짝:2, 콤비:3, 케미:4, 흥부자:5, 밀당:6, 맞수:7,
}

async function image(url:string) {
  const img = new Image()
  img.src = url
  await img.decode()
  return img
}

type Solo = {
  id:string; name:string; line:string; story:string
  rows:{label:string; count:number; chosen:boolean}[]
}
type Ticket = {solo:Solo} | {result:Reading; people:[Person,Person]}

export async function printTicket(data:Ticket, family:string) {
  const solo='solo' in data ? data.solo : undefined
  const assets = 'people' in data
    ? ['/travel-quiz/passport-seals.jpg', ...data.people.map(p=>p.id?cardUrl(p.id,'png'):legacy)]
    : [cardUrl(data.solo.id,'png')]
  const photos=await Promise.all(assets.map(image))
  await document.fonts.ready
  const footer=solo?1530:1235
  const meters:{x:number;y:number;w:number;order:number;color:string}[]=[]
  function meter(x:number,y:number,w:number,order:number,color:string){
    box(x,y,w,26,7,'#e6dfd2')
    if(color!=='#e6dfd2')meters.push({x,y,w,order,color})
  }
  let stamp:((t:number,y:number)=>void)|undefined
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = footer+115
  const context = canvas.getContext('2d')
  if (!context) throw Error('Canvas unavailable')
  const c = context
  const paper = '#fffaf3', navy = '#15293a', green = '#1f6f5c'
  function box(x:number,y:number,w:number,h:number,r:number,color:string) {
    c.fillStyle=color
    c.beginPath()
    c.roundRect(x,y,w,h,r)
    c.fill()
  }
  function text(value:string,x:number,y:number,size:number,max:number,weight=700,color=navy) {
    c.font=weight+' '+size+'px '+family
    c.fillStyle=color
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillText(value,x,y,max)
  }
  function lines(value:string,y:number,size:number,weight:number,color:string) {
    const rows=value.split('\n')
    c.font=weight+' '+size+'px '+family
    const width=Math.max(...rows.map(row=>c.measureText(row).width))
    const px=Math.min(size,Math.floor(size*940/Math.max(1,width)))
    rows.forEach((row,i)=>text(row,540,y+(i-(rows.length-1)/2)*px*1.27,px,940,weight,color))
  }

  box(0,0,1080,canvas.height,0,paper)
  if ('people' in data) {
    const {people,result}=data
    const [sheet,left,right]=photos as [HTMLImageElement,HTMLImageElement,HTMLImageElement]
    c.save()
    box(36,36,1008,575,34,paper)
    c.clip()
    people.forEach((person,i)=>{
      const img=i?right:left
      const slot=interests.indexOf(person.code)
      const w=person.id?img.width:img.width/2
      const h=person.id?w*640/559:img.height/2
      const crop=Math.min(w,h*500/575)
      const x=person.id?0:slot%2*w+(w-crop)/2
      const y=person.id?0:Math.floor(slot/2)*h
      c.drawImage(img,x,y,crop,h,36+i*508,36,500,575)
    })
    c.restore()
    people.forEach((person,i)=>{
      const x=286+i*508
      text(person.label,x,658,40,460,800)
      text(person.name,x,709,35,465,600,'#506172')
    })
    stamp=(t,y)=>{
      if(t<=0)return
      const scale=t<.6?2.6-2.8*t:.92+.2*(t-.6)
      const slot=seals[result.seal], sw=sheet.width/4, sh=sheet.height/2
      c.save()
      c.translate(540,y)
      c.globalAlpha=Math.min(1,t*2)
      c.scale(scale,scale)
      c.rotate(-8*Math.PI/180)
      c.shadowColor='#38200c44'
      c.shadowBlur=16
      box(-121,-121,242,242,121,paper)
      c.shadowBlur=0
      c.clip()
      c.drawImage(sheet,slot%4*sw,Math.floor(slot/4)*sh,sw,sh,-115,-115,230,230)
      text(result.seal,0,-15,result.seal.length===2?74:result.seal.length===3?57:45,184,900,'#b22416')
      c.restore()
    }
    lines(result.title,830,64,800,navy)
    lines(result.line,982,42,500,'#3a5061')
    barNames.forEach((label,i)=>{
      const x=55+(i%2)*500, y=1102+Math.floor(i/2)*65
      text(label,x+65,y,35,136)
      for(let j=0;j<5;j++) meter(x+151+j*61,y-13,53, i*5+j,j<result.bars[i]!?(i===3?'#d9822b':green):'#e6dfd2')
    })
  }else{
    const {id,name,line,story,rows}=data.solo
    const photo=photos[0]!
    const ink=({TREK:green,REST:'#24577e',BITE:'#984560',SNAP:'#994f29'} as Record<string,string>)[id.slice(5)]!
    c.save()
    box(174,32,732,786,36,paper)
    c.clip()
    c.drawImage(photo,0,12,photo.width,photo.width*786/732,174,32,732,786)
    c.restore()
    text(id.replace('-','  ·  '),540,876,38,920,800,ink)
    text(name,540,950,68,960,900,ink)
    text('“'+line+'”',540,1040,44,956,650)
    const words=story.split(' ')
    const cuts=words.slice(1).map((_,i)=>[words.slice(0,i+1).join(' '),words.slice(i+1).join(' ')])
    const cost=([a='',b='']:string[])=>Math.abs(a.length-b.length)+(a.endsWith('.')?0:5)
    const best=cuts.sort((a,b)=>cost(a)-cost(b))[0]
    lines(story.length>24 && best?best.join('\n'):story,1160,42,500,'#3a5061')
    rows.forEach((row,i)=>{
      const y=1370+(i-(rows.length-1)/2)*64
      text(row.label,118,y,34,115,750,row.chosen?ink:navy)
      text(row.count+'장면',947,y,34,149,750,row.chosen?ink:navy)
      for(let j=0;j<12;j++)meter(204+j*55,y-13,46,j,j<row.count?(row.chosen?ink:'#8ba4b2'):'#e6dfd2')
    })
  }
  c.setLineDash([12,10])
  c.strokeStyle='#d4ccbc'
  c.lineWidth=3
  c.beginPath()
  c.moveTo(0,footer)
  c.lineTo(1080,footer)
  c.stroke()
  c.font='bold 31px Georgia, serif'
  c.fillStyle=green
  c.fillText('S O O M G I L',170,footer+56)
  text(solo?'나의 여행 성향':'우리의 여행 궁합',880,footer+56,32,320,650,green)

  // Freeze the completed print independently of the on-screen reveal.
  const base=document.createElement('canvas')
  base.width=canvas.width
  base.height=canvas.height
  base.getContext('2d')!.drawImage(canvas,0,0)
  function render(ms:number,stampY=406){
    c.drawImage(base,0,0)
    stamp?.(Math.min(1,(ms-450)/400),stampY)
    for(const {x,y,w,order,color} of meters){
      const t=Math.min(1,Math.max(0,(ms-(solo?300:1050)-order*50)/200))
      if(t)box(x,y,w*t,26,7,color)
    }
  }
  render(Infinity,320)
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(
    value=>value?resolve(value):reject(Error('PNG encoding failed')), 'image/png'))
  const name='solo' in data?data.solo.id:'숨길-여행궁합-'+data.result.seal
  return {
    file:new File([blob],name+'.png',{type:'image/png'}),
    reveal(target:HTMLCanvasElement, portraits?:HTMLElement) {
      // Reuse the unstamped print so legacy and v5 portraits share the exact crop.
      portraits?.querySelectorAll('canvas').forEach((layer,i)=>{
        layer.width=500
        layer.height=575
        layer.getContext('2d')!.drawImage(base,36+i*508,36,500,575,0,0,500,575)
      })
      target.width=canvas.width
      target.height=canvas.height
      const screen=target.getContext('2d')!
      const start=performance.now()
      let frame=0
      const tick=()=>{
        const ms=performance.now()-start
        render(ms)
        screen.drawImage(canvas,0,0)
        if(ms<(solo?1060:2210))frame=requestAnimationFrame(tick)
      }
      if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){render(Infinity);screen.drawImage(canvas,0,0)}
      else tick()
      return ()=>cancelAnimationFrame(frame)
    },
  }
}
