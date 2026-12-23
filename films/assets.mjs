import { chromium } from 'playwright-core'
import fs from 'node:fs'
const A='../apps'
const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:2400,height:2400}})
await p.setContent('<style>body{margin:0}</style>');await p.addScriptTag({path:'assets.js'})
const J=f=>JSON.parse(fs.readFileSync(f))
fs.writeFileSync('chess.json',JSON.stringify(await p.evaluate(()=>chess())))
fs.writeFileSync('shot.json',JSON.stringify(await p.evaluate(()=>shot())))
const m=J(A+'/chess/public/data/masters.json');const rows=[...m.famous.map(r=>[r[7],r[6]]),...m.mates.map(r=>[r[5],r[4]])]
const snap=f=>p.locator('svg').screenshot({path:'tex/'+f})
await p.evaluate(([r])=>paint(r,0),[rows[2]]);await snap('p00.png')
for(let i=1;i<30;i++){await p.evaluate(([r,k])=>paint(r,k),[rows[(i*37+11)%rows.length],[1,4,3,2,6,5,7,0][i%8]]);await snap('p'+String(i).padStart(2,'0')+'.png')}
await p.evaluate(()=>felt());await snap('felt.png');await p.evaluate(()=>quilt());await snap('quilt.png')
const L=J(A+'/checkers/public/data/lines.json').map(r=>r[0].split(' ')),O=J(A+'/checkers/public/data/openings.json').map(r=>r[2].split(' ').slice(0,40));const G=[...L,...O]
fs.writeFileSync('stripes.json',JSON.stringify(await p.evaluate(g=>stripes(g),L[0])))
for(let i=0;i<10;i++){await p.evaluate(([g,k])=>tart(g,k),[i?G[(i*41+7)%G.length]:L[0],[2,3,4,1,6,0,5,2,3,4][i]]);await snap('t'+i+'.png')}
await b.close()
