export type Role = 'hero' | 'villain'
export const actions = ['idle','walk','phone','flute','punch','strike','hurt','sit','cheer','lose'] as const
type Action = typeof actions[number]
type Point = { x: number, z: number }
export type Passenger = Point & { id: number, style: number, yaw: number, action: Action, progress: number }
type Notice = { id: number, text: string, kind: 'notice' | 'hit' | 'miss' | 'score' | 'info' }
export type Snapshot = {
  time: number, remaining: number, doors: number, score: number, goal: number,
  role: Role, self: number, hp: number, complaints: number, attackCd: number, skillCd: number,
  target: number | null, actors: Passenger[], events: Notice[], winner: Role | null, reason: string
}

const ROUND = 90
export const WALK_SPEED = 3.15
export type SeatRole=Role|'partner'
const team=(seat:SeatRole):Role=>seat==='hero'?'hero':'villain'
const REACH = 1.35
const EPS = 1e-8
const roles = ['hero', 'villain'] as const
const opposite = (role: SeatRole) => role === 'hero' ? 'villain' : 'hero'
const random = (min: number, max: number) => min + Math.random() * (max - min)
const choose = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)]
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const bound = (n: number, limit: number) => Math.max(-limit, Math.min(limit, n))
const area = (z: number) => z > 2.45 ? '왼쪽' : z < -2.45 ? '오른쪽' : '가운데'
const waypoint = (): Point => ({ x: random(-.91, .99), z: random(-7, 7) })

function shuffled<T>(arr: T[]) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

class Actor {
  id = 0
  style = 0
  x = 0
  z = 0
  yaw = random(-Math.PI, Math.PI)
  phase = Math.random()
  action: Action = 'idle'
  started = 0
  duration = 0
  seat = false
  destination: Point | null = null
  decideAt = random(.5, 4.5)
  pace = random(.65, 1.25)

  pose(action: Action, time: number, duration = 0) {
    this.action = action
    this.started = time
    this.duration = duration
  }

  move(x: number, z: number, speed: number, dt: number, time: number) {
    const size = Math.hypot(x, z)
    if (size < .001) {
      if (this.action === 'walk') this.pose('idle', time)
      return
    }
    if (this.action !== 'walk') this.pose('walk', time)
    this.yaw = Math.atan2(x, z)
    this.x = bound(this.x + x / size * speed * dt, 1.16)
    this.z = bound(this.z + z / size * speed * dt, 7.4)
  }

  publicView(time: number): Passenger {
    const { id, style, x, z, yaw, action } = this
    const elapsed = time - this.started
    const progress = this.duration ? Math.min(1, elapsed / this.duration) : (time + this.phase) % 1
    // Whitelist visible fields. Movement goals, bot state and role never leave the server.
    return { id, style, x, z, yaw, action, progress }
  }
}

class Player {
  actor = new Actor()
  hp = 2
  complaints = 0
  attackAt = 0
  skillAt = 0
  safeUntil = 0
  dx = 0
  dz = 0
  notices: Notice[] = []
  serial = 0
  hintAt = Infinity
  bot = false
  thinkAt = 0
  playAt = random(5, 9)
  watch: Actor | null = null
  forgetAt = 0
  reactAt = 0
  lastReport = ''
  reportUntil = 0
  cleared = new Set<number>()
}

export class Match {
  private time = 0
  private score = 0
  private winner: Role | null = null
  private reason = ''
  private players = { hero: new Player(), villain: new Player(), partner:new Player() }
  private actors: Actor[]
  private crowd: Actor[]
  private nextFlute = random(1.7, 3)
  private trail: { time: number, z: number, partner:number }[] = []
  private roles:readonly SeatRole[]
  private goal:number

  constructor(trio=false) {
    this.roles=trio?['hero','villain','partner']:roles
    this.goal=trio?5:3
    const h = this.players.hero.actor
    const v = this.players.villain.actor
    h.style = Math.floor(random(1, 7))
    v.style = 0
    const styles = shuffled([0, 0, h.style, 7, 8, 9, ...shuffled([1,2,3,4,5,6]).slice(0, 2)])
    const standing = styles.map(style => Object.assign(new Actor(), { style }))
    if(trio)standing[0]=this.players.partner.actor
    shuffled([h, v, ...standing]).forEach((a, i) => {
      a.x = (i % 2 ? .68 : -.68) + random(-.18, .18)
      a.z = (Math.floor(i / 2) - 2) * 3 + random(-.65, .65)
    })
    const seats = shuffled([-6.9,-6.12,-5.34,-1.6,-.8,0,.8,1.6,5.34,6.12,6.9]).slice(0, 4)
    this.crowd = [...standing.filter(a=>a!==this.players.partner.actor), ...seats.map(z => {
      const a = new Actor()
      Object.assign(a, { seat: true, x: -1.78, z, yaw: Math.PI / 2, style: Math.floor(random(1, 10)) })
      a.pose('sit', 0)
      return a
    })]
    this.actors = shuffled([h, v, ...(trio?[this.players.partner.actor]:[]), ...this.crowd])
    this.actors.forEach((a, i) => { a.id = i + 1 })
    this.trail.push({ time: 0, z: v.z, partner:this.players.partner.actor.z })
    this.notify('열차가 출발합니다', 'notice')
  }

  private notify(text: string, kind: Notice['kind'], only?: SeatRole) {
    for (const role of this.roles) {
      if (only && only !== role) continue
      const p = this.players[role]
      p.notices.push({ id: ++p.serial, text, kind })
      if (p.notices.length > 4) p.notices.shift()
    }
  }

  private finish(winner: Role, reason: string) {
    this.winner = winner
    this.reason = reason
    for(const r of this.roles)this.players[r].actor.pose(team(r)===winner?'cheer':'lose',this.time)
    this.notify(reason, 'notice')
  }

  setBot(role: SeatRole, enabled: boolean) {
    const p = this.players[role]
    p.bot = enabled
    p.dx = p.dz = 0
    p.thinkAt = this.time + random(.4, 1)
    p.watch = null
  }

  input(role: SeatRole, dx: number, dz: number) {
    if (this.winner || !Number.isFinite(dx) || !Number.isFinite(dz)) return
    const p = this.players[role]
    p.dx = bound(dx, 10)
    p.dz = bound(dz, 10)
    if (Math.hypot(dx, dz) > .001 && ['phone', 'flute'].includes(p.actor.action)) {
      if (p.actor.action === 'flute') this.notify('이동으로 단소 시비 중단', 'info', role)
      p.actor.pose('idle', this.time)
    }
  }

  private nearest(actor: Actor): Actor | null {
    let nearest: Actor | null = null
    let best = REACH
    for (const other of this.actors) {
      if (other === actor) continue
      const {villain,partner}=this.players
      if((actor===villain.actor&&other===partner.actor)||(actor===partner.actor&&other===villain.actor))continue
      const d = distance(actor, other)
      if (d <= best) {
        best = d
        nearest = other
      }
    }
    return nearest
  }

  act(role: SeatRole, action: 'attack' | 'skill' | 'blend') {
    const p = this.players[role]
    const a = p.actor
    if (this.winner || a.duration) return
    if (action === 'blend') {
      p.dx = p.dz = 0
      a.pose(a.action === 'phone' ? 'idle' : 'phone', this.time)
    } else if (action === 'skill' && p.skillAt <= this.time + EPS) {
      if (role !== 'hero') {
        p.dx = p.dz = 0
        a.yaw = a.z > 0 ? 2.25 : .89
        a.pose('flute', this.time, 3)
        p.skillAt = this.time + 12
        p.hintAt = this.time + 1.2
      } else {
        p.skillAt = this.time + 10
        const first=this.trail[0]
        const dz = this.roles.length===3&&Math.abs(first.partner-a.z)<Math.abs(first.z-a.z)?first.partner-a.z:first.z-a.z
        const where = Math.abs(dz) < 1.6 ? '근처' : dz > 0 ? '왼쪽' : '오른쪽'
        this.notify('목격담 · 1초 전 빌런은 ' + where + '에 있었어요', 'info', role)
      }
    } else if (action === 'attack' && p.attackAt <= this.time + EPS) {
      this.attack(role)
    }
  }

  private attack(role: SeatRole) {
    const p = this.players[role]
    const a = p.actor
    const target = this.nearest(a)
    a.pose(role === 'hero' ? 'punch' : 'strike', this.time, .42)
    p.attackAt = this.time + 1.6
    if (!target) {
      this.notify('공격 범위에 아무도 없어요', 'info', role)
      return
    }
    a.yaw = Math.atan2(target.x - a.x, target.z - a.z)
    const enemy = role==='hero'&&target===this.players.partner.actor?this.players.partner:this.players[opposite(role)]
    if (target !== enemy.actor) {
      p.complaints++
      p.cleared.add(target.id)
      p.attackAt = this.time + 4
      target.pose('hurt', this.time, .55)
      this.notify('승객 오인 공격 · 민원 ' + p.complaints + '/2', 'miss', role)
      if (p.complaints >= 2) this.finish(opposite(role), '승객 민원 2회 누적')
      return
    }
    if (enemy.safeUntil > this.time + EPS) return
    enemy.safeUntil = this.time + 1.2
    enemy.hp--
    if(role==='hero'&&this.roles.length===3){
      for(const ally of [this.players.villain,this.players.partner]){ally.hp=enemy.hp;ally.safeUntil=enemy.safeUntil}
      this.notify('팀 체력이 줄었어요!', 'hit', 'partner')
    }
    target.pose('hurt', this.time, .55)
    this.notify('상대에게 명중!', 'hit', role)
    this.notify('공격을 받았어요!', 'hit', opposite(role))
    // A visible attack is evidence even for a bot. It only remembers briefly.
    if (enemy.bot) this.watch(enemy, a, 4.5)
    if (p.bot) p.forgetAt = this.time + 3
    if (enemy.hp === 0) this.finish(team(role), '상대에게 두 번 명중')
  }

  tick(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0 || this.winner) return
    const end = Math.min(ROUND, this.time + dt)
    while (this.time + EPS < end && !this.winner) {
      const step = Math.min(.05, end - this.time)
      const before = this.time
      this.time += step
      if (this.time + EPS >= ROUND) {
        this.time = ROUND
        this.finish('hero', '90초 동안 열차 수호 성공')
        break
      }
      for (const stop of [30, 60]) {
        if (before + EPS < stop && this.time + EPS >= stop) this.notify('정차 중 · 출입문이 열립니다', 'notice')
      }
      this.updateCrowd(step)
      for (const role of this.roles) {
        this.updatePlayer(role, step)
        if (this.winner) break
      }
      this.trail.push({ time: this.time, z: this.players.villain.actor.z, partner:this.players.partner.actor.z })
      while (this.trail.length > 1 && this.trail[1].time <= this.time - 1 + EPS) this.trail.shift()
    }
  }

  private updatePlayer(role: SeatRole, dt: number) {
    const p = this.players[role]
    const a = p.actor
    if (a.action === 'flute' && this.time + EPS >= p.hintAt) {
      this.players.hero.lastReport = area(a.z)
      this.players.hero.reportUntil = this.time + 1.8
      this.notify(area(a.z) + '에서 단소 시비 발생!', 'notice', 'hero')
      p.hintAt = Infinity
    }
    if (a.duration && this.time + EPS >= a.started + a.duration) {
      if (a.action === 'flute') {
        this.score++
        this.notify('단소 시비 성공 · 소동 ' + this.score + '/' + this.goal, 'score')
        if (this.score === this.goal) return this.finish('villain', '소동 '+this.goal+'회 성공')
      }
      a.pose('idle', this.time)
    }
    if (p.bot && this.time >= p.thinkAt && !a.duration) this.think(role)
    const speed = p.bot ? 2.15 : WALK_SPEED * Math.min(1, Math.hypot(p.dx, p.dz))
    if (!a.duration && !this.winner) a.move(p.dx, p.dz, speed, dt, this.time)
  }

  private updateCrowd(dt: number) {
    if (this.time >= this.nextFlute) {
      const options = this.crowd.filter(a => a.style === 0 && !a.seat && !a.duration)
      if (options.length) {
        const decoy = choose(options)
        decoy.yaw = decoy.z > 0 ? 2.25 : .89
        decoy.pose('flute', this.time, 3)
      }
      this.nextFlute = this.time + random(4.5, 7.8)
    }
    for (const a of this.crowd) {
      if (a.duration) {
        if (this.time < a.started + a.duration) continue
        a.pose(a.seat ? 'sit' : 'idle', this.time)
        a.destination = null
        a.decideAt = this.time + random(.5, 2.5)
      }
      if (a.seat) continue
      if (this.time >= a.decideAt) {
        a.destination = Math.random() < .63 ? waypoint() : null
        a.pose(a.destination ? 'walk' : 'phone', this.time)
        a.decideAt = this.time + random(2, 6)
      }
      const dest = a.destination
      if (dest) {
        if (distance(a, dest) < .09) {
          a.destination = null
          a.pose('idle', this.time)
        } else a.move(dest.x - a.x, dest.z - a.z, a.pace, dt, this.time)
      }
      // Yield to players and keep a usable lane along the seats.
      for (const b of this.actors) {
        if (a === b || b.seat) continue
        const d = distance(a, b)
        if (d >= .66) continue
        const push = Math.min(.66 - d, 1.6 * dt) / Math.max(d, .001)
        a.x = bound(a.x + (a.x - b.x) * push, .96)
        a.z = bound(a.z + (a.z - b.z) * push, 7.4)
      }
    }
  }

  private watch(p: Player, actor: Actor, seconds: number) {
    p.watch = actor
    p.forgetAt = this.time + seconds
    p.reactAt = this.time + random(.8, 1.55)
  }

  private think(role: SeatRole) {
    const p = this.players[role]
    const a = p.actor
    p.thinkAt = this.time + random(.22, .4)
    if (p.watch && (p.forgetAt <= this.time || p.cleared.has(p.watch.id))) p.watch = null
    // Decide only from public animations in sight. A decoy can fool the hero.
    if (role === 'hero' && !p.watch) {
      const performers = this.actors.filter(b => b.action === 'flute' && !p.cleared.has(b.id)
        && distance(a, b) < 6.5 && (
          (this.time < p.reportUntil && area(b.z) === p.lastReport)
          || (p.complaints === 0 && b.style === 0 && this.time - b.started > 1.6)
        ))
      if (performers.length) this.watch(p, choose(performers), random(2.2, 3.8))
    }
    if (p.watch && this.time >= p.reactAt) {
      const b = p.watch
      if (distance(a, b) < 1.18 && this.nearest(a) === b) {
        this.input(role, 0, 0)
        this.act(role, 'attack')
      } else this.input(role, b.x - a.x, b.z - a.z)
      return
    }
    if (role === 'villain' && this.time >= p.playAt && this.time >= p.skillAt) {
      this.act(role, 'skill')
      p.playAt = this.time + random(14, 20)
      a.destination = null
      return
    }
    if (!a.destination || distance(a, a.destination) < .7) {
      a.destination = { x: random(-1, 1), z: (a.z > 0 ? -1 : 1) * random(3, 7) }
      if (Math.random() < .45) {
        this.act(role, 'blend')
        p.thinkAt = this.time + random(1, 2.4)
        return
      }
    }
    this.input(role, a.destination.x - a.x, a.destination.z - a.z)
  }

  view(role: SeatRole): Snapshot {
    const p = this.players[role]
    const phase = this.time % 30
    const doors = this.time < 30 ? 0 : Math.max(0, Math.min(1, phase / .8, (5 - phase) / .8))
    return {
      time: this.time, remaining: ROUND - this.time, doors, score: this.score, goal: this.goal,
      role:team(role), self: p.actor.id, hp: p.hp, complaints: p.complaints,
      attackCd: Math.max(0, p.attackAt - this.time), skillCd: Math.max(0, p.skillAt - this.time),
      target: this.nearest(p.actor)?.id ?? null, actors: this.actors.map(a => a.publicView(this.time)),
      events: p.notices.map(e => ({ ...e })), winner: this.winner, reason: this.reason
    }
  }
}
