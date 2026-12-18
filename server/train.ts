import { Match, type Role, type SeatRole } from '../src/simulation.ts'
const other = (role: Role): Role => role === 'hero' ? 'villain' : 'hero'

// Human seat ownership stays on the server. A snapshot has only the viewer's identity.
export class Train {
  private seats = new Map<string, SeatRole>()
  private votes = new Set<string>()
  private match = new Match()
  private round = 0

  readonly capacity:number
  constructor(capacity=2){this.capacity=capacity}

  enter(id: string) {
    if (this.seats.size >= this.capacity || this.seats.has(id)) return false
    if(this.capacity===3){
      const available=(['hero','villain','partner'] as SeatRole[]).filter(r=>![...this.seats.values()].includes(r))
      this.seats.set(id,available[Math.floor(Math.random()*available.length)])
      this.start()
      return true
    }
    const taken = this.seats.values().next().value
    this.seats.set(id, taken ? other(taken as Role) : Math.random() < .5 ? 'hero' : 'villain')
    this.start()
    return true
  }

  leave(id: string) {
    const role = this.seats.get(id)
    if (!role) return
    this.seats.delete(id)
    this.votes.clear()
    this.match.setBot(role, true)
  }

  private start() {
    this.round++
    this.match = new Match(this.capacity===3)
    this.votes.clear()
    const [first] = this.seats.values()
    if (this.capacity===2&&this.seats.size === 1) this.match.setBot(other(first as Role), true)
  }

  replay(id: string) {
    if (!this.seats.has(id) || !this.frame(id).winner) return
    this.votes.add(id)
    if (this.votes.size === this.seats.size) {
      for (const [key, role] of this.seats) this.seats.set(key,this.capacity===3?({hero:'villain',villain:'partner',partner:'hero'} as const)[role]:other(role as Role))
      this.start()
    }
  }

  input(id: string, axes: unknown) {
    const role = this.seats.get(id)
    if (role && Array.isArray(axes) && axes.length === 2)
      this.match.input(role, axes[0], axes[1])
  }

  act(id: string, key: unknown) {
    const role = this.seats.get(id)
    if (role && (key === 'attack' || key === 'skill' || key === 'blend')) this.match.act(role,key)
  }

  step(dt: number) { this.match.tick(dt) }
  frame(id: string) {
    const role = this.seats.get(id)
    if (!role) throw new Error('No such passenger')
    return { ...this.match.view(role), round: this.round, humans: this.seats.size, voted: this.votes.has(id), votes: this.votes.size }
  }
}
