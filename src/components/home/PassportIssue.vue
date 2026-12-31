<script setup lang="ts">
import {onMounted,onBeforeUnmount,ref} from 'vue'
import {gsap} from 'gsap'
import scenes from '@/assets/backgrounds/pass-scenes.jpg'

const props=defineProps<{type:number,name:string,variant:string}>()
const emit=defineEmits<{issued:[]}>()
const canvas=ref<HTMLCanvasElement>()
let dispose=()=>{}
let stopped=false
function finish(){
  if(stopped)return
  stopped=true
  emit('issued')
}
const timeout=window.setTimeout(finish,7000)
onBeforeUnmount(()=>{stopped=true;clearTimeout(timeout);dispose()})
onMounted(async()=>{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return finish()
  try{
    const photo=new Image()
    photo.src=scenes
    const [T,{RoundedBoxGeometry}]=await Promise.all([import('three'),import('three/examples/jsm/geometries/RoundedBoxGeometry.js'),photo.decode()])
    if(stopped)return
    const el=canvas.value!
    const renderer=new T.WebGLRenderer({canvas:el,alpha:true,antialias:true})
    const scene=new T.Scene()
    const camera=new T.PerspectiveCamera(38,1,.1,40)
    camera.position.z=8.5
    const light=new T.DirectionalLight(0xfff4dc,2.5)
    light.position.set(3,5,7)
    scene.add(light,new T.HemisphereLight(0xffffff,0xb2d4ff,1.85))
    const book=new T.Group(),hinge=new T.Group()
    scene.add(book)
    book.add(hinge)
    const resources:{dispose:()=>void}[]=[]
    const animation=gsap.timeline({onComplete:finish})
    const resize=new ResizeObserver(()=>{
      const {clientWidth:w,clientHeight:h}=el
      renderer.setSize(w,h,false)
      camera.aspect=w/h
      camera.position.z=Math.max(8.5,8.1/camera.aspect)
      camera.updateProjectionMatrix()
    })
    dispose=()=>{
      animation.kill()
      resize.disconnect()
      renderer.setAnimationLoop(null)
      resources.forEach(r=>r.dispose())
      renderer.dispose()
      renderer.forceContextLoss()
    }
    renderer.setPixelRatio(Math.min(2,devicePixelRatio))
    resize.observe(el)
    function box(parent:InstanceType<typeof T.Group>,width:number,height:number,depth:number,color:number,z:number){
      const geometry=new RoundedBoxGeometry(width,height,depth,4,.07)
      const material=new T.MeshStandardMaterial({color,roughness:.54})
      const mesh=new T.Mesh(geometry,material)
      resources.push(geometry,material)
      parent.add(mesh)
      mesh.position.z=z
      return mesh
    }
    function face(parent:InstanceType<typeof T.Group>,side:'cover'|'inside'|'ticket'){
      const isCover=side==='cover'
      const c=document.createElement('canvas')
      c.width=720;c.height=1024
      const ctx=c.getContext('2d')!
      const leather=ctx.createLinearGradient(0,0,720,1024)
      leather.addColorStop(0,'#1c5590')
      leather.addColorStop(.48,'#123f79')
      leather.addColorStop(1,'#092854')
      ctx.fillStyle=side==='ticket'?'#fffcf4':leather
      ctx.fillRect(0,0,720,1024)
      ctx.textAlign='center'
      if(side!=='ticket'){
        for(let i=0;i<95000;i++){
          ctx.fillStyle=i%2?'#ffffff14':'#00000030'
          ctx.fillRect(Math.random()*720,Math.random()*1024,2,2)
        }
        ctx.strokeStyle='#7e9bbd'
        ctx.lineWidth=3
        ctx.setLineDash([7,6]);ctx.strokeRect(22,22,676,980);ctx.setLineDash([])
      }
      if(side==='inside'){
        ctx.fillStyle='#143860'
        ctx.fillRect(0,640,720,384)
        ctx.strokeStyle='#99afc9'
        ctx.setLineDash([8,7])
        ctx.strokeRect(18,658,684,348)
        ctx.setLineDash([])
        ctx.translate(355,325)
        ctx.rotate(-.21)
        ctx.lineWidth=6
        ctx.fillStyle=ctx.strokeStyle='#d8be86'
        for(const radius of [182,201]){
          ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.stroke()
        }
        ctx.font='bold 34px sans-serif';ctx.fillText('SOOMGIL',0,-92)
        ctx.font='112px sans-serif';ctx.fillText('✈',0,35)
        ctx.font='bold 25px sans-serif';ctx.fillText('CLEARED TO FLY',0,106)
      }else if(isCover){
        const gold=ctx.createLinearGradient(80,0,620,710)
        gold.addColorStop(0,'#ce9444');gold.addColorStop(.55,'#fff6bb');gold.addColorStop(1,'#ffbf59')
        ctx.fillStyle=ctx.strokeStyle=gold
        ctx.font='bold 38px sans-serif';ctx.fillText('S O O M G I L',360,138)
        ctx.lineWidth=8
        for(const w of [155,76]){
          ctx.beginPath();ctx.ellipse(360,420,w,155,0,0,Math.PI*2);ctx.stroke()
        }
        ctx.beginPath();ctx.ellipse(360,420,155,55,0,0,Math.PI*2);ctx.stroke()
        ctx.font='84px sans-serif';ctx.fillText('✈',552,353)
        ctx.font='bold 60px serif';ctx.fillText('MY TRAVEL',360,746);ctx.fillText('P A S S',360,822)
      }else{
        ctx.fillStyle='#15529a';ctx.fillRect(0,0,720,130)
        ctx.fillStyle='white';ctx.font='bold 40px sans-serif';ctx.fillText('✈    BOARDING PASS',360,81)
        ctx.fillStyle='#113761'
        const w=photo.width/2,h=photo.height/2
        ctx.drawImage(photo,props.type%2*w,Math.floor(props.type/2)*h,w,h,40,164,640,427)
        ctx.font='bold 34px sans-serif';ctx.fillText(props.variant,360,660)
        ctx.font='bold 64px sans-serif';ctx.fillText(props.name,360,753)
        ctx.strokeStyle='#7289a6';ctx.lineWidth=3;ctx.setLineDash([14,10])
        ctx.beginPath();ctx.moveTo(0,810);ctx.lineTo(720,810);ctx.stroke()
        for(let x=120;x<600;x+=9)ctx.fillRect(x,870,x%7+1,86)
      }
      const texture=new T.CanvasTexture(c)
      texture.colorSpace=T.SRGBColorSpace
      const material=new T.MeshBasicMaterial({map:texture})
      const geometry=new T.PlaneGeometry(side==='ticket'?2.1:2.38,side==='ticket'?3:3.38)
      resources.push(texture,material,geometry)
      const mesh=new T.Mesh(geometry,material)
      parent.add(mesh)
      return mesh
    }
    box(book,2.5,3.5,.14,0x103566,-.18)
    box(book,2.4,3.4,.2,0xfff7ed,-.02)
    const ticket=face(book,'ticket')
    ticket.position.z=.09
    hinge.position.set(-1.25,0,.17)
    box(hinge,2.5,3.5,.14,0x123f79,0).position.x=1.25
    face(hinge,'cover').position.set(1.25,0,.071)
    const inside=face(hinge,'inside')
    inside.position.set(1.25,0,-.071)
    inside.rotation.y=Math.PI
    book.rotation.set(-.38,-.65,-.26)
    book.position.y=-4
    renderer.setAnimationLoop(()=>renderer.render(scene,camera))
    animation.to(book.position,{y:0,duration:.78,ease:'power3.out'})
      .to(book.rotation,{x:-.12,y:.14,z:-.09,duration:1.05,ease:'power2.out'},0)
      .to(hinge.rotation,{y:-3.03,duration:1.18,ease:'power2.inOut'},1.05)
      .to(book.position,{x:1.22,duration:1.08,ease:'power2.inOut'},1.1)
      .to(ticket.position,{z:1.35,x:-1.22,y:.25,duration:.76,ease:'power2.out'},2.38)
      .to(book.rotation,{x:0,y:0,z:0,duration:.75},2.38)
      .to(ticket.position,{z:3.8,duration:.42,ease:'power2.in'},3.25)
      .to(el,{opacity:0,duration:.22},3.46)
  }catch{finish()}
})
</script>
<template>
  <canvas ref="canvas" aria-hidden="true"></canvas>
  <button @click="finish">바로 보기　→</button>
</template>
<style scoped>
canvas{width:min(90vw,720px);height:min(60vh,540px);display:block;margin:auto;filter:drop-shadow(0 22px 22px #17396e38)}
button{border:0;background:none;color:#305c87;font:inherit;cursor:pointer;padding:14px}
</style>
