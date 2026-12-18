import { makeServer } from './game.ts'
const port = Number(process.env.PORT || 2567)
const host = process.env.HOST || '127.0.0.1'
const server = makeServer(process.argv.includes('--dev'))
await server.listen(port, host)
console.log('Project HoV   http://' + host + ':' + port)
