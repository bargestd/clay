import fs from 'fs'
const b=fs.readFileSync(process.argv[2]);const imp={};const mod=new WebAssembly.Module(b);for(const i of WebAssembly.Module.imports(mod))(imp[i.module]??={})[i.name]=()=>0
const T=[['20 loose boxes',0,0,20],['60 loose boxes',0,0,60],['canvas 6x6 with a ball on it',1,6,1],['canvas 9x9 with a ball on it',1,9,1],['canvas 13x13 with a ball on it',1,13,1],['four canvases 9x9',1,9,4],['bag (ball, 42 points)',2,1,1],['four bags',2,1,4],['bag (162 points)',2,2,1],['mattress 4x3x4',3,4,1],['four mattresses',3,4,4],['mattress 6x3x6',3,6,1]]
for(const[n,k,s,c]of T){const e=new WebAssembly.Instance(mod,imp).exports;e.make(k,s,c);e.step(30);const r=[];for(let i=0;i<40;i++){const t=performance.now();e.step(5);r.push((performance.now()-t)/5)}r.sort((a,b)=>a-b)
console.log(n.padEnd(32),String(e.particles()).padStart(4),'points',(r[20]).toFixed(3),'ms a step median',(r[38]).toFixed(3),'p95','low',e.low().toFixed(2))}
