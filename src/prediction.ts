import { WALK_SPEED, type Passenger } from './simulation.ts'

const clamp=(x:number,limit:number)=>Math.max(-limit,Math.min(limit,x))

// Only anticipate local walking. Damage, targets and cooldowns always come
// from the game. Limit divergence even when a connection stops responding.
export class Walker {
  private x=0
  private z=0
  private dx=0
  private dz=0
  private last=0
  private changed=0
  private received=0
  private sample:Passenger|undefined

  reset(){
    this.sample=undefined
    this.dx=this.dz=0
  }

  update(actor:Passenger,now:number) {
    if(!this.sample){
      this.x=actor.x
      this.z=actor.z
      this.last=now
    }
    this.sample=actor
    this.received=now
  }

  move(x:number,z:number,now:number) {
    const length=Math.max(1,Math.hypot(x,z))
    this.dx=x/length
    this.dz=z/length
    this.changed=now
  }

  draw(actor:Passenger,now:number):Passenger {
    const dt=Math.max(0,Math.min(.07,(now-this.last)/1000))
    this.last=now
    const moving=!!(this.dx||this.dz)
    if(!this.sample || now-this.received>260 ||
       !['walk','idle','phone','flute'].includes(actor.action)){
      this.x=actor.x
      this.z=actor.z
      return actor
    }
    this.x=clamp(this.x+this.dx*dt*WALK_SPEED,1.16)
    this.z=clamp(this.z+this.dz*dt*WALK_SPEED,7.4)
    const ex=actor.x-this.x,ez=actor.z-this.z
    const error=Math.hypot(ex,ez)
    const settling=!moving&&now-this.changed>115
    const pull=settling?1-Math.exp(-dt*22):Math.max(0,1-.45/Math.max(.001,error))
    this.x+=ex*pull
    this.z+=ez*pull
    return { ...actor,x:this.x,z:this.z,
      yaw:moving?Math.atan2(this.dx,this.dz):actor.yaw,
      action:moving?'walk':actor.action==='walk'?'idle':actor.action }
  }
}
