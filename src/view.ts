import * as THREE from 'three'
import { createCarriage } from './carriage'
import { createPassenger } from './passenger'
import type { Snapshot } from './simulation'

type Person = ReturnType<typeof createPassenger>
type Actor = Snapshot['actors'][number]
type Puppet = { person:Person, style:number, bubble:HTMLDivElement, action:string, until:number, actor:Actor }

function blob() {
  const canvas = document.createElement('canvas')
  canvas.height = canvas.width = 64
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(32,32,1,32,32,32)
  g.addColorStop(0,'rgba(9,16,51,.66)')
  g.addColorStop(.53,'rgba(12,16,44,.35)')
  g.addColorStop(1,'rgba(25,15,45,0)')
  ctx.fillStyle=g
  ctx.fillRect(0,0,64,64)
  return new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false})
}

export function createView(host:HTMLElement, fx:HTMLElement, predict?:(a:Actor, now:number)=>Actor) {
  const scene = new THREE.Scene()
  const renderer = new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  renderer.setClearColor(0x000000,0)
  host.append(renderer.domElement)
  const camera = new THREE.OrthographicCamera(-8,8,4,-4,.1,90)
  const train = createCarriage(true)
  const key = new THREE.DirectionalLight(0xffedd9,2.05)
  key.position.set(4,7,3)
  const rim = new THREE.DirectionalLight(0xffbd84,1.3)
  rim.position.set(-5,4,-4)
  scene.add(train.root, new THREE.HemisphereLight(0xfffcf5,0xc7dcff,1.93),key,rim)

  // Reuse each articulated passenger body between rounds.
  const pool = new Map<number,Person[]>()
  const cast = new Map<number,Puppet>()
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1.23,.95).rotateX(-Math.PI/2),blob(),16)
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  shadows.frustumCulled=false
  const shadowMatrix=new THREE.Matrix4()
  scene.add(shadows)
  function borrow(style:number) {
    return pool.get(style)?.pop() ?? createPassenger(style)
  }
  const marker = document.createElement('div')
  marker.className='you'
  marker.textContent='나'
  const channel = document.createElement('div')
  channel.className='channel'
  const aim = document.createElement('div')
  aim.className='aim'
  fx.append(marker,channel,aim)
  const point = new THREE.Vector3()
  function ring(radius:number, color:number) {
    const group = new THREE.Group()
    for(const [r1,r2,c] of [[radius-.082,radius+.014,0x172134],[radius-.068,radius,color]]) {
      const mesh=new THREE.Mesh(new THREE.RingGeometry(r1,r2,48),new THREE.MeshBasicMaterial({color:c,side:THREE.DoubleSide}))
      mesh.rotation.x=-Math.PI/2
      mesh.position.y=c===color?.041:.033
      group.add(mesh)
    }
    scene.add(group)
    return group
  }
  const own=ring(.467,0xffdf1f), target=ring(.438,0xff5545)
  let current:Snapshot|undefined
  let w=0,h=0,follow=0,last=0,shake=0,raf=0
  let champion:Puppet|undefined, finishAt=0
  let resize=true, warmingUp=true, fps=0, sampleAt=0, frameCount=0, quality=1, stable=0
  const observer=new ResizeObserver(()=>{resize=true})
  observer.observe(host)

  function sizeBuffer() {
    // Keep labels and controls at native CSS resolution. Only the scene scales.
    const ratio=Math.min(devicePixelRatio,1.55,Math.sqrt(1_650_000/(w*h))) * quality
    renderer.setSize(Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio)),false)
  }
  function sample(now:number) {
    const elapsed=now-sampleAt
    frameCount++
    if(elapsed<1100)return
    fps=Math.round(frameCount*1000/elapsed)
    sampleAt=now
    frameCount=0
    // Ignore shader compilation and returning from a background tab.
    if(document.hidden||elapsed>4000)return
    if(warmingUp){warmingUp=false;return}
    stable=fps>=55 ? stable+1 : 0
    const previous=quality
    if(fps<42)quality=Math.max(.6,quality-(fps<25?.2:.1))
    else if(stable>=3){quality=Math.min(1,quality+.1);stable=0}
    if(Math.abs(quality-previous)>.01)sizeBuffer()
  }
  function reset(){
    cancelAnimationFrame(raf)
    raf=0
    for(const p of cast.values()){
      p.bubble.remove()
      scene.remove(p.person.root)
      if(!pool.has(p.style))pool.set(p.style,[])
      pool.get(p.style)!.push(p.person)
    }
    cast.clear()
    current=undefined
    marker.hidden=channel.hidden=aim.hidden=true
    champion=undefined
    shake=frameCount=stable=fps=0
    warmingUp=true
    resize=true
  }

  function accept(s:Snapshot) {
    const now=performance.now()
    const first=!current
    if(current && current.hp>s.hp) shake=1
    current=s
    for(const actor of s.actors) {
      let p=cast.get(actor.id)
      if(!p) {
        const person=borrow(actor.style)
        const bubble=document.createElement('div')
        bubble.className='bubble'
        bubble.hidden=true
        fx.append(bubble)
        scene.add(person.root)
        person.root.position.set(actor.x,0,actor.z)
        person.root.rotation.y=actor.yaw
        p={person,bubble,style:actor.style,action:'',until:0,actor}
        cast.set(actor.id,p)
      }
      if(p.action!==actor.action){
        p.action=actor.action
        const attack=actor.action==='strike'||actor.action==='punch'
        const hurt=actor.action==='hurt'
        const bluff=actor.action==='flute'
        if(attack||hurt||bluff){
          p.bubble.className='bubble '+(hurt?'ouch':bluff?'shout':'smash')
          p.bubble.textContent=hurt?'악!':bluff?'안 때려!':actor.action==='strike'?'휙!':'퍽!'
          p.until=now+(bluff?2600:510)
        }else if(actor.action==='walk') p.until=0
      }
      p.actor=actor
      if(first && actor.id===s.self) follow=actor.z
    }
    if(s.winner && !champion) {
      const winner=s.actors.find(a=>a.id===s.self&&a.action==='cheer')??s.actors.find(a=>a.action==='cheer')
      champion=cast.get(winner?.id ?? s.self)
      finishAt=now
      shake=0
      marker.hidden=channel.hidden=aim.hidden=true
      own.visible=target.visible=false
    }
    if(!raf) {last=sampleAt=now;raf=requestAnimationFrame(draw)}
  }

  function place(el:HTMLElement,pos:THREE.Vector3,y:number) {
    point.set(pos.x,y,pos.z).project(camera)
    el.style.left=Math.round((point.x+1)*.5*w)+'px'
    el.style.top=Math.round((1-point.y)*.5*h)+'px'
  }

  function draw(now:number) {
    if(!current) return
    raf=requestAnimationFrame(draw)
    const state=current
    const dt=THREE.MathUtils.clamp((now-last)*.001,0,.1)
    last=now
    if(resize) {
      w=host.clientWidth;h=host.clientHeight
      if(!w||!h)return
      resize=false
      sizeBuffer()
    }
    sample(now)
    const self=cast.get(state.self)!
    const local=!champion && predict ? predict(self.actor,now) : self.actor
    const ended=champion ? Math.max(0,(now-finishAt)*.001) : 0
    const zoom=THREE.MathUtils.smootherstep(ended,0,1.05)
    const portrait=w/h<.94
    const wide=Math.min(16.95,Math.max(portrait?5.2:7.25,(w/h)*(portrait?8.9:7.4)))
    const span=THREE.MathUtils.lerp(wide,Math.max(2.18,3.85*w/h),zoom)
    if(camera.right!==span/2||camera.top!==span*h/w/2){
      camera.left=-span/2;camera.right=span/2
      camera.top=span*h/w/2;camera.bottom=-camera.top
      camera.updateProjectionMatrix()
    }
    const bound=Math.max(0,8.26-wide/2)
    follow=THREE.MathUtils.lerp(follow,local.z,1-Math.exp(-dt*6.5))
    const z=THREE.MathUtils.lerp(THREE.MathUtils.clamp(follow,-bound,bound),champion?.actor.z??0,zoom)
    const x=(champion?.actor.x??0)*zoom
    const y=THREE.MathUtils.lerp(1.16+(w<h?.34:0),.76,zoom)
    shake*=Math.exp(-dt*15)
    camera.position.set(x+10,y+6.15-zoom*4.2+shake*.24*Math.cos(now*.06),z)
    camera.lookAt(x,y,z+shake*.2*Math.sin(now*.13))
    camera.updateMatrixWorld()
    train.update(now*.001,state.doors)
    let shadowCount=0
    const k=1-Math.exp(-dt*26), localK=1-Math.exp(-dt*46)
    for(const p of cast.values()) {
      const {root}=p.person
      const a=p===self ? local : p.actor
      const win=!!champion&&a.action==='cheer', lose=!!champion && a.action==='lose'
      const speed=p===self?localK:k
      root.position.x+=(a.x-root.position.x)*speed
      root.position.z+=(a.z-root.position.z)*speed
      const delta=(win||lose ? Math.PI/2-.12 : a.yaw)-root.rotation.y
      root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(win||lose?1-Math.exp(-dt*7):speed)
      // Leave room for the silhouette of the winner even in a crowded aisle.
      const occludes=champion && p!==champion && zoom>.42 && Math.abs(a.z-champion.actor.z)<.8
      root.visible=!occludes && Math.abs(root.position.z-z)<camera.right+.83
      if(root.visible){
        const pose=win?'win':lose?'lose':a.action
        p.person.pose(now*.001+a.id*1.47,pose,win||lose?Math.min(1,ended/.8):a.progress)
        if(a.action!=='sit')shadows.setMatrixAt(shadowCount++,shadowMatrix.makeTranslation(root.position.x,.015,root.position.z))
      }
      const hide=!!champion||!root.visible||now>=p.until
      if(p.bubble.hidden!==hide)p.bubble.hidden=hide
      if(!p.bubble.hidden) place(p.bubble,root.position,a.id===state.self?2.48:1.97)
    }
    shadows.count=shadowCount
    shadows.instanceMatrix.needsUpdate=true
    if(!champion) updateMarkers(state,self,local,now)
    renderer.render(scene,camera)
  }

  function updateMarkers(state:Snapshot,self:Puppet,local:Actor,now:number){
    const pos=self.person.root.position
    own.visible=true
    own.position.copy(pos)
    if(marker.hidden)marker.hidden=false
    const label=local.action==='phone'?'위장 중':'나'
    if(marker.textContent!==label){
      marker.classList.toggle('camouflage',local.action==='phone')
      marker.textContent=label
    }
    place(marker,pos,1.88+Math.sin(now/242)*.035)
    target.visible=state.target!==null
    if(aim.hidden===target.visible)aim.hidden=!target.visible
    if(state.target!==null){
      const selected=cast.get(state.target)!
      target.position.copy(selected.person.root.position)
      place(aim,target.position,selected.action==='sit'?.88:1.12)
    }
    const hideChannel=local.action!=='flute'
    if(channel.hidden!==hideChannel)channel.hidden=hideChannel
    if(!channel.hidden){
      place(channel,pos,-.15)
      channel.style.setProperty('--pct', local.progress*100+'%')
    }
  }
  function stats() {
    const {render,memory}=renderer.info
    return {fps,drawCalls:render.calls,triangles:render.triangles,width:renderer.domElement.width,
      height:renderer.domElement.height,geometries:memory.geometries,textures:memory.textures}
  }
  return {accept,reset,stats}
}
