import { Chess } from 'chess.js'
import { painting } from '@chess/art/paint.ts'
import { tartan, felt, quilt, PALETTES } from '@checkers/art/cloth.ts'
import { fromKey, parseMove, play } from '@checkers/game/rules.ts'
const M='e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'.split(' ')
const w=window as any
w.svg=(s:string,W:number,H:number,vb:string)=>{document.body.innerHTML=`<svg style="display:block" width="${W}" height="${H}" viewBox="${vb}">${s}</svg>`}
w.chess=()=>{
 const g=new Chess(),on=new Map<string,any>(),ps:any[]=[]
 for(const r of g.board())for(const p of r)if(p){const o={t:p.type,w:p.color==='w',pos:[[-1,p.square]],dead:99};ps.push(o);on.set(p.square,o)}
 M.forEach((m,i)=>{const v=g.move(m),o=on.get(v.from);if(v.captured)on.get(v.to).dead=i;on.delete(v.from);on.set(v.to,o);o.pos.push([i,v.to]);if(m==='O-O-O'){const r=on.get('a1');on.delete('a1');on.set('d1',r);r.pos.push([i,'d1'])}})
 const read=(n:number)=>{w.svg(painting(M,{ground:0,n}),800,800,'0 0 800 800');return [...document.querySelectorAll('path')].filter((_,i)=>i%2).map(p=>({c:p.getAttribute('stroke'),d:p.getAttribute('d'),L:p.getTotalLength(),e:p}))}
 const fin=read(33);const lines=fin.map(f=>({c:f.c,pts:Array.from({length:161},(_,i)=>{const q=f.e.getPointAtLength(f.L*i/160);return [q.x,q.y]}),grow:[] as number[]}))
 for(let n=0;n<=33;n++){const r=read(n);lines.forEach((l,i)=>l.grow.push(Math.min(1,(r.find(x=>x.c===l.c)?.L??0)/fin[i].L)))}
 return {ps,lines,n:33}}
w.paint=(r:any,k:number)=>w.svg(painting(r[0].split(' '),{hero:r[1]>0?'w':'b',ground:k}),900,900,'0 0 800 800')
w.shot=()=>{let b=fromKey('r....WWW......W.w....r.RR.r...w..').board,s:any=1;const o:any[]=[];const b0=b;for(const m of '23-27 30x23 27x18x9x2x11x20'.split(' ')){const v=parseMove(b,s,m)!;o.push(v);b=play(b,v);s=-s}return {b:b0,mv:o}}
w.felt=()=>w.svg(felt({},false,'f'),2400,2400,'0 0 800 800')
w.tart=(g:string[],p:number)=>w.svg(tartan(g,900,900,1.25,PALETTES[p]),900,900,'0 0 900 900')
w.stripes=(g:string[])=>{w.svg(tartan(g,900,900,1.7,PALETTES[2]),900,900,'0 0 900 900');return [...document.querySelectorAll('svg > rect, svg > g > rect')].slice(1).map(r=>['x','y','width','height','fill'].map(a=>r.getAttribute(a)))}
w.quilt=()=>w.svg(quilt(8,8),1920,1920,'0 0 960 960')
