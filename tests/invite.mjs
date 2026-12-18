import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const invite = JSON.parse(readFileSync('.local/invite.json','utf8'))
const link=process.env.LOCAL_TEST ? invite.localLink : invite.link
const menu=link.replace('&ride=1','')
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
let bad=[]
async function guest(isMobile=false) {
  const p=await browser.newPage({viewport:isMobile?{width:390,height:844}:{width:960,height:600},isMobile,hasTouch:isMobile})
  p.setDefaultTimeout(60000)
  p.on('pageerror',e=>bad.push(e.message))
  p.on('console',m=>{if(['warning','error'].includes(m.type())&&!m.text().includes('ReadPixels'))console.log(m.type(),m.text().slice(0,300))})
  p.on('requestfailed',r=>console.log(r.url().split('?')[0],r.failure()))
  p.on('websocket',ws=>{console.log('game socket opened', new URL(ws.url()).host);ws.on('socketerror',console.error)})
  return p
}
async function visit(p,url){
  const res=await p.goto(url,{waitUntil:'domcontentloaded',timeout:35000})
  console.log('Game page',res.status(),await p.title())
  assert.equal(res.status(),200)
  if(!await p.locator('#play').count()){
    await p.waitForTimeout(2000)
    console.log('Preview landing:',(await p.locator('body').innerText()).slice(0,64))
    const visitButton=p.getByRole('button',{name:/visit site|go to site|continue|visit website|open site/i}).first()
    if(await visitButton.count()){
      console.log('Preview confirmation button:',await visitButton.first().textContent())
      await visitButton.click()
    }
    else throw Error('Unrecognized preview page')
    await p.waitForSelector('#play',{state:'attached'})
  }
  await p.waitForFunction(()=>typeof document.getElementById('friend')?.onclick==='function')
}
try{
  if(!process.env.PRIVATE_ONLY){
  const a=await guest(),b=await guest(true)
  await Promise.all([visit(a,link),visit(b,link)])
  for(const p of [a,b]) {
    await p.waitForSelector('#connection.live,#error')
    assert.ok(!await p.locator('#error').count(),'Unexpected server message: '+(await p.locator('body').innerText()).slice(-160))
  }
  const roles=await Promise.all([a,b].map(p=>p.getAttribute('#play','data-role')))
  assert.deepEqual(roles.slice().sort(),['hero','villain'])
  const v=roles[0]==='villain'?a:b
  await v.click('#skill')
  for(const p of [a,b])await p.waitForFunction(()=>document.querySelector('#points').textContent==='1 / 3')
  console.log('PASS automatic matchmaking and score',roles)
  await Promise.all([a,b].map(p=>p.close()))
  }
  const host=await guest(), friend=await guest()
  await visit(host,menu)
  await host.click('#friend')
  await host.waitForSelector('#url,#error')
  assert.ok(!await host.locator('#error').count(),await host.locator('body').innerText())
  const roomLink=await host.inputValue('#url')
  assert.ok(roomLink.includes('ticket=')&&roomLink.includes('room='))
  await visit(friend,roomLink)
  for(const p of [host,friend])await p.waitForSelector('#connection.live')
  assert.deepEqual(bad,[])
  console.log('PASS private invitation with access key')
} finally{await browser.close()}
