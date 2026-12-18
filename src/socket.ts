import { unpack, type Frame } from './wire'

export type RoomLink = {
  roomId:string
  send:(name:string,data?:unknown)=>void
  leave:()=>void
}

export function connect(base:string,mode:'quick'|'friends'|'trio'|'join',code:string,
  receive:(frame:Frame)=>void, waiting:(count:number,capacity:number)=>void, disconnected:(joined:boolean)=>void):RoomLink {
  const url=new URL('/play/'+mode,base)
  url.protocol=url.protocol==='https:'?'wss:':'ws:'
  if(code)url.searchParams.set('id',code)
  const socket=new WebSocket(url)
  const timeout=window.setTimeout(()=>socket.close(),15000)
  const room:RoomLink={
    roomId:'',
    send(name,data){if(socket.readyState===1)socket.send(JSON.stringify([name,data]))},
    leave(){clearTimeout(timeout);socket.onclose=null;socket.close()}
  }
  socket.onmessage=event=>{
    const packet=JSON.parse(event.data)
    if(packet.ready){room.roomId=packet.ready;clearTimeout(timeout)}
    else if(packet.waiting)waiting(packet.waiting,packet.capacity)
    else receive(unpack(packet))
  }
  socket.onclose=()=>{clearTimeout(timeout);disconnected(!!room.roomId)}
  return room
}
