// Checks the page's live room against CIE 171 case 5.8 and the worked room in reports/real-rooms.md: node docs/research/room-light/check.mjs
import { launchGpuBrowser } from '../../../tools/lib.mjs';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('page/demo.js', import.meta.url),'utf8');
const rep=(s,a,b)=>{if(!s.includes(a)&&!(a instanceof RegExp))throw Error('no '+a);return s.replace(a,b)};
function variant(size,lamp){let s=src;const v=`vec3(${size.map(x=>x.toFixed(2)).join(',')})`;
s=rep(s,'RH = vec3(6.2, 2.8, 5.0)','RH = '+v);s=s.replace(/^    bx\(o, d.*\n/gm,'');s=s.replaceAll('[6.2, 2.8, 5]',JSON.stringify(size)).replace("[one ? 6.2 : 4, 2.8, 5]",JSON.stringify(size));
s=s.replace(/vec3 lampAt\(int l\) \{.*\}/,`vec3 lampAt(int l) { return vec3(${lamp.map(x=>x.toFixed(3)).join(',')}); }`).replace('m == 1 ? vec3(0.78)','m == 1 ? vec3(CEIL)').replaceAll('CEIL','uLampC[1].x');
s=rep(s,'s += lux(P[px.x], N[px.x], px.y, false);',`{ vec3 q=vec3(rnd(),rnd(),rnd())*RH, n; float A=RH.z*RH.y,B=RH.x*RH.y; if(px.x==0){q.y=0.0;n=vec3(0,1,0);}else if(px.x==1){q.y=RH.y;n=vec3(0,-1,0);}else{ if(rnd()<A/(A+B)){float k=step(.5,rnd());q.x=k*RH.x;n=vec3(1.0-2.0*k,0,0);}else{float k=step(.5,rnd());q.z=k*RH.z;n=vec3(0,0,1.0-2.0*k);} } s += lux(q,n,px.y,px.x>2); }`);
s=s.replace('for (int l = 0; l < 2; l++) { if (!part)','for (int l = 0; l < 1; l++) { if (!part)').replace(/for \(int l = 0; l < 2; l\+\+\) \{ if \(w < 1/,'for (int l = 0; l < 1; l++) { if (w < 1');
s=s.replace("kelvin(S.k[l]).map((v) => v * (S.on[l] ? S.lm[l] : 0))","l ? [S.ceil,0,0] : [S.lm[0],S.lm[0],S.lm[0]]").replace('const WALL = {','const WALL = window.WALL_ = {').replace('FLOOR = {','FLOOR = window.FLOOR_ = {');return s}
const b=await launchGpuBrowser();try{for(const [n,size,lamp,o] of [['cube .5 want 104',[4,4,4],[2,2,2],{kind:2,lm:[1e4,0],r:[.5,.5,.5]}],['cube .8 want 417',[4,4,4],[2,2,2],{kind:2,lm:[1e4,0],r:[.8,.8,.8]}],['room bulb want F17 C23 W15',[4,2.8,5],[2,2.4,2.5],{kind:2,lm:[800,0],r:[.7,.5,.2]}],['room recessed want F24 C7 W15 (cosine)',[4,2.8,5],[2,2.795,2.5],{kind:0,lm:[800,0],r:[.7,.5,.2]}]]){
const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message.slice(0,300)));await p.setContent('<canvas id=room></canvas><p id=room-note></p><table id=luxes></table>');await p.addScriptTag({content:variant(size,lamp)});
await p.evaluate(o=>{Object.assign(roomState,o,{ceil:o.r[0],one:true,bounces:40});WALL_.cream=Array(3).fill(o.r[1]);FLOOR_.tile=Array(3).fill(o.r[2]);roomBakeNow();window.roomBake=null},o);await p.waitForFunction(()=>window.roomBake?.took&&roomBake.frames>300,null,{timeout:40000});
console.log(n,'| floor ceil wall all-bounce (cube) | est saved traced:',JSON.stringify(await p.evaluate(()=>roomLux.slice(0,4).map(r=>[+r[3].toFixed(1),+r[4].toFixed(1)]))));await p.close()}}finally{await b.close()}
