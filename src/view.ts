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

export function createView(host:HTMLElement, fx:HTMLElement) {
  const scene = new THREE.Scene()
  const renderer = new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'})
  renderer.setClearColor(0x000000,0)
  host.append(renderer.domElement)
  const camera = new THREE.OrthographicCamera(-8,8,4,-4,.1,90)
  const train = createCarriage()
  train.setCutaway(true)
  const key = new THREE.DirectionalLight(0xffedd9,2.05)
  key.position.set(4,7,3)
  const rim = new THREE.DirectionalLight(0xffbd84,1.3)
  rim.position.set(-5,4,-4)
  scene.add(train.root, new THREE.HemisphereLight(0xfffcf5,0xc7dcff,1.93),key,rim)

  // Reuse each articulated passenger body between rounds.
  const pool = new Map<number,Person[]>()
  const cast = new Map<number,Puppet>()
  const shadowMap = blob()
  const quad = new THREE.PlaneGeometry(1.23,.95)
  function borrow(style:number) {
    const existing = pool.get(style)?.pop()
    if (existing) return existing
    const person = createPassenger(style)
    const shadow = new THREE.Mesh(quad,shadowMap)
    shadow.rotation.x=-Math.PI/2
    shadow.position.y=.015
    person.root.add(shadow)
    return person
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
  let w=0,h=0,follow=0,last=0,shake=0,active=false
  function reset(){
    for(const p of cast.values()){
      p.bubble.remove()
      scene.remove(p.person.root)
      if(!pool.has(p.style))pool.set(p.style,[])
      pool.get(p.style)!.push(p.person)
    }
    cast.clear()
    current=undefined
    marker.hidden=channel.hidden=aim.hidden=true
    active=false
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
    if(!active) {active=true; last=now;requestAnimationFrame(draw)}
  }

  function place(el:HTMLElement,pos:THREE.Vector3,y:number) {
    point.set(pos.x,y,pos.z).project(camera)
    el.style.left=((point.x+1)*50)+'%'
    el.style.top=((1-point.y)*50)+'%'
  }

  function draw(now:number) {
    if(!active||!current) return
    const state=current
    const dt=Math.min(.1,(now-last)*.001)
    last=now
    if(host.clientWidth!==w||host.clientHeight!==h) {
      w=host.clientWidth;h=host.clientHeight
      if(w===0||h===0) {requestAnimationFrame(draw);return}
      renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio))
      renderer.setSize(w,h)
      const portrait=w/h<.94
      const span=Math.min(16.95,Math.max(portrait?5.2:7.25,(w/h)*(portrait?8.9:7.4)))
      camera.left=-span/2;camera.right=span/2
      camera.top=span*h/w/2;camera.bottom=-camera.top
      camera.updateProjectionMatrix()
    }
    const self=cast.get(state.self)!
    const span=camera.right
    const bound=Math.max(0,8.26-span)
    follow=THREE.MathUtils.lerp(follow,self.actor.z,1-Math.exp(-dt*5.8))
    const z=THREE.MathUtils.clamp(follow,-bound,bound)
    const y=1.16+(w<h?.34:0)
    shake*=Math.exp(-dt*15)
    camera.position.set(10,y+6.15+shake*.24*Math.cos(now*.06),z)
    camera.lookAt(0,y,z+shake*.2*Math.sin(now*.13))
    camera.updateMatrixWorld()
    train.update(now*.001,state.doors)
    for(const p of cast.values()) {
      const {root}=p.person
      const a=p.actor
      const k=1-Math.exp(-dt*26)
      root.position.x+=(a.x-root.position.x)*k
      root.position.z+=(a.z-root.position.z)*k
      const delta=a.yaw-root.rotation.y
      root.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*k
      root.visible=Math.abs(root.position.z-z)<span+1.24
      if(root.visible)p.person.pose(now*.001+a.id*1.47,a.action,a.progress)
      p.bubble.hidden=!root.visible||now>=p.until
      if(!p.bubble.hidden) place(p.bubble,root.position,a.id===state.self?2.48:1.97)
    }
    const pos=self.person.root.position
    own.position.copy(pos)
    marker.hidden=false
    marker.classList.toggle('camouflage',self.action==='phone')
    marker.textContent=self.action==='phone'?'위장 중':'나'
    place(marker,pos,1.88+Math.sin(now/242)*.035)
    target.visible=state.target!==null
    aim.hidden=!target.visible
    if(state.target!==null){
      const selected=cast.get(state.target)!
      target.position.copy(selected.person.root.position)
      place(aim,target.position,selected.action==='sit'?.88:1.12)
    }
    channel.hidden=self.action!=='flute'
    if(!channel.hidden){
      place(channel,pos,-.15)
      channel.style.setProperty('--pct', self.actor.progress*100+'%')
    }
    renderer.render(scene,camera)
    requestAnimationFrame(draw)
  }
  return {accept,reset}
}
