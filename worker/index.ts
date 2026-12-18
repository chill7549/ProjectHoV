import { Train } from '../server/train.ts'
import { pack } from '../src/wire.ts'

interface Env { TRAINS: DurableObjectNamespace; ASSETS: Fetcher }
type Seat = { socket:WebSocket, id:string, lastEvent:number, round:number, count:number, since:number }
type Room = { seats:Set<Seat>, game:Train, timer?:ReturnType<typeof setInterval>, idle?:ReturnType<typeof setTimeout>, last:number, private:boolean }
const codePattern=/^[a-f0-9]{32}$/
const id=()=>crypto.randomUUID().replaceAll('-','')
const error=(message:string,status:number)=>new Response(message,{status})

// One named object per invitation. Quick riders share a lobby object that
// pairs them atomically, with separate game state and timers for every pair.
export class Subway {
  private rooms=new Set<Room>()
  async fetch(request:Request):Promise<Response> {
    const url=new URL(request.url)
    const mode=url.pathname.split('/').pop()
    const code=url.searchParams.get('id')!
    let room=Array.from(this.rooms).find(r=>r.seats.size<r.game.capacity)
    if(mode==='join' && !room)return error('Expired or full',409)
    if(!room){
      room={seats:new Set(),game:new Train(mode==='trio'?3:2),last:0,private:mode!=='quick'}
      this.rooms.add(room)
    }
    const pair=new WebSocketPair()
    const socket=pair[1]
    const seat:Seat={socket,id:id(),lastEvent:0,round:0,count:0,since:Date.now()}
    if(!room.game.enter(seat.id))return error('Full',409)
    room.seats.add(seat)
    socket.accept()
    socket.addEventListener('message',event=>this.message(room,seat,event.data))
    socket.addEventListener('close',()=>this.leave(room,seat))
    socket.addEventListener('error',()=>this.leave(room,seat))
    socket.send(JSON.stringify({ready:code}))
    this.update(room)
    return new Response(null,{status:101,webSocket:pair[0]})
  }

  private message(room:Room,seat:Seat,data:string|ArrayBuffer) {
    if(!room.seats.has(seat))return
    const now=Date.now()
    if(now-seat.since>=1000){seat.count=0;seat.since=now}
    if(typeof data!=='string'||data.length>150||++seat.count>80){
      seat.socket.close(1008,'Input limit')
      this.leave(room,seat)
      return
    }
    if(room.private&&room.seats.size<room.game.capacity)return
    let msg:unknown
    try{msg=JSON.parse(data)}catch{return}
    if(!Array.isArray(msg))return
    const [kind,value]=msg
    if(kind==='move')room.game.input(seat.id,value)
    else if(kind==='action')room.game.act(seat.id,value)
    else if(kind==='again'&&!room.timer){
      room.game.replay(seat.id)
      this.update(room)
    }
  }

  private leave(room:Room,seat:Seat) {
    if(!room.seats.delete(seat))return
    room.game.leave(seat.id)
    this.update(room)
  }

  private update(room:Room) {
    if(room.timer!==undefined)clearInterval(room.timer)
    if(room.idle!==undefined)clearTimeout(room.idle)
    room.timer=room.idle=undefined
    if(!room.seats.size){this.rooms.delete(room);return}
    if(room.private && room.seats.size<room.game.capacity){
      for(const {socket} of room.seats)socket.send(JSON.stringify({waiting:room.seats.size,capacity:room.game.capacity}))
    }else{
      room.last=Date.now()
      if(!this.broadcast(room)){
        room.timer=setInterval(()=>{
          const now=Date.now()
          room.game.step(Math.min(.25,(now-room.last)/1000))
          room.last=now
          if(this.broadcast(room)){
            if(room.timer!==undefined)clearInterval(room.timer)
            room.timer=undefined
            this.expire(room)
          }
        },50)
        return
      }
    }
    this.expire(room)
  }

  private expire(room:Room) {
    // No simulation or state stream while waiting for a friend or rematch.
    room.idle=setTimeout(()=>{
      for(const seat of Array.from(room.seats)){
        seat.socket.close(1000,'Inactive')
        this.leave(room,seat)
      }
    },10*60*1000)
  }

  private broadcast(room:Room) {
    let ended=false
    for(const seat of room.seats){
      const frame=room.game.frame(seat.id)
      ended=!!frame.winner
      if(seat.round!==frame.round){seat.round=frame.round;seat.lastEvent=0}
      if(seat.socket.readyState!==1)continue
      seat.socket.send(pack(frame,seat.lastEvent))
      seat.lastEvent=frame.events.at(-1)?.id??0
    }
    return ended
  }
}

export default {
  async fetch(request:Request,env:Env):Promise<Response>{
    const url=new URL(request.url)
    if(url.pathname==='/health')return Response.json({ready:true,transport:'websocket'})
    if(!url.pathname.startsWith('/play/'))return env.ASSETS.fetch(request)
    if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return error('WebSocket required',426)
    const origin=request.headers.get('Origin')
    if(origin && origin!==url.origin && origin!=='https://chill7549.github.io')return error('Unknown origin',403)
    const mode=url.pathname.slice(6)
    if(!['quick','friends','trio','join'].includes(mode))return error('No such train',404)
    const code=mode==='join'?url.searchParams.get('id')||'':id()
    if(!codePattern.test(code))return error('Invalid invite',400)
    url.searchParams.set('id',code)
    const key=mode==='quick'?'quick':'friends:'+code
    return env.TRAINS.get(env.TRAINS.idFromName(key),{locationHint:'apac'}).fetch(new Request(url,request))
  }
}
