// A short-lived, invitation-only origin for testing the built game with friends.
// This server never routes traffic to the development server or repository.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { once } from 'node:events'

if (!existsSync('dist/index.html')) throw new Error('Run npm run build first')
const binary = process.env.CLOUDFLARED || (existsSync('.local/cloudflared.exe') ? '.local/cloudflared.exe' : 'cloudflared')
const key = randomBytes(16).toString('hex')
const useSSH = process.argv.includes('--preview')
const maxTime = 4 * 60 * 60 * 1000
const authenticated = req => req.headers.cookie?.split(/;\s*/).includes('hov_pass='+key)
const { makeServer } = await import('./game.ts')
const instance = makeServer(false)
const game = await instance.serverless()
const gate = createServer((req,res) => {
  const url = new URL(req.url || '/', 'http://localhost')
  if (url.pathname==='/' && url.searchParams.get('ticket')===key) {
    res.setHeader('Set-Cookie','hov_pass='+key+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=14400')
  } else if (!authenticated(req)) {
    res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8'})
    res.end('친구에게 받은 초대 링크로 접속해 주세요.')
    return
  }
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  if(url.pathname==='/') res.setHeader('Cache-Control','private, no-store')
  if (!['GET','HEAD','POST','OPTIONS'].includes(req.method) ||
      (req.method==='POST' && !url.pathname.startsWith('/matchmake/'))) {
    res.writeHead(405).end()
    return
  }
  game.emit('request',req,res)
})
gate.on('upgrade',(req,socket,head) => {
  if(!authenticated(req) || ![local,publicURL && new URL(publicURL).origin].includes(req.headers.origin)) {
    socket.destroy()
    return
  }
  game.emit('upgrade',req,socket,head)
})
gate.listen(0,'127.0.0.1')
await once(gate,'listening')
game.emit('listening')
const local = 'http://127.0.0.1:'+gate.address().port
mkdirSync('.local',{recursive:true})
// Published ed25519 host key from https://tunnl.gg/docs. No personal SSH
// agent, login keys, local configuration or persistent host store are used.
if (useSSH) writeFileSync('.local/preview-host','proxy.tunnl.gg ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIN3HFkIcqgWI6Sa1E31KiUbcfcrX/5MZl4LnaQnUYL8K\n')
const options = ['-F','none','-n','-T','-o','BatchMode=yes','-o','IdentityAgent=none','-o','IdentitiesOnly=yes',
  '-o','IdentityFile=none','-o','PubkeyAuthentication=no','-o','StrictHostKeyChecking=yes',
  '-o','UserKnownHostsFile=.local/preview-host','-o','HostKeyAlgorithms=ssh-ed25519','-o','ExitOnForwardFailure=yes',
  '-o','ServerAliveInterval=25','-o','ConnectTimeout=12','-R','80:127.0.0.1:'+gate.address().port,'guest@proxy.tunnl.gg','output=json']
const tunnel = spawn(useSSH?'ssh':binary,useSSH?options:['tunnel','--no-autoupdate','--url',local],{windowsHide:true,stdio:['ignore','pipe','pipe']})
const ends = new Date(Date.now()+maxTime)
let publicURL=''
const localLink=local+'/?ticket='+key+'&ride=1'
console.log('이 PC 전용  '+localLink)
function log(data) {
  const text=String(data)
  const found=text.match(/https:\/\/[a-z0-9-]+\.(?:trycloudflare\.com|tunnl\.gg)\b/i)
  if (found && !publicURL) {
    publicURL = found[0]+'/?ticket='+key
  }
  if (publicURL && (useSSH && found || /registered tunnel connection/i.test(text))) {
    const link = publicURL+'&ride=1'
    console.log('친구와 함께 열 링크  '+link+'\n메뉴  '+publicURL+'\n종료 시각  '+ends.toLocaleString('ko-KR'))
    writeFileSync('.local/invite.json',JSON.stringify({link,localLink,menu:publicURL,expires:ends,pid:process.pid}))
  }
  if (!publicURL || /ERR|error|registered tunnel connection/i.test(text))console.error(text.trim().slice(0,500))
}
tunnel.stderr.on('data',log)
tunnel.stdout.on('data',log)
tunnel.on('error',e=>{ console.error(e.message); process.exit(1) })
tunnel.on('exit',code=>process.exit(code??1))
function end(){
  tunnel.kill()
  gate.close()
  setTimeout(()=>process.exit(),1200).unref()
}
process.on('SIGINT',end)
process.on('SIGTERM',end)
process.on('exit',()=>{ if(!tunnel.killed)tunnel.kill() })
setTimeout(end,maxTime)
