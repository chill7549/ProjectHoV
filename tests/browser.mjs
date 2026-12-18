import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = process.env.GAME_URL || 'http://127.0.0.1:2567/'
const privateOnly = process.env.PRIVATE_ONLY === '1'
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

async function checkPractice(desktop) {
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
}

async function checkEnding(page,won) {
  const ending=page.locator('#ending:not([hidden])')
  await ending.waitFor({state:'visible'})
  const again=ending.locator('#again')
  assert.equal(await again.isVisible(),false,'경기 종료 연출 중에는 재대결 버튼이 숨겨져야 합니다')
  assert.equal(await page.locator('#hud').isHidden(),true)
  assert.equal(await page.locator('#panel').isHidden(),true)
  await see(page,'#world canvas')
  await see(page,'#ending #outcome')
  assert.equal(await read(page,'#ending #outcome'),won?'승리!':'패배!')
  const watching=ending.locator('#watching')
  if(won) assert.equal(await watching.isHidden(),true)
  else {
    await watching.waitFor({state:'visible'})
    assert.equal(await watching.textContent(),'단소빌런 관전 중')
  }
  await see(page,'#ending #why')
  assert.ok((await read(page,'#ending #why')).trim(),'승리 이유가 표시되어야 합니다')
  await again.waitFor({state:'visible'})
  if(process.env.END_SCREEN)await page.screenshot({path:'.local/'+(won?'victory':'watch')+'.png'})
}

try {
  const desktop=watch(await browser.newPage({viewport:{width:1120,height:720}}))
  await desktop.goto(url)
  await desktop.waitForFunction(()=>typeof document.getElementById('friend')?.onclick==='function')
  if(!privateOnly) await checkPractice(desktop)

  await desktop.click('#friend')
  if(await desktop.locator('#duel').count())await desktop.click('#duel')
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
  await Promise.all([desktop,phone].map(page=>checkEnding(page,page===villain)))
  await desktop.click('#again')
  await phone.click('#again')
  for(const [i,page] of [desktop,phone].entries()){
    await see(page,'#play[data-role='+roles[1-i]+']')
    await see(page,'#hud')
    assert.equal(await page.locator('#ending').isHidden(),true)
    assert.equal(await read(page,'#points'),'0 / 3')
  }
  console.log('PASS touch controls, synchronized 3-point win, spectator ending, delayed rematch and role swap')
  await phone.close()
  await see(desktop,'#url')
  await desktop.click('#close')
  if(!privateOnly){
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
    console.log('PASS public queue and bot takeover')
  }
  assert.deepEqual(errors,[])
  console.log('PASS private disconnect and clean browser console')
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}
