import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = process.env.GAME_URL || 'http://127.0.0.1:2567/'
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader','--use-angle=swiftshader']
})
const errors = []
const watch = page => {
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', e => {if(e.type()==='error') errors.push(e.text())})
  page.setDefaultTimeout(26000)
  return page
}
const see = async(page, selector) => page.locator(selector).waitFor({state:'visible'})
const read = (page,selector) => page.locator(selector).textContent()

try {
  const desktop=watch(await browser.newPage({viewport:{width:1120,height:720}}))
  await desktop.goto(url)
  await desktop.click('#how')
  await desktop.click('#ok')
  await desktop.click('#audio')
  assert.equal(await desktop.getAttribute('#audio','aria-label'),'소리 켜기')
  await desktop.click('#audio')
  await desktop.click('#practice')
  await desktop.click('#hero')
  await see(desktop,'#play[data-role=hero] canvas')
  await desktop.keyboard.press('q')
  await see(desktop,'.you.camouflage')
  await desktop.keyboard.down('d')
  await desktop.waitForTimeout(480)
  await desktop.keyboard.up('d')
  await see(desktop,'.you:not(.camouflage)')
  await desktop.keyboard.press('e')
  await see(desktop,'#skill.lock')
  await desktop.keyboard.press('Space')
  await see(desktop,'#attack.lock')
  await desktop.click('#exit')
  await desktop.click('#homeBtn')
  await see(desktop,'#home')
  console.log('PASS practice, help, audio, movement, disguise, skill, attack, exit')

  await desktop.click('#friend')
  await see(desktop,'#url')
  const link=await desktop.inputValue('#url')
  assert.ok(link.includes('?room='))
  const phone=watch(await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}))
  await phone.goto(link)
  for(const page of [desktop,phone])await see(page,'#connection.live')
  const roles=await Promise.all([desktop,phone].map(p=>p.getAttribute('#play','data-role')))
  assert.deepEqual([...roles].sort(),['hero','villain'])
  console.log('PASS invitation, distinct roles on desktop and touch viewport')
  await phone.tap('#blend')
  await see(phone,'.you.camouflage')
  const pad=await phone.locator('#pad').boundingBox()
  await phone.touchscreen.tap(pad.x+pad.width*.8,pad.y+pad.height/2)
  await see(phone,'.you:not(.camouflage)')
  const villain=roles[0]==='villain'?desktop:phone
  for(let i=1;i<=3;i++){
    await villain.waitForSelector('#skill:not(.lock)')
    await villain.click('#skill')
    if(i<3){
      for(const page of [phone,desktop])await page.waitForFunction(n=>document.querySelector('#points').textContent.startsWith(n+' /'),i)
    }
  }
  for(const page of [phone,desktop])await see(page,'#again')
  assert.equal(await read(villain,'#caption'),'승리!')
  assert.equal(await read(villain===phone?desktop:phone,'#caption'),'패배!')
  await desktop.click('#again')
  await phone.click('#again')
  for(const [i,page] of [desktop,phone].entries()){
    await see(page,'#play[data-role='+roles[1-i]+']')
    assert.equal(await read(page,'#points'),'0 / 3')
  }
  console.log('PASS touch controls, synchronized 3-point win, rematch and role swap')
  await phone.close()
  await see(desktop,'#url')
  await desktop.click('#close')
  await desktop.click('#quick')
  await see(desktop,'#play canvas')
  await desktop.waitForFunction(()=>document.querySelector('#connection').textContent.includes('상대 찾는 중'))
  const next=watch(await browser.newPage({viewport:{width:840,height:450}}))
  await next.goto(url)
  await next.click('#quick')
  await see(next,'#connection.live')
  await see(desktop,'#connection.live')
  await next.close()
  await desktop.waitForFunction(()=>document.querySelector('#connection').textContent.includes('상대 찾는 중'))
  assert.deepEqual(errors,[])
  console.log('PASS private disconnect, public queue, bot takeover and clean browser console')
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
