import { Room, Server, type Client } from '@colyseus/core'
import { WebSocketTransport } from '@colyseus/ws-transport'
import express from 'express'
import { Train } from './train.ts'

class Subway extends Room {
  private game = new Train()
  maxClients = 2
  maxMessagesPerSecond = 70

  async onCreate() {
    if (this.roomName === 'friends') await this.setPrivate(true)
    this.onMessage('move', (client, axes) => this.game.input(client.sessionId, axes))
    this.onMessage('action', (client, key) => this.game.act(client.sessionId, key))
    this.onMessage('again', client => this.game.replay(client.sessionId))
    this.setSimulationInterval(ms => {
      // Private invitations don't consume the host's match time.
      if (this.roomName === 'friends' && this.clients.length < 2) return
      this.game.step(Math.min(ms / 1000, .25))
      for (const client of this.clients) client.send('frame', this.game.frame(client.sessionId))
    }, 50)
  }
  onJoin(client: Client) { this.game.enter(client.sessionId) }
  onLeave(client: Client) {
    this.game.leave(client.sessionId)
    if (this.roomName === 'friends') this.broadcast('waiting')
  }
}

export function makeServer(dev: boolean) {
  const server = new Server({
    greet: false,
    transport: new WebSocketTransport(),
    express: async app => {
      app.get('/health', (_, res) => res.json({ready:true}))
      if (dev) {
        const { createServer } = await import('vite')
        const vite = await createServer({ server: { middlewareMode:true, hmr:false }, appType:'spa' })
        app.use(vite.middlewares)
      } else {
        app.use(express.static('dist'))
      }
    }
  })
  server.define('train', Subway)
  server.define('friends', Subway)

  return server
}
