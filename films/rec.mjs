import {chromium} from 'playwright-core'; import fs from 'fs'
const S=4, C='https://chess.cinematicgenius007.com', K='https://checkers.cinematicgenius007.com'
const b=await chromium.launch({channel:'chrome'})
const slow=()=>{const s=4,p=performance.now.bind(performance),r=requestAnimationFrame.bind(window),st=setTimeout.bind(window),si=setInterval.bind(window);performance.now=()=>p()/s;window.requestAnimationFrame=f=>r(t=>f(t/s));window.setTimeout=(f,d,...a)=>st(f,(d||0)*s,...a);window.setInterval=(f,d,...a)=>si(f,(d||0)*s,...a)}
async function rec(name,url,vp,act,len){
  const x=await b.newContext({viewport:vp,deviceScaleFactor:1.5}); const p=await x.newPage(); await p.goto(url,{waitUntil:'networkidle'}); await p.waitForTimeout(1200)
  await p.evaluate(slow); const cdp=await x.newCDPSession(p); await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate',{playbackRate:1/S})
  const click=t=>p.evaluate(t=>{const e=[...document.querySelectorAll('button,a,[role=button]')].find(e=>e.textContent.trim().includes(t)); if(!e) return [...document.querySelectorAll('button')].map(e=>e.textContent.trim()).join('|'); e.click(); return 'ok'},t)
  fs.mkdirSync('rec/'+name,{recursive:true}); const T=[]; let on=true; const t0=Date.now(); const job=(async()=>{const r=await act?.(p,click); if(r) console.log(name,r)})()
  while(Date.now()-t0<len*1000*S){const t=(Date.now()-t0)/1000/S; const f=await p.screenshot({type:'jpeg',quality:92}); fs.writeFileSync(`rec/${name}/r${String(T.length).padStart(4,'0')}.jpg`,f); T.push(t)}
  await job; fs.writeFileSync(`rec/${name}/t.json`,JSON.stringify(T)); console.log(name,T.length,'frames'); await x.close()}
const V={width:1280,height:800}
await Promise.all([
 rec('puz',C+'/puzzles/fork',V,async(p,c)=>{await p.waitForTimeout(1200);return c('Show the answer')},3.5),
 rec('home',C+'/',V,null,.4),
 rec('masters',C+'/masters',V,null,.4),
 rec('shot',K+'/shots',V,async(p,c)=>{await p.waitForTimeout(1200);return c('Show the shot')},4.5),
 rec('ends',K+'/endings',V,null,.4),
 rec('khome',K+'/',V,null,.4)])
await rec('play',C+'/play',V,async(p,c)=>{const a=await c('Ideas');await p.waitForTimeout(600);const b=await c('Start the game');return a+' '+b},3)
await b.close()
