import fs from 'fs'; const [n,start,dur]=[process.argv[2],+process.argv[3],+process.argv[4]]; const T=JSON.parse(fs.readFileSync(`rec/${n}/t.json`)); fs.mkdirSync(`seq/${n}`,{recursive:true})
for(let f=0;f<dur*30;f++){const t=start+f/30; let i=0; while(i<T.length-1&&T[i+1]<=t) i++; fs.copyFileSync(`rec/${n}/r${String(i).padStart(4,'0')}.jpg`,`seq/${n}/f${String(f).padStart(4,'0')}.jpg`)}
