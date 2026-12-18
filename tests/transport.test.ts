import test from 'node:test'
import assert from 'node:assert/strict'
import { Train } from '../server/train.ts'
import { pack, unpack } from '../src/wire.ts'
import { Walker } from '../src/prediction.ts'

test('compact socket frames preserve identity and precision without replaying notices',()=>{
  const train=new Train()
  train.enter('a')
  train.enter('b')
  train.step(.5)
  const state=train.frame('a')
  const text=pack(state,0)
  const received=unpack(JSON.parse(text))
  assert.equal(received.self,state.self)
  assert.equal(received.role,state.role)
  assert.deepEqual(received.events,state.events)
  assert.deepEqual(unpack(JSON.parse(pack(state,state.events.at(-1)!.id))).events,[])
  assert.ok(text.length<JSON.stringify(state).length/2)
  for(const [i,actor] of state.actors.entries()){
    const other=received.actors[i]
    assert.equal(actor.id,other.id)
    assert.equal(actor.style,other.style)
    assert.equal(actor.action,other.action)
    for(const k of ['x','z','yaw','progress'] as const)assert.ok(Math.abs(actor[k]-other[k])<=.00051)
  }
})

test('walking responds immediately and remains bounded until authoritative updates arrive',()=>{
  const walker=new Walker()
  const actor={id:1,style:1,x:0,z:0,yaw:0,action:'idle' as const,progress:0}
  walker.update(actor,0)
  walker.move(0,-1,0)
  assert.ok(walker.draw(actor,16).z<-.04)
  for(let t=32;t<250;t+=16)assert.ok(Math.abs(walker.draw(actor,t).z)<=.451)
  assert.deepEqual(walker.draw(actor,300),actor)
  const hurt={...actor,action:'hurt' as const}
  walker.update(hurt,310)
  assert.deepEqual(walker.draw(hurt,320),hurt)
  walker.reset()
  walker.update(actor,400)
  assert.deepEqual(walker.draw(actor,430),actor)
})
