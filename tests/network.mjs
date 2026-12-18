// Run against the local game server with node tests/network.mjs.
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { ColyseusSDK } from '@colyseus/sdk'

const client = () => new ColyseusSDK('http://127.0.0.1:2567')
const actor = (frame, id) => frame.actors.find(a => a.id === id)

async function until(description, read, timeout = 3500) {
  const deadline = Date.now() + timeout
  do {
    const value = read()
    if (value) return value
    await delay(15)
  } while (Date.now() < deadline)
  assert.fail('Timed out waiting for ' + description)
}

// Compare the same authoritative tick, even if the two sockets deliver at different times.
function paired(first, second, predicate = () => true) {
  const a = first.frames.findLast(f => predicate(f) &&
    second.frames.some(g => f.round === g.round && f.time === g.time))
  if (!a) return
  const b = second.frames.find(g => a.round === g.round && a.time === g.time)
  assert.deepEqual(a.actors, b.actors)
  assert.equal(a.humans, 2)
  assert.equal(b.humans, 2)
  assert.deepEqual([a.role, b.role].sort(), ['hero', 'villain'])
  assert.notEqual(a.self, b.self)
  assert.ok(actor(a, a.self) && actor(a, b.self))
  return [a, b]
}

test('live private duel stays separate from quick play, syncs inputs and pauses on departure',
  { timeout: 18000 }, async t => {
    async function connect(join) {
      const room = await join
      t.after(() => room.leave())
      const peer = { room, frames: [], waiting: 0 }
      room.onMessage('frame', f => peer.frames.push(f))
      room.onMessage('waiting', () => peer.waiting++)
      return peer
    }

    const host = await connect(client().create('friends'))
    const quick = await connect(client().joinOrCreate('train'))
    assert.notEqual(quick.room.roomId, host.room.roomId)
    assert.equal(quick.room.name, 'train')
    await until('quick match frames', () => quick.frames.length >= 3)
    assert.equal(host.frames.length, 0, 'private clock must wait for the invitee')
    await quick.room.leave()

    const guest = await connect(client().joinById(host.room.roomId))
    assert.equal(guest.room.roomId, host.room.roomId)
    const [start] = await until('synchronized private match', () => paired(host, guest))
    const [hero, villain] = start.role === 'hero' ? [host, guest] : [guest, host]
    const [h, v] = paired(hero, villain)
    const initial = actor(h, h.self).z
    hero.room.send('move', [0, initial > 0 ? -1 : 1])
    await until('movement on both sockets', () => paired(hero, villain,
      f => Math.abs(actor(f, h.self).z - initial) > .3))
    hero.room.send('move', [0, 0])
    hero.room.send('action', 'skill')
    villain.room.send('action', 'skill')
    const [scan, stunt] = await until('both abilities', () => paired(hero, villain,
      f => f.skillCd > 0 && actor(f, v.self).action === 'flute'))
    assert.ok(stunt.skillCd > 0)
    assert.ok(scan.events.some(e => e.text.includes('목격담')))
    assert.ok(!stunt.events.some(e => e.text.includes('목격담')))
    const [scored, confirmed] = await until('three-second stunt', () =>
      paired(hero, villain, f => f.score === 1), 5500)
    assert.equal(scored.score, confirmed.score)

    await guest.room.leave()
    await until('waiting message', () => host.waiting === 1)
    const pausedCount = host.frames.length
    await delay(220)
    assert.equal(host.frames.length, pausedCount, 'no simulation frames while waiting')
    const next = await connect(client().joinById(host.room.roomId))
    const [fresh] = await until('a fresh match after rejoining', () =>
      paired(host, next, f => f.round > start.round))
    assert.equal(fresh.score, 0)
    assert.equal(fresh.skillCd, 0)
  })
