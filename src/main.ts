import './style.css'
import './game.css'
import { TrainFront, ArrowRight, ChevronsRight, UsersRound, Bot, CircleHelp, Volume2, VolumeX, Maximize, Minimize, LogOut, X, Timer, Smartphone, Zap, Crosshair, Heart, ShieldCheck, Drama, Copy, Ticket, createElement } from 'lucide'
import { Sound } from './sound'
import { controls } from './controls'
import { Match, type Role } from './simulation'
import { Walker } from './prediction'
import { connect, type RoomLink } from './socket'
import type { Frame } from './wire'
import type { createView } from './view'

const $ = (id:string) => document.getElementById(id)!
const panel = $('panel') as HTMLDialogElement
const icons={train:TrainFront,arrow:ArrowRight,fast:ChevronsRight,friends:UsersRound,bot:Bot,help:CircleHelp,sound:Volume2,mute:VolumeX,expand:Maximize,restore:Minimize,exit:LogOut,close:X,clock:Timer,phone:Smartphone,zap:Zap,attack:Crosshair,hero:ShieldCheck,villain:Drama,copy:Copy,ticket:Ticket}
function iconize() {
  document.querySelectorAll<HTMLElement>('i[data-icon]').forEach(el=>el.replaceWith(createElement(icons[el.dataset.icon as keyof typeof icons])))
}
iconize()
const sound = new Sound()
let audible = localStorage.getItem('hov-muted')!=='1'
let view: ReturnType<typeof createView> | undefined
let room:RoomLink|undefined, practice:Match|undefined
const walker=new Walker()
let endingTimer=0
let frame:Frame|undefined
let session=0, soloTimer=0, introTimer=0, toastTimer=0, lastEvent=0
let onClose:() => void
const active = () => !!frame&&!frame.winner&&!panel.open
const stop=controls((x,z)=>{
  if(!frame||frame.winner)return
  walker.move(x,z,performance.now())
  if(practice)practice.input(frame.role,x,z)
  else room?.send('move',[x,z])
},key=>{
  if(!frame||frame.winner)return
  if(key==='blend'||key==='skill'&&frame.role==='villain'&&frame.skillCd<=0)walker.move(0,0,performance.now())
  if(practice)practice.act(frame.role,key)
  else room?.send('action',key)
},active)

function tool(id:string, icon:keyof typeof icons, label:string) {
  const el=$(id)
  el.replaceChildren(createElement(icons[icon]))
  el.setAttribute('aria-label',label)
  el.title=label
}
function audioIcon(){tool('audio',audible?'sound':'mute',audible?'소리 끄기':'소리 켜기')}
audioIcon()
document.addEventListener('click',e=>{
  if((e.target as HTMLElement).closest('button')){
    sound.enable(audible)
    sound.play('click')
  }
},true)
$('audio').onclick=()=>{
  audible=!audible
  localStorage.setItem('hov-muted',audible?'0':'1')
  audioIcon()
  sound.enable(audible)
  if(audible)sound.play('click')
}
if(!document.fullscreenEnabled)$('full').hidden=true
$('full').onclick=async()=>{
  if(document.fullscreenElement) await document.exitFullscreen().catch(()=>{})
  else await document.documentElement.requestFullscreen().catch(()=>{})
}
document.onfullscreenchange=()=>document.fullscreenElement?tool('full','restore','화면 축소'):tool('full','expand','전체 화면')

function dialog(title:string, html:string, close=()=>panel.close()) {
  $('caption').textContent=title
  $('content').innerHTML=html
  iconize()
  onClose=close
  if(!panel.open)panel.showModal()
}
$('close').onclick=()=>onClose()
panel.oncancel=e=>{e.preventDefault();onClose()}
panel.onclick=e=>{if(e.target===panel){
  const b=panel.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)onClose()
}}
$('how').onclick=()=>{
  dialog('게임 방법',`
    <div class="rule"><i data-icon="hero"></i><div><b>히어로</b><br>목격담으로 1초 전 빌런의 방향을 확인하세요. 소동 3회를 90초 동안 막으면 승리!</div></div>
    <div class="rule"><i data-icon="villain"></i><div><b>단소빌런</b><br>단소 시비를 걸고 3초 동안 버티세요. 이동하거나 맞으면 중단됩니다. 3회 성공하면 승리!</div></div>
    <p>어느 쪽이든 상대를 두 번 맞히면 승리합니다. 빨간 원이 가장 가까운 공격 대상입니다. NPC도 시비를 걸어요. 두 번 잘못 때리면 강제 하차!</p>
    <small>WASD 또는 방향키로 이동 · Shift 천천히 걷기 · Q 휴대폰 위장 · E 기술 · Space 또는 왼쪽 클릭으로 공격<br>모바일에서는 왼쪽 조이스틱과 오른쪽 버튼을 쓰세요.</small>
    <button class="ticket main" id="ok">확인</button>`)
  $('ok').onclick=()=>panel.close()
}
$('practice').onclick=pickRole
function pickRole() {
  dialog('혼자 연습',`<p>연습 상대는 봇이에요. 맡을 역할을 선택하세요.</p>
    <button class="ticket main" id="villain"><i data-icon="villain"></i>단소빌런으로 연습</button>
    <button class="ticket dark" id="hero"><i data-icon="hero"></i>히어로로 연습</button>`)
  $('hero').onclick=()=>solo('hero')
  $('villain').onclick=()=>solo('villain')
}
function clearEnding(){
  clearTimeout(endingTimer)
  $('ending').hidden=$('next').hidden=true
  $('hud').hidden=false
  walker.reset()
}
function menu() {
  session++
  stop()
  clearEnding()
  const previous=room
  room=undefined
  if(previous)void previous.leave()
  clearInterval(soloTimer)
  clearTimeout(introTimer)
  clearTimeout(toastTimer)
  practice=frame=undefined
  view?.reset()
  panel.close()
  sound.train(false)
  $('home').hidden=false
  $('play').hidden=$('exit').hidden=true
  const url=new URL(location.href)
  url.searchParams.delete('room')
  url.searchParams.delete('ride')
  history.replaceState(null,'',url)
}
$('exit').onclick=()=>{
  if(!active())return
  stop()
  dialog('열차에서 내릴까요?',`<p>이번 판을 종료하고 처음 화면으로 돌아갑니다.</p>
    <button id="keep" class="ticket main">계속 플레이</button><button class="textaction" id="homeBtn">나가기</button>`)
  $('keep').onclick=()=>panel.close()
  $('homeBtn').onclick=menu
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&active())$('exit').click()})

async function loadView() {
  if(!view) {
    const module=await import('./view')
    view??=module.createView($('world'),$('effects'),(a,now)=>walker.draw(a,now))
  }
}
function fail(msg:string) {
  menu()
  dialog('탑승 안내','<p id="error"></p><button class="ticket main" id="back">돌아가기</button>')
  $('error').textContent=msg
  $('back').onclick=()=>panel.close()
}
async function solo(role:Role) {
  const id=++session
  dialog('연습 열차','<div class="wait">객실 준비 중</div>',menu)
  try{await loadView()} catch(e) {console.error(e);if(id===session)fail('3D 화면을 열 수 없어요. WebGL 2를 지원하는 브라우저에서 다시 시도해 주세요.');return}
  if(session!==id)return
  const game=practice=new Match()
  game.setBot(role==='hero'?'villain':'hero',true)
  let last=performance.now()
  const step=()=>{
    const now=performance.now()
    game.tick(Math.min(.2,(now-last)/1000))
    last=now
    const state=game.view(role)
    receive({...state,round:id,humans:1,votes:0,voted:false})
    if(state.winner)clearInterval(soloTimer)
  }
  soloTimer=window.setInterval(step,40)
  step()
}
function invitation(count=1,capacity=2) {
  if(!room)return
  stop()
  clearEnding()
  view?.reset()
  sound.train(false)
  frame=undefined
  $('play').hidden=$('exit').hidden=true
  $('home').hidden=false
  const url=new URL(location.href)
  url.searchParams.delete('ride')
  url.searchParams.set('room',room.roomId)
  const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname)
  dialog('친구 초대',`<p>${capacity===3?'아래 링크를 친구 두 명에게 보내세요. 세 명이 모이면 시작합니다. 빌런 둘은 체력을 공유하고 소동 5회를 함께 달성해야 합니다.':'아래 링크를 친구에게 보내세요. 두 명이 탑승하면 자동으로 대결이 시작됩니다.'}</p>
  <input id="url" readonly aria-label="초대 링크">
  <button id="copy" class="ticket main"><i data-icon="copy"></i>초대 링크 복사</button>
  <small>${local?'현재 로컬 주소예요. 같은 컴퓨터의 새 탭에서 테스트할 수 있어요.':'초대 링크는 이 방을 열어 둔 동안 유효합니다.'}</small>
  <div class="wait">친구 탑승 대기 중 · ${count} / ${capacity}</div>`,menu)
  const field=$('url') as HTMLInputElement
  field.value=url.href
  field.onclick=()=>field.select()
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(field.value)}
    catch{field.select();if(!document.execCommand('copy')){$('copy').textContent='선택한 링크를 복사해 주세요';return}}
    if($('copy'))$('copy').textContent='복사 완료!'
  }
}
async function online(mode:'quick'|'friends'|'trio'|'join', code='') {
  if (!import.meta.env.VITE_GAME_SERVER && location.hostname.endsWith('.github.io')) {
    fail('아직 대전 서버가 연결되지 않았어요. 혼자 연습은 지금 바로 이용할 수 있습니다.')
    return
  }
  const id=++session
  dialog('탑승 안내','<div class="wait">열차에 연결 중</div>',menu)
  try{
    await loadView()
    if(session!==id)return
    if(import.meta.env.MODE==='worker'||import.meta.env.VITE_GAME_SERVER){
      room=connect(import.meta.env.VITE_GAME_SERVER||location.origin,mode,code,
        s=>{if(session===id)receive(s)},
        (n,max)=>{if(session===id)invitation(n,max)},
        joined=>{
          if(session!==id)return
          fail(joined?'열차 연결이 끊겼어요. 다시 탑승해 주세요.':mode==='join'?
            '이미 출발했거나 만료된 초대 링크예요. 친구에게 새 링크를 받아 주세요.':'대전 서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.')
        })
      return
    }
    const {ColyseusSDK}=await import('@colyseus/sdk')
    const client = new ColyseusSDK(import.meta.env.VITE_GAME_SERVER || location.origin)
    const joined = mode==='friends'?await client.create('friends'):mode==='join'?await client.joinById(code):await client.joinOrCreate('train')
    if(id!==session){void joined.leave();return}
    room=joined
    joined.reconnection.enabled=false
    joined.onMessage('frame',(s:Frame)=>{if(id===session)receive(s)})
    joined.onMessage('waiting',()=>{if(id===session)invitation()})
    joined.onLeave(()=>{if(id===session)fail('열차 연결이 끊겼어요. 다시 탑승해 주세요.')})
    if(mode==='friends')invitation()
  }catch(e){
    if(id!==session)return
    console.warn('Boarding failed',e)
    if(!view)fail('3D 객실을 열 수 없어요. WebGL 2를 지원하는 브라우저에서 다시 시도해 주세요.')
    else if(mode==='join')fail('이미 출발했거나 만료된 초대 링크예요. 친구에게 새 링크를 받아 주세요.')
    else fail('대전 서버에 연결할 수 없어요. 혼자 연습은 서버 연결 없이도 가능합니다.')
  }
}
$('friend').onclick=()=>{
  if(import.meta.env.MODE!=='worker'&&!import.meta.env.VITE_GAME_SERVER&&!location.hostname.endsWith('.github.io'))return void online('friends')
  dialog('친구 초대','<p>함께 탈 인원을 선택하세요. 나도 포함한 인원이에요.</p><button id="trio" class="ticket main">3인전 · 히어로 1 vs 빌런 2</button><button id="duel" class="ticket dark">2인전 · 히어로 1 vs 빌런 1</button>')
  $('trio').onclick=()=>online('trio')
  $('duel').onclick=()=>online('friends')
}
$('quick').onclick=()=>online('quick')
function toast(text:string,kind:string){
  clearTimeout(toastTimer)
  $('intro').hidden=true
  $('notice').hidden=false
  $('notice').textContent=text
  $('notice').dataset.kind=kind
  toastTimer=window.setTimeout(()=>{$('notice').hidden=true},2400)
}
function intro(s:Frame){
  stop()
  clearEnding()
  view!.reset()
  panel.close()
  $('home').hidden=true
  $('play').hidden=$('exit').hidden=false
  $('play').dataset.role=s.role
  const hero=s.role==='hero'
  $('role').textContent=hero?'히어로':'단소빌런'
  $('skill').querySelector('span')!.textContent=hero?'목격담':'단소 시비'
  $('objective').textContent=hero?'소동 저지':'소동 일으키기'
  $('notice').hidden=true
  const banner=$('intro')
  banner.hidden=false
  banner.querySelector('b')!.textContent=(s.humans===3?'1 대 2 팀전  ·  ':s.humans===2?'1 대 1 대결  ·  ':'')+(hero?'당신은 히어로!':'당신은 단소빌런!')
  banner.querySelector('span')!.textContent=hero?'목격담으로 추적하고 진짜 빌런만 두 번 때리세요.':'단소 시비를 걸고 3초간 멈춰서 버티세요.'
  clearTimeout(introTimer)
  introTimer=window.setTimeout(()=>{banner.hidden=true},3150)
  sound.train(true)
  sound.play('start')
  lastEvent=s.events.at(-1)?.id??0
}
function finish(s:Frame){
  stop()
  panel.close()
  $('hud').hidden=$('exit').hidden=true
  $('ending').hidden=false
  const won=s.role===s.winner
  const champion=s.winner==='hero'?'히어로':'단소빌런'
  $('ending').dataset.result=won?'win':'lose'
  $('outcome').textContent=won?'승리!':'패배!'
  $('watching').hidden=won
  $('watching').textContent=champion+' 관전 중'
  $('why').textContent=s.reason
  sound.train(false)
  sound.play(won?'win':'lose')
  $('results').textContent='소동 '+s.score+'회　·　내 민원 '+s.complaints+'회　·　남은 체력 '+s.hp
  $('return').onclick=menu
  $('change').hidden=!practice
  ;($('again') as HTMLButtonElement).disabled=false
  $('again').textContent=practice?'다시 연습':'역할 바꿔 한 판 더'
  $('again').onclick=()=>{
    if(practice)void solo(s.role)
    else room?.send('again')
  }
  if(practice)$('change').onclick=()=>solo(s.role==='hero'?'villain':'hero')
  endingTimer=window.setTimeout(()=>{$('next').hidden=false},2100)
}
function label(el:Element,value:string){
  if(el.textContent!==value)el.textContent=value
}
function receive(s:Frame){
  const fresh=!frame||frame.round!==s.round
  if(fresh)intro(s)
  else if(frame!.humans!==s.humans)toast('상대가 하차해 봇이 대신 플레이합니다.','info')
  const prev=fresh?undefined:frame
  frame=s
  view!.accept(s)
  const me=s.actors.find(a=>a.id===s.self)!
  if(!s.winner)walker.update(me,performance.now())
  if(prev?.hp!==s.hp){
    $('health').replaceChildren(...[1,2].map(i=>{
      const svg=createElement(Heart)
      if(i>s.hp)svg.classList.add('empty')
      return svg
    }))
    $('health').ariaLabel='체력 '+s.hp
  }
  if(prev?.humans!==s.humans){
    $('connection').textContent=practice?'봇 연습':s.humans===3?'3인전 · '+(s.role==='hero'?'히어로':'팀 체력 공유'):s.humans===2?'실시간 대전':'봇과 연습 중 · 상대 찾는 중'
    $('connection').classList.toggle('live',s.humans>=2)
  }
  const time=Math.ceil(s.remaining)
  label($('timer'),'0'+Math.floor(time/60)+':'+String(time%60).padStart(2,'0'))
  label($('stop'),(s.doors?'정차 · ':'다음 역 ')+['역삼','선릉','삼성'][Math.min(2,Math.max(0,Math.floor((s.time-(s.doors?5:0))/30)))])
  label($('points'),s.score+' / '+s.goal)
  label($('fouls'),'민원 '+s.complaints+'/2')
  $('blend').classList.toggle('active',me.action==='phone')
  for(const [action,seconds] of [['attack',s.attackCd],['skill',s.skillCd]] as const) {
    $(action).classList.toggle('lock',seconds>.05)
    label($(action).querySelector('small')!,seconds>.05?Math.ceil(seconds)+'초':'')
  }
  for(const event of s.events){
    if(event.id<=lastEvent)continue
    lastEvent=event.id
    if(!s.winner)toast(event.text,event.kind)
    if(event.kind==='hit'||event.kind==='score'||event.kind==='miss')sound.play(event.kind)
    if(event.text.includes('정차'))sound.play('station')
    if(event.text.includes('목격담'))sound.play('scan')
  }
  s.actors.forEach((a,i)=>{
    if(prev?.actors[i]?.action===a.action)return
    if(a.action==='flute')sound.play('flute')
    if(a.action==='strike'||a.action==='punch')sound.play('swing')
    if(a.id===s.self&&a.action==='phone')sound.play('blend')
  })
  if(s.winner){
    if(!prev?.winner)finish(s)
    if(!practice){
      label($('again'),s.humans===3?(s.voted?'재대결 대기 ':'재대결 동의 ')+s.votes+'/3':s.voted?'상대 수락 대기 중':s.votes?'다시 대전 수락':'역할 바꿔 한 판 더')
      ;($('again') as HTMLButtonElement).disabled=s.voted
    }
  }
}
const code=new URLSearchParams(location.search).get('room')
if(code)void online('join',code)
else if(new URLSearchParams(location.search).has('ride'))void online('quick')
