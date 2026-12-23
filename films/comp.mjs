import {chromium} from 'playwright-core'; import {spawn} from 'child_process'; import fs from 'fs'
const [n,mode]=process.argv.slice(2); const b=await chromium.launch({channel:'chrome',args:['--allow-file-access-from-files']}); const W=mode?1:4
const P=await Promise.all([...Array(W)].map(async()=>{const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>console.log(e.message));await p.goto('file://'+process.cwd()+'/comp.html');p.i=await p.evaluate(n=>init(n),n);return p}))
fs.writeFileSync(n+'.cues.json',JSON.stringify(P[0].i)); const N=Math.floor(P[0].i.total*30+1e-6); if(!mode) console.log(P[0].i.total,N)
const shot=async(p,t,q=96)=>{await p.evaluate(t=>seek(t),t);return p.screenshot({type:'jpeg',quality:q})}
if(mode){for(const t of mode.split(',')) try{fs.writeFileSync(`st2/c_${n}_${(+t).toFixed(2).padStart(5,'0')}.jpg`,await shot(P[0],+t))}catch(e){console.log(t,e.message.slice(0,90))}}
else{const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r','30','-i','-','-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p','-c:v','libx264','-preset','slow','-crf','17','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',n+'.v.mp4'],{stdio:['pipe','inherit','inherit']})
 const buf=new Map;let nx=0,wr=0;await Promise.all(P.map(async p=>{while(nx<N){const i=nx++;buf.set(i,await shot(p,i/30));while(buf.has(wr)){const x=buf.get(wr);buf.delete(wr++);if(!ff.stdin.write(x))await new Promise(r=>ff.stdin.once('drain',r))}}}))
 ff.stdin.end();await new Promise(r=>ff.on('close',r))}
await b.close()
