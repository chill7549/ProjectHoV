import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
 const pages=await Promise.all([1,2,3].map(()=>browser.newPage({viewport:{width:720,height:460}})))
 const [a,b,c]=pages
 await a.goto(process.env.GAME_URL||'http://127.0.0.1:8787/')
 await a.waitForFunction(()=>typeof document.querySelector('#friend')?.onclick==='function')
 await a.click('#friend')
 await a.click('#trio')
 const link=await a.inputValue('#url')
 await b.goto(link)
 await a.getByText('2 / 3',{exact:false}).first().waitFor()
 assert.ok(await a.locator('#play').isHidden())
 await c.goto(link)
 await Promise.all(pages.map(p=>p.waitForSelector('#connection.live')))
 const roles=await Promise.all(pages.map(p=>p.getAttribute('#play','data-role')))
 assert.deepEqual([...roles].sort(),['hero','villain','villain'])
 console.log('PASS three seats',roles)
 await Promise.all(pages.filter((_,i)=>roles[i]==='villain').map(p=>p.click('#skill')))
 await Promise.all(pages.map(p=>p.waitForFunction(()=>document.querySelector('#points').textContent==='2 / 5')))
 console.log('PASS team scoring')
 await c.close()
 await a.waitForSelector('#url')
 assert.equal(await a.inputValue('#url'),link)
 console.log('PASS waiting after departure')
}finally{await browser.close()}
