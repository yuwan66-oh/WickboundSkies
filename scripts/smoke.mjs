import {chromium} from 'playwright'
import {preview} from 'vite'
const sv=await preview({preview:{host:'127.0.0.1',port:4189}})
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--disable-background-timer-throttling']})
const page=await browser.newPage({viewport:{width:1600,height:900}})
page.on('console',msg=>{if(['warning','error'].includes(msg.type()))console.log(msg.type(),msg.text().slice(0,800))})
page.on('requestfailed',req=>console.log('failed',req.url(),req.failure()?.errorText))
page.on('pageerror',err=>console.log('script',err.stack))
page.setDefaultTimeout(6500)
const snap=async name=>{await page.waitForTimeout(340);await page.screenshot({path:'.tmp/'+name+'.jpg',quality:93});console.log(name)}
const click=(a)=>page.locator('[data-do="'+a+'"]').first().click()
try{
 await page.goto(sv.resolvedUrls.local[0])
 await page.waitForSelector('#loading',{state:'detached'})
 console.log(await page.title())
 await snap('camp')
 await click('start')
 await snap('map')
 await click('enter')
 await snap('board')
 const c=page.locator('[data-hand="0"]')
 await c.hover();await snap('hold')
 await page.mouse.down()
 await page.mouse.move(725,389,{steps:9});await snap('drag')
 await page.mouse.up()
 await snap('played')
 await page.keyboard.press('e');await snap('enemy')
 await page.keyboard.press('Escape');await snap('settings')
} catch(e){console.log(e.message);await snap('problem');process.exitCode=1}
finally{await browser.close();await sv.close()}
