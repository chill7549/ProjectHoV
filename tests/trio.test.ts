import test from 'node:test'
import assert from 'node:assert/strict'
import { Train } from '../server/train.ts'
test('three friends share a match, combine stunts and rotate the hero',()=>{
  const t=new Train(3), ids=['a','b','c']
  for(const id of ids)assert.ok(t.enter(id))
  assert.equal(t.enter('d'),false)
  const heroes=new Set<string>()
  for(let round=0;round<3;round++){
    const v=ids.filter(id=>t.frame(id).role==='villain')
    assert.equal(v.length,2)
    heroes.add(ids.find(id=>!v.includes(id))!)
    assert.equal(new Set(ids.map(id=>t.frame(id).self)).size,3)
    for(let i=0;i<3;i++){
      v.forEach(id=>t.act(id,'skill'))
      t.step(12.1)
    }
    for(const id of ids){
      assert.equal(t.frame(id).winner,'villain')
      assert.equal(t.frame(id).score,5)
      assert.equal(t.frame(id).actors.filter(a=>a.action==='cheer').length,2)
    }
    ids.forEach(id=>t.replay(id))
  }
  assert.equal(heroes.size,3)
})
