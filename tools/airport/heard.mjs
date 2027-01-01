// The jets heard (src/airport/jetSounds.ts): boarded, started, taken off, cleaned up, watched from outside, set down, left; what comes out is measured at each (dB, the mean over a second), and what was played.
//   node tools/airport/heard.mjs [low|medium|high|ultra]     (the look server, :5271; about a minute; no sound is heard here)
import { launchGpuBrowser } from '../lib.mjs';
const q=process.argv[2]??'medium', b=await launchGpuBrowser(); let bad=0;
const t=setTimeout(()=>{console.log('out of time');process.exit(1)},100000), say=(ok,w)=>{if(!ok)bad++;console.log(ok?'ok  ':'FAIL',w)};
try { const p=await b.newPage({viewport:{width:640,height:360}}); p.on('pageerror',e=>say(false,e.message.slice(0,300)));
 await p.goto(`http://localhost:5271/?q=${q}&harness=1&ui=0&game=1&qset=sounds:0,engineVoices:0`); await p.waitForFunction(()=>window.__accra?.ready,null,{timeout:60000}); await p.evaluate(()=>__accra.ready);
 const J=()=>p.evaluate(()=>{const s=__accra.jets?.stats()??{state:'-'},g=__accra.game,w=new Float32Array(4);return{...s,who:g?.where(w),me:[w[0],-w[1],w[3]].map(v=>+v.toFixed(1)),run:g?.running,cam:__accra.host.camera.position.toArray().map(v=>+v.toFixed(1))}}), o=(s,i)=>s.out[i], wait=ms=>p.waitForTimeout(ms);
 const until=async(f,ms)=>{const e=Date.now()+ms;let s;do{s=await J();if(f(s))return s;await wait(150)}while(Date.now()<e);return s};
 await p.evaluate(()=>{__accra.host.cam.set({x:5345,y:__accra.groundAt(5345,-915)+3,z:915,yaw:0,pitch:0})}); let s=await until(s=>s.state==='here',20000); say(s.state==='here','the jets are in: '+s.state);
 await p.evaluate(()=>Promise.race([__accra.idle(6000),new Promise(r=>setTimeout(r,6000))]));
 await p.evaluate(()=>{const g=__accra.game;if(!g.running)g.start()}); await wait(1500);
 // the foot of the first jet's stairs
 const foot=await p.evaluate(()=>{const o=__accra.jets.stood[0];return __accra.jets.spot(o,5.2,3.3)}); await p.evaluate(([x,y])=>__accra.game.kit.place({x,y:__accra.groundAt(x,y)+.2,z:-y,heading:1.5}),foot);
 s=await until(s=>s.by===0,8000); say(s.by===0,`at the stairs, on foot (${s.who}) at ${s.me}, by ${s.by}`);
 await p.keyboard.press('KeyF'); s=await until(s=>s.aboard===0&&s.walking,4000); say(s.aboard===0&&s.walking,'F boards it'); await wait(700);
 await p.keyboard.press('KeyE'); s=await until(s=>!s.walking,2000); say(s.walking===false,'E takes the seat'); await wait(700);

 // (the loudness at the last node before the speaker)
 await p.waitForFunction(()=>__accra.jets.sounds?.all,null,{timeout:10000});
 await p.evaluate(()=>{const s=__accra.jets.sounds,a=s.ctx.createAnalyser();a.fftSize=32768;s.out.connect(a);window.dB=()=>{const x=new Float32Array(32768);a.getFloatTimeDomainData(x);let e=0,m=0;for(const v of x){e+=v*v;m=Math.max(m,Math.abs(v))}return{db:+(10*Math.log10(e/x.length+1e-12)).toFixed(1),peak:+m.toFixed(2),...s.stats()}}});
 const hear=async n=>{const h=await p.evaluate(()=>dB());console.log('    ',n.padEnd(22),h.db,'dB, peak',h.peak,'|',h.levels.map(l=>l.join('/')).join('  '));return h};
 await wait(1500); const first=await hear('in the seat'); say(first.state==='running'&&first.played.includes('start')&&first.db>-45,`the engines start: ${first.played}`); await wait(8000); const idle=await hear('idling');
 await p.keyboard.press('Enter'); await wait(1500); await p.keyboard.down('KeyW'); await wait(9000); const run=await hear('the take-off run'); say(run.db>idle.db+4,'louder on the run than idling'); await until(s=>s.out[3]>60,25000); await p.keyboard.up('KeyW'); await wait(300); const gone=await hear('climbing'); say(gone.levels[3][0]<0.05,'off the ground the wheels are silent');
 await p.keyboard.press('KeyG'); await wait(500); say((await hear('wheels up')).played.includes('gear'),'the landing gear is heard');
 await p.evaluate(()=>{__accra.jets.fly.view=1}); await wait(1200); const out=await hear('from behind'); say(out.levels[2][0]>0.02&&out.levels[0][0]<0.01&&out.levels[4][0]<0.01,'outside: the roar, not the cabin'); await p.evaluate(()=>{__accra.jets.fly.view=4}); await wait(1500); const far=await hear('from the tower'); say(far.db<out.db-6,'quieter from the tower');
 await p.evaluate(()=>{const j=__accra.jets,f=j.fly,r=j.runway;f.view=0;f.gear=true;f.thrust=0;f.core.aloft(r.east+Math.sin(r.way)*500,r.north+Math.cos(r.way)*500,r.level+3,r.way,68,-2/57.3,true)}); const d=await (async()=>{const e=Date.now()+12000;while(Date.now()<e){const h=await p.evaluate(()=>dB());if(h.played.includes('touch'))return h;await wait(100)}return p.evaluate(()=>dB())})(); await wait(400); await hear('on the runway'); say(d.played.includes('touch'),'the touchdown is heard');
 const cost=await p.evaluate(()=>{const j=__accra.jets,s=j.sounds,c=__accra.host.camera.position,a=performance.now();for(let i=0;i<400;i++)s.frame(j.fly,c,[1,0,0],true,0);return(performance.now()-a)/400}); console.log(`     ${cost.toFixed(4)} ms a frame on the main thread`);
 await p.evaluate(()=>{const j=__accra.jets;j.struck(100,0,60)}); await wait(500); const w=await p.evaluate(()=>dB()); say(w.played.includes('wreck'),'a wreck is heard'); await hear('wrecked');
 const most=Math.max(w.peak,first.peak,idle.peak,run.peak,gone.peak,out.peak,far.peak,d.peak); say(most<0.98,`never clipped: ${most} at most`);
 await p.keyboard.press('Escape'); await wait(1500); await p.evaluate(()=>__accra.jets.fly.core.place(1.3,3.3,2.32,1.57,0)); await until(s=>s.aboard===-1,4000); await wait(3000); const off=await p.evaluate(()=>dB()); say(off.state==='suspended',`left: the sound rests (${off.state})`);
} catch(e){say(false,e.message.slice(0,600))} finally{clearTimeout(t);await b.close()} console.log(bad?`FAIL: ${bad}`:'all ok'); process.exit(bad?1:0);
