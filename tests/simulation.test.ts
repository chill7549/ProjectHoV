import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Match, type Role, type Snapshot } from '../src/simulation.ts'

function self(view: Snapshot) {
  return view.actors.find(a => a.id === view.self)!
}

// Drive through the same public input and nearest-target rules as a client.
function approach(game: Match, role: Role, id: number, anyCivilian = false) {
  const enemy = game.view(role === 'hero' ? 'villain' : 'hero').self
  for (let i = 0; i < 300; i++) {
    const state = game.view(role)
    const me = self(state)
    const other = state.actors.find(a => a.id === id)!
    if (state.target === id || (anyCivilian && state.target !== null && state.target !== enemy)) {
      game.input(role, 0, 0)
      return
    }
    game.input(role, other.x - me.x, other.z - me.z)
    game.tick(.05)
  }
  assert.fail('Unable to reach target')
}

test('both clients see the same anonymous crowd with lookalikes and fixed seats', () => {
  const game = new Match()
  const h = game.view('hero')
  const v = game.view('villain')
  assert.notEqual(h.self, v.self)
  assert.deepEqual(h.actors, v.actors)
  assert.equal(new Set(h.actors.map(a => a.id)).size, h.actors.length)
  assert.ok(h.actors.length >= 12)
  for (const a of h.actors) {
    assert.deepEqual(Object.keys(a).sort(), ['action','id','progress','style','x','yaw','z'])
  }
  for (const view of [h, v]) {
    assert.ok(view.actors.some(a => a.id !== view.self && a.style === self(view).style))
  }
  const seats = h.actors.filter(a => a.action === 'sit')
  assert.equal(seats.length, 4)
  for (const style of [7,8,9]) {
    assert.ok(h.actors.some(a => a.id !== h.self && a.id !== v.self && a.action !== 'sit' && a.style === style))
  }
  game.tick(12)
  for (const seat of seats) {
    const a = game.view('hero').actors.find(a => a.id === seat.id)!
    assert.equal(a.x, -1.78)
    assert.equal(a.z, seat.z)
    assert.equal(a.yaw, Math.PI / 2)
  }
})

test('malformed input cannot poison movement and phone disguise cancels on motion', () => {
  const game = new Match()
  game.act('hero', 'blend')
  assert.equal(self(game.view('hero')).action, 'phone')
  game.input('hero', NaN, Infinity)
  game.tick(.1)
  const a = self(game.view('hero'))
  game.input('hero', a.x > 0 ? -500 : 500, a.z > 0 ? -500 : 500)
  game.tick(.1)
  const b = self(game.view('hero'))
  assert.equal(b.action, 'walk')
  const moved = Math.hypot(a.x - b.x, a.z - b.z)
  assert.ok(moved > .1 && moved < .4)
  game.tick(8)
  const c = self(game.view('hero'))
  assert.equal(Math.abs(c.x), 1.16)
  assert.equal(Math.abs(c.z), 7.4)
})

test('a gentle stick movement or Shift lets players match the walking crowd', () => {
  const game = new Match()
  const start = self(game.view('hero')).z
  game.input('hero', 0, start > 0 ? -.33 : .33)
  game.tick(1)
  const moved = Math.abs(self(game.view('hero')).z - start)
  assert.ok(moved > .9 && moved < 1.25)
})

test('looping animation phase does not reveal the instant a player entered disguise', () => {
  const game = new Match()
  const initial = self(game.view('hero')).progress
  game.tick(.375)
  game.act('hero', 'blend')
  const phase = self(game.view('hero')).progress
  assert.ok(Math.abs(phase - ((initial + .375) % 1)) < .0001)
})

test('a flute is public, hints are delayed and movement forfeits the score', () => {
  const game = new Match()
  const villain = game.view('villain').self
  const initial = game.view('hero').events
  game.act('villain', 'skill')
  game.tick(1)
  assert.deepEqual(game.view('hero').events, initial)
  game.tick(.5)
  const h = game.view('hero')
  const player = h.actors.find(a => a.id === villain)!
  assert.equal(player.action, 'flute')
  assert.ok(Math.abs(player.progress - .5) < .001)
  assert.ok(h.events.length > initial.length)
  game.input('villain', 1, 0)
  game.tick(.1)
  game.input('villain', 0, 0)
  game.act('villain', 'skill')
  game.tick(3)
  assert.equal(game.view('hero').score, 0)
  assert.ok(game.view('villain').skillCd > 7)
})

test('hero deduction gives private, directional information and respects cooldown', () => {
  const game = new Match()
  game.input('hero', 0, 1)
  game.input('villain', 0, -1)
  game.tick(7)
  const before = game.view('villain')
  game.act('hero', 'skill')
  const h = game.view('hero')
  assert.match(h.events.at(-1)!.text, /오른쪽/)
  assert.equal(h.skillCd, 10)
  game.act('hero', 'skill')
  assert.deepEqual(game.view('hero').events, h.events)
  assert.deepEqual(game.view('villain').events, before.events)
  game.act('villain', 'skill')
  game.tick(3)
  const events = game.view('villain').events
  // Public event numbering must not leak a private deduction or hint.
  assert.equal(events.at(-1)!.id, before.events.at(-1)!.id + 1)
})

test('reports use the previous location even after a quick change of direction', () => {
  const game = new Match()
  game.input('hero', 0, 1)
  game.input('villain', 0, 1)
  game.tick(6)
  game.input('hero', 0, 0)
  game.input('villain', 0, -1)
  game.tick(.95)
  game.act('hero', 'skill')
  assert.match(game.view('hero').events.at(-1)!.text, /근처/)
})

test('standing passengers also perform decoy gestures without scoring', () => {
  const game = new Match()
  game.tick(3.1)
  const h = game.view('hero')
  const decoy = h.actors.find(a => a.action === 'flute')
  assert.ok(decoy)
  assert.notEqual(decoy.id, game.view('villain').self)
  game.tick(4)
  assert.equal(game.view('hero').score, 0)
})

test('only three completed performances end the round and final state is frozen', () => {
  const game = new Match()
  for (let i = 1; i <= 3; i++) {
    game.act('villain', 'skill')
    game.tick(2.99)
    assert.equal(game.view('hero').score, i - 1)
    game.tick(.01)
    assert.equal(game.view('hero').score, i)
    if (i < 3) game.tick(9)
  }
  const end = game.view('hero')
  assert.equal(end.winner, 'villain')
  game.input('hero', 1, 1)
  game.act('hero', 'attack')
  game.tick(90)
  assert.deepEqual(game.view('hero'), end)
})

for (const attacker of ['hero', 'villain'] as const) {
  const defender = attacker === 'hero' ? 'villain' : 'hero'
  test(attacker + ' can win in two hits but cannot chain attacks instantly', () => {
    const game = new Match()
    const id = game.view(defender).self
    approach(game, attacker, id)
    if (defender === 'villain') game.act('villain', 'skill')
    game.act(attacker, 'attack')
    assert.equal(self(game.view(attacker)).action, attacker === 'hero' ? 'punch' : 'strike')
    assert.equal(self(game.view(defender)).action, 'hurt')
    game.act(attacker, 'attack')
    assert.equal(game.view(defender).hp, 1)
    assert.equal(game.view(attacker).hp, 2)
    game.tick(3)
    assert.equal(game.view('hero').score, 0)
    approach(game, attacker, id)
    game.act(attacker, 'attack')
    assert.equal(game.view(defender).winner, attacker)
    assert.equal(self(game.view(attacker)).action, 'cheer')
    assert.equal(self(game.view(defender)).action, 'lose')
    assert.deepEqual(game.view(attacker).actors, game.view(defender).actors)
  })

  test(attacker + ' is locked out for four seconds and loses on a second civilian hit', () => {
    const game = new Match()
    const seats = game.view(attacker).actors.filter(a => a.action === 'sit')
    const opponent = self(game.view(defender))
    const seat = seats.sort((a,b) => Math.abs(b.z - opponent.z) - Math.abs(a.z - opponent.z))[0]
    approach(game, attacker, seat.id, true)
    game.act(attacker, 'attack')
    assert.ok(Math.abs(game.view(attacker).attackCd - 4) < .0001)
    game.tick(3.99)
    game.act(attacker, 'attack')
    assert.equal(game.view(attacker).complaints, 1)
    assert.equal(game.view(defender).complaints, 0)
    game.tick(.01)
    approach(game, attacker, seat.id, true)
    game.act(attacker, 'attack')
    assert.equal(game.view(attacker).winner, defender)
  })
}

test('the doors open twice before the 90-second timeout, with a bounded event log', () => {
  const game = new Match()
  for (let i = 0; i < 2; i++) {
    game.tick(i === 0 ? 29 : 23)
    assert.equal(game.view('hero').doors, 0)
    game.tick(2)
    assert.equal(game.view('hero').doors, 1)
    game.tick(5)
    assert.equal(game.view('hero').doors, 0)
  }
  game.tick(30)
  const v = game.view('villain')
  assert.equal(v.winner, 'hero')
  assert.equal(v.remaining, 0)
  assert.equal(v.time, 90)
  assert.ok(v.events.length <= 4)
  assert.ok(v.events.every((e,i) => !i || v.events[i-1].id < e.id))
})

test('a solo villain bot moves and performs without human input', () => {
  const game = new Match()
  game.setBot('villain', true)
  game.tick(90)
  assert.equal(game.view('hero').winner, 'villain')
  assert.equal(game.view('hero').score, 3)
})

test('the hero bot does not automatically lose to silent bystanders', () => {
  const game = new Match()
  game.setBot('hero', true)
  game.tick(90)
  assert.equal(game.view('hero').winner, 'hero')
  assert.equal(game.view('villain').hp, 2)
})
