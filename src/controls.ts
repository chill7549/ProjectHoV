type Action = 'attack'|'skill'|'blend'
export function controls(move:(x:number,z:number)=>void, act:(key:Action)=>void, active:()=>boolean) {
  const keys = new Set<string>()
  const stick = document.getElementById('stick')!
  const pad = document.getElementById('pad')!
  let pointer = -1
  let lastSent = 0
  let pending: ReturnType<typeof setTimeout> | undefined
  const actions: Record<string,Action> = {KeyE:'skill',KeyQ:'blend',Space:'attack'}
  function send(x:number,z:number,analog=false) {
    clearTimeout(pending)
    const wait = 34 - (performance.now()-lastSent)
    if(analog && wait > 0){
      pending=setTimeout(()=>send(x,z),wait)
      return
    }
    lastSent=performance.now()
    move(x,z)
  }
  function direction() {
    const held = (a:string,b:string) => Number(keys.has(a)||keys.has(b))
    const x=held('KeyS','ArrowDown')-held('KeyW','ArrowUp')
    const z=held('KeyA','ArrowLeft')-held('KeyD','ArrowRight')
    const speed=held('ShiftLeft','ShiftRight')?.33/Math.max(1,Math.hypot(x,z)):1
    send(x*speed,z*speed)
  }
  function stop() {
    keys.clear()
    stick.style.transform=''
    pointer=-1
    send(0,0)
  }
  window.addEventListener('keydown',e=>{
    if(!active()||e.ctrlKey||e.altKey||e.metaKey)return
    if(e.code in actions) {
      e.preventDefault()
      if(!e.repeat)act(actions[e.code])
    } else if(/^(Key[WASD]|Shift(Left|Right)|Arrow(Up|Down|Left|Right))$/.test(e.code)){
      e.preventDefault()
      if(!e.repeat) {keys.add(e.code);direction()}
    }
  })
  window.addEventListener('keyup',e=>{
    if(keys.delete(e.code))direction()
  })
  window.addEventListener('blur',stop)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  for(const key of Object.values(actions)){
    document.getElementById(key)!.onclick = () => {if(active())act(key)}
  }
  document.getElementById('world')!.addEventListener('pointerdown',e=>{
    if(active()&&e.pointerType==='mouse'&&e.button===0)act('attack')
  })
  function slide(e:PointerEvent) {
    if(e.pointerId!==pointer||!active())return
    const box=pad.getBoundingClientRect()
    const dx=e.clientX-box.left-box.width/2, dy=e.clientY-box.top-box.height/2
    const distance=Math.hypot(dx,dy)
    const f=Math.min(1,box.width*.35/(distance||1))
    stick.style.transform='translate('+dx*f+'px,'+dy*f+'px)'
    if(distance<7)send(0,0,e.type==='pointermove')
    else {
      const speed=distance<box.width*.27?.33:1
      send(speed*dy/distance,-speed*dx/distance,e.type==='pointermove')
    }
  }
  pad.onpointerdown=e=>{
    if(!active()||pointer!==-1)return
    pad.setPointerCapture(e.pointerId)
    pointer=e.pointerId
    slide(e)
  }
  pad.onpointermove=slide
  pad.onlostpointercapture=e=>{if(e.pointerId===pointer)stop()}
  return stop
}
