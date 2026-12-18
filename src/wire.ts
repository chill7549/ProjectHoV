import { actions, type Snapshot } from './simulation.ts'

export type Frame = Snapshot & {round:number,humans:number,votes:number,voted:boolean}
type Packet = Omit<Frame,'actors'> & { actors:number[][] }
const milli = (n:number) => Math.round(n*1000)

// A reliable ordered socket lets us send each notice once. Coordinates stay
// within a millimetre of the authoritative model; IDs never reveal roles.
export function pack(frame:Frame, lastEvent:number) {
  const packet:Packet = {
    ...frame,
    time:milli(frame.time)/1000, remaining:milli(frame.remaining)/1000,
    doors:milli(frame.doors)/1000, skillCd:milli(frame.skillCd)/1000, attackCd:milli(frame.attackCd)/1000,
    events: frame.events.filter(e=>e.id>lastEvent),
    actors: frame.actors.map(a=>[a.id,a.style,milli(a.x),milli(a.z),milli(a.yaw),actions.indexOf(a.action),milli(a.progress)])
  }
  return JSON.stringify(packet)
}

export function unpack(packet:Packet):Frame {
  return {...packet,actors:packet.actors.map(([id,style,x,z,yaw,action,progress])=>({
    id, style, x:x/1000, z:z/1000, yaw:yaw/1000, action:actions[action], progress:progress/1000
  }))}
}
