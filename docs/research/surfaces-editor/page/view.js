// The concept's 3D view: a beach gazebo in plain WebGL2, wearing small copies of the project's own CC0 scans.
// It is a stand-in to try ideas on: not the game's shaders, no anti-tiling, one sun, one shadow.
{
const MATS = [
 {id:'thatch_reed', name:'Thatch, fresh reed', group:'Roof', m:1.0, d:32, lic:'CC0', src:'Poly Haven reed_roof_04', follow:1},
 {id:'thatch_old', name:'Thatch, weathered', group:'Roof', m:1.0, d:32, lic:'CC0', src:'Poly Haven riet_01', follow:1},
 {id:'steel', name:'Corrugated sheet', group:'Roof', m:1.2, d:22, lic:'CC0', src:'ambientCG CorrugatedSteel005', metal:.55, follow:1},
 {id:'rockwall', name:'Mortared stone', group:'Stone', m:1.6, d:45, lic:'CC0', src:'Poly Haven rock_wall_12'},
 {id:'path', name:'Stone path', group:'Stone', m:1.8, d:35, lic:'CC0', src:'Poly Haven grey_stone_path'},
 {id:'pavers', name:'Brick pavers', group:'Stone', m:1.4, d:12, lic:'CC0', src:'ambientCG PavingStones128'},
 {id:'concrete', name:'Cast concrete', group:'Concrete', m:2.0, d:3, lic:'CC0', src:'ambientCG Concrete034'},
 {id:'planks', name:'Dark planks', group:'Wood', m:1.4, d:6, lic:'CC0', src:'ambientCG Planks023A'},
 {id:'paintwood', name:'Blue painted wood', group:'Wood', m:1.2, d:4, lic:'CC0', src:'ambientCG PaintedWood007A'},
 {id:'laterite', name:'Laterite', group:'Ground', m:1.6, d:14, lic:'CC0', src:'Poly Haven red_laterite_soil_stones'},
 {id:'moss', name:'Moss', group:'Growth', m:.9, d:25, lic:'CC0', src:'ambientCG Moss002'},
]
const PARTS = [], SLOTS = ['Roof','Underside','Posts','Bar wall','Counter','Floor']
const V=[],I=[]
// v: pos3 nor3 tan3 uv2(metres) uv2(sheet 0..1)
const vert=(p,n,t,u,s)=>(V.push(...p,...n,...t,...u,...s),V.length/13-1)
const part=(name,slot,fn)=>{const a=I.length;fn();PARTS.push({name,slot,start:a,count:I.length-a})}
const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)}
const quad=(a,b,c,d)=>I.push(a,b,c,a,c,d)
const EAVE=3.1,EY=2.15,AP=4.05,TAU=Math.PI*2
const SL=Math.hypot(EAVE,AP-EY)
function cone(under){
 const rings=Math.round(SL/.32),seg=72,nx=(AP-EY)/SL,ny=EAVE/SL
 for(let r=0;r<rings;r++){
  const r0=EAVE*(1-r/rings),r1=EAVE*(1-(r+1)/rings),reps=Math.max(1,Math.round(TAU*(r0+r1)/2))
  const row=[]
  for(let k=0;k<=seg;k++){const a=k/seg*TAU,c=Math.cos(a),s=Math.sin(a),n=under?[-c*nx,-ny,-s*nx]:[c*nx,ny,s*nx],t=[-s,0,c]
   const mk=(rad,v)=>{const y=EY+(AP-EY)*(1-rad/EAVE)-(under?.1:0),q=rad/EAVE*.24
    return vert([c*rad,y,s*rad],n,t,[k/seg*reps,v],[(under?.75:.25)+c*q,.25+s*q])}
   row.push([mk(r0,r*SL/rings),mk(r1,(r+1)*SL/rings)])}
  for(let k=0;k<seg;k++)under?quad(row[k][0],row[k+1][0],row[k+1][1],row[k][1]):quad(row[k][0],row[k][1],row[k+1][1],row[k+1][0])
 }
 if(!under){ // the cut edge
  const e=[];for(let k=0;k<=seg;k++){const a=k/seg*TAU,c=Math.cos(a),s=Math.sin(a),n=[c,0,s],t=[-s,0,c],u=k/seg*TAU*EAVE
   e.push([vert([c*EAVE,EY-.1,s*EAVE],n,t,[u,0],[.25+c*.248,.25+s*.248]),vert([c*EAVE,EY,s*EAVE],n,t,[u,.1],[.25+c*.24,.25+s*.24])])}
  for(let k=0;k<seg;k++)quad(e[k][0],e[k][1],e[k+1][1],e[k+1][0])}
}
function cyl(cx,cz,r,y0,y1,seg,sx,sy,sw,sh){
 const e=[];for(let k=0;k<=seg;k++){const a=k/seg*TAU,c=Math.cos(a),s=Math.sin(a),n=[c,0,s],t=[-s,0,c]
  const reps=TAU*r;e.push([0,1].map(j=>vert([cx+c*r,j?y1:y0,cz+s*r],n,t,[k/seg*reps,j?y1:y0],[sx+sw*k/seg,sy+sh*j])))}
 for(let k=0;k<seg;k++)quad(e[k][0],e[k][1],e[k+1][1],e[k+1][0])}
function disc(r0,r1,y,sx,sy,sr){const seg=60,e=[];for(let k=0;k<=seg;k++){const a=k/seg*TAU,c=Math.cos(a),s=Math.sin(a)
  e.push([r0,r1].map(r=>vert([c*r,y,s*r],[0,1,0],[1,0,0],[c*r,-s*r],[sx+c*r/r1*sr,sy+s*r/r1*sr])))}
 for(let k=0;k<seg;k++)quad(e[k][0],e[k+1][0],e[k+1][1],e[k][1])}
part('Roof',0,()=>cone(false))
part('Underside',1,()=>cone(true))
for(let i=0;i<6;i++){const a=(i+.5)/6*TAU;part('Post '+(i+1),2,()=>cyl(Math.cos(a)*2.35,Math.sin(a)*2.35,.085,.14,2.55,14,.72+i*.045,.53,.04,.42))}
part('Bar wall',3,()=>cyl(0,0,1.15,.14,1.05,60,.01,.93,.68,.06))
part('Counter',4,()=>{disc(.75,1.42,1.12,.55,.72,.13);cyl(0,0,1.42,1.05,1.12,60,.42,.9,.26,.02)})
part('Floor',5,()=>{disc(.001,2.85,.14,.2,.72,.19);cyl(0,0,2.85,-.02,.14,60,.71,.968,.28,.012)})

const VS=`#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 t;layout(location=3)in vec2 u;layout(location=4)in vec2 s;
uniform mat4 M;out vec3 P;out vec3 N;out vec3 T;out vec2 U;out vec2 S;void main(){P=p;N=n;T=t;U=u;S=s;gl_Position=M*vec4(p,1.);}`
const COMMON=`
const vec3 L=normalize(vec3(.55,.72,.42));
float coneShade(vec3 p){ // is the sun hidden by the roof?
 float k=${EAVE.toFixed(3)}/${(AP-EY).toFixed(3)};vec3 o=p-vec3(0,${AP.toFixed(3)},0);
 float a=dot(L.xz,L.xz)-k*k*L.y*L.y,b=dot(o.xz,L.xz)-k*k*o.y*L.y,c=dot(o.xz,o.xz)-k*k*o.y*o.y,d=b*b-a*c;
 if(d<0.)return 1.;d=sqrt(d);float r=1.;for(int i=0;i<2;i++){float t=(-b+(i==0?-d:d))/a;float y=o.y+t*L.y;if(t>.12&&y<0.&&y>-${(AP-EY+.1).toFixed(3)})r=0.;}return r;}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 tone(vec3 c){c*=1.05;return pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(1./2.2));}`
const FS=`#version 300 es
precision highp float;in vec3 P;in vec3 N;in vec3 T;in vec2 U;in vec2 S;out vec4 o;
uniform sampler2D C,H,R,C2,H2,R2,K;uniform vec3 E;uniform vec4 A,A2;uniform float metal,hot,mode,paint,follow,view;uniform vec3 tint;
${COMMON}
void main(){
 vec3 n=normalize(N),t=normalize(T),b;vec2 q;
 if(follow>.5){b=normalize(cross(n,t));if(b.y<0.)b=-b;q=U;}
 else{vec3 a=abs(n);if(a.y>a.x&&a.y>a.z){t=vec3(1,0,0);b=vec3(0,0,-1);q=vec2(P.x,-P.z);}else if(a.x>a.z){t=vec3(0,0,-sign(n.x));b=vec3(0,1,0);q=vec2(P.z*t.z,P.y);}else{t=vec3(sign(n.z),0,0);b=vec3(0,1,0);q=vec2(P.x*t.x,P.y);}}
 vec3 v=normalize(E-P);vec2 w=q/A.x;vec2 dx=dFdx(w),dy=dFdy(w);
 vec3 tv=vec3(dot(v,t),dot(v,b),max(dot(v,n),.12));float dist=length(E-P);
 float dep=A.y/A.x*smoothstep(14.,7.,dist);
 if(mode>1.5&&dep>0.){int c=int(mix(30.,10.,tv.z));vec2 st=tv.xy/tv.z*dep/float(c);float h=1.,ph=1.,z=textureGrad(H,w,dx,dy).b,pz=z;
  for(int i=0;i<30;i++){if(i>=c||z>=h)break;pz=z;ph=h;h-=1./float(c);w-=st;z=textureGrad(H,w,dx,dy).b;}
  float f=(z-h)/max((z-h)+(ph-pz),1e-4);w+=st*clamp(f,0.,1.);}
 vec3 nh=textureGrad(H,w,dx,dy).rgb;vec3 c=lin(textureGrad(C,w,dx,dy).rgb)*tint;float r=textureGrad(R,w,dx,dy).r;
 vec2 nn=(nh.xy*2.-1.);float me=metal,ho=nh.z;
 float k=texture(K,S).r;float m=0.;
 if(paint>.5&&k>.004){vec2 w2=q/A2.x;vec3 n2=texture(H2,w2).rgb;float d=(k*1.35-.35+n2.z*.45)-(1.-k)*ho*.9;m=smoothstep(.0,.22,d)*step(.01,k);
  c=mix(c,lin(texture(C2,w2).rgb)*.62,m);r=mix(r,texture(R2,w2).r,m);nn=mix(nn,n2.xy*2.-1.,m);me*=1.-m;}
 if(mode<.5)nn=vec2(0);
 vec3 f=normalize(t*nn.x+b*nn.y+n*sqrt(max(.05,1.-dot(nn,nn))));
 if(view>1.5){o=vec4(mix(vec3(.16),vec3(1),k),1);return;}
 if(view>.5){vec2 g=fract(S*24.);c=mix(vec3(.28),vec3(.5),step(.5,fract(floor(S.x*24.)*.5+floor(S.y*24.)*.5)*2.));r=.9;f=n;me=0.;}
 float ao=mode>.5?mix(.45,1.,ho):1.;float sh=coneShade(P+n*.01);
 if(n.y<-.2)sh=0.;
 float nl=max(dot(f,L),0.)*sh;vec3 hv=normalize(L+v);float a2=max(r*r,.03);a2*=a2;float nhv=max(dot(f,hv),0.);float dd=nhv*nhv*(a2-1.)+1.;
 float sp=a2/(3.14*dd*dd)*.25/max(.1,dot(f,v)*.5+.5);vec3 F=mix(vec3(.04),c,me)+(1.-mix(vec3(.04),c,me))*pow(1.-max(dot(hv,v),0.),5.);
 float up=f.y*.5+.5;float inner=smoothstep(3.3,1.2,length(P.xz))*step(P.y,${(EY+.2).toFixed(2)});
 vec3 amb=mix(vec3(.30,.25,.19),vec3(.42,.50,.62),up)*(1.-.45*inner);if(n.y<-.2)amb=vec3(.27,.21,.15);
 vec3 col=c*(1.-me)*(nl*vec3(1.9,1.74,1.48)+amb*ao)+F*sp*nl*vec3(1.9,1.74,1.48)+F*amb*(1.-r)*.6;
 col*=mix(.72,1.,ao);col=tone(col);col=mix(col,vec3(.98,.45,.1),hot*(.10+.5*pow(1.-max(dot(n,v),0.),3.)));
 o=vec4(col,1);}`
const BG=`#version 300 es
precision highp float;in vec2 X;out vec4 o;uniform vec3 E;uniform mat3 Q;uniform float ctx,asp,fov;${COMMON}
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 d=normalize(Q*vec3(X.x*asp*fov,X.y*fov,-1.));
 if(ctx>1.5){float r=length(X*vec2(.8,1.));o=vec4(vec3(mix(.36,.235,smoothstep(0.,1.4,r))),1);if(d.y<0.){vec3 p=E+d*(-E.y/d.y);float s=coneShade(p+vec3(0,.01,0));float e=smoothstep(7.,3.,length(p.xz));o.rgb*=mix(1.,mix(.62,1.05,s),e);}return;}
 vec3 c;if(d.y>0.){float y=pow(d.y,.5);c=mix(vec3(.62,.72,.80),vec3(.22,.40,.66),y);float cl=ns(d.xz/(d.y+.12)*2.)*.6+ns(d.xz/(d.y+.12)*5.)*.4;c=mix(c,vec3(.92),smoothstep(.58,.85,cl)*.5*smoothstep(0.02,.2,d.y));}
 else{vec3 p=E+d*(-(E.y+.02)/d.y);float ds=length(p.xz-E.xz);float sea=p.z+24.+sin(p.x*.05)*4.;
  float g=ns(p.xz*1.3)*.5+ns(p.xz*7.)*.3+ns(p.xz*31.)*.2*smoothstep(30.,6.,ds);
  vec3 sand=mix(vec3(.50,.40,.26),vec3(.66,.55,.38),g);float s=coneShade(p+vec3(0,.01,0));sand*=mix(.46,1.05,s);
  float ao=smoothstep(2.6,3.3,length(p.xz));sand*=mix(.6,1.,ao);
  float dep=clamp(-sea/40.,0.,1.);vec3 wa=mix(vec3(.24,.60,.52),vec3(.05,.15,.24),pow(dep,.5));wa+=.12*pow(ns(p.xz*vec2(.25,1.1)),6.);
  c=sea<0.?wa:sand;c=mix(c,vec3(.95),smoothstep(1.2,0.,abs(sea+ns(p.xz*.4)*1.5))*.7);c=mix(c,vec3(.62,.72,.80),smoothstep(60.,600.,ds)*.85);}
 c=tone(c*.95);if(ctx>.5){float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,.0)*.62+.09;}o=vec4(c,1);}`
class View{
 constructor(cv){this.cv=cv;this.yaw=.62;this.pitch=.2;this.dist=10.6;this.ty=.95;this.ctx=0;this.mode=2;this.shade=0;this.sel=new Set();this.hover=-1;this.preview=null;this.dirty=true;this.follow=true
  const D={Roof:'thatch_reed',Underside:'planks','Bar wall':'rockwall',Counter:'planks',Floor:'pavers'}
  this.mat=PARTS.map(p=>D[p.name]||(p.slot==2?'paintwood':'concrete'));this.over=PARTS.map(()=>({scale:1,depth:1,tint:'#ffffff'}));this.brush='moss'
  this.mask=document.createElement('canvas');this.mask.width=this.mask.height=1024;this.mx=this.mask.getContext('2d',{willReadFrequently:true});this.mx.fillStyle='#000';this.mx.fillRect(0,0,1024,1024)
  const g=this.gl=cv.getContext('webgl2',{antialias:true,preserveDrawingBuffer:false});if(!g)return
  const sh=(a,b)=>{const p=g.createProgram();for(const[t,s]of[[g.VERTEX_SHADER,a],[g.FRAGMENT_SHADER,b]]){const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);if(!g.getShaderParameter(x,g.COMPILE_STATUS))console.error(g.getShaderInfoLog(x));g.attachShader(p,x)}g.linkProgram(p);const u={};for(let i=0,n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i<n;i++){const k=g.getActiveUniform(p,i).name;u[k]=g.getUniformLocation(p,k)}return{p,u}}
  this.P=sh(VS,FS);this.B=sh(`#version 300 es
out vec2 X;void main(){X=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(X,1.,1.);}`,BG)
  this.va=g.createVertexArray();g.bindVertexArray(this.va);g.bindBuffer(g.ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ARRAY_BUFFER,new Float32Array(V),g.STATIC_DRAW)
  let o=0;[3,3,3,2,2].forEach((n,i)=>{g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,g.FLOAT,false,52,o);o+=n*4})
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer());g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint32Array(I),g.STATIC_DRAW);g.bindVertexArray(null);this.e=g.createVertexArray()
  this.tex={};const an=g.getExtension('EXT_texture_filter_anisotropic');this.pending=0
  for(const m of MATS)for(const k of['c','nh','r']){const t=g.createTexture();this.tex[m.id+k]=t;g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(k=='c'?[120,110,95,255]:k=='nh'?[128,128,255,255]:[200,200,200,255]))
   const im=new Image;this.pending++;im.onload=()=>{g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL,g.NONE);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,true);g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,im);g.generateMipmap(g.TEXTURE_2D);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR);if(an)g.texParameterf(g.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,8);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);this.pending--;this.dirty=true};im.src=`tex/${m.id}_${k}.jpg`}
  this.mt=g.createTexture();this.sendMask()
  const loop=()=>{requestAnimationFrame(loop);if(this.dirty&&cv.offsetParent){this.dirty=false;this.draw()}};loop()
  this.ro=new ResizeObserver(()=>{this.dirty=true});this.ro.observe(cv)}
 sendMask(){const g=this.gl;if(!g)return;g.bindTexture(g.TEXTURE_2D,this.mt);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,this.mask);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);this.dirty=true}
 cam(){const cp=Math.cos(this.pitch),d=this.dist,e=[Math.sin(this.yaw)*cp*d,this.ty+Math.sin(this.pitch)*d,Math.cos(this.yaw)*cp*d],z=norm([e[0],e[1]-this.ty,e[2]]),x=norm([z[2],0,-z[0]]),y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]];e[1]=Math.max(.25,e[1]);return{e,x,y,z,f:.38,a:this.cv.width/this.cv.height}}
 draw(){const g=this.gl,cv=this.cv,r=Math.min(devicePixelRatio||1,2),W=Math.round(cv.clientWidth*r),H=Math.round(cv.clientHeight*r);if(!W||!H)return;if(cv.width!=W||cv.height!=H){cv.width=W;cv.height=H}
  g.viewport(0,0,W,H);g.disable(g.CULL_FACE);g.disable(g.DEPTH_TEST);const c=this.cam();let u=this.B.u;g.useProgram(this.B.p);g.bindVertexArray(this.e);g.uniform3fv(u.E,c.e);g.uniformMatrix3fv(u.Q,false,[...c.x,...c.y,...c.z]);g.uniform1f(u.ctx,this.ctx);g.uniform1f(u.asp,c.a);g.uniform1f(u.fov,c.f);g.drawArrays(g.TRIANGLES,0,3)
  g.enable(g.DEPTH_TEST);g.depthMask(true);g.clear(g.DEPTH_BUFFER_BIT)
  const n=.1,f=80,sx=1/(c.f*c.a),sy=1/c.f,A=(f+n)/(n-f),B=2*f*n/(n-f),d=k=>-(c[k][0]*c.e[0]+c[k][1]*c.e[1]+c[k][2]*c.e[2]),[x,y,z]=[c.x,c.y,c.z]
  const M=[];for(let i=0;i<3;i++)M.push(x[i]*sx,y[i]*sy,z[i]*A,-z[i]);M.push(d('x')*sx,d('y')*sy,d('z')*A+B,-d('z'))
  u=this.P.u;g.useProgram(this.P.p);g.bindVertexArray(this.va);g.uniformMatrix4fv(u.M,false,M);g.uniform3fv(u.E,c.e);g.uniform1f(u.mode,this.mode);g.uniform1f(u.view,this.shade);g.uniform1f(u.paint,1)
  ;['C','H','R','C2','H2','R2','K'].forEach((k,i)=>g.uniform1i(u[k],i));const bind=(i,t)=>{g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,t)}
  const bm=MATS.find(m=>m.id==this.brush);bind(3,this.tex[bm.id+'c']);bind(4,this.tex[bm.id+'nh']);bind(5,this.tex[bm.id+'r']);bind(6,this.mt);g.uniform4f(u.A2,bm.m,bm.d/1000,0,0)
  PARTS.forEach((p,i)=>{const pre=this.preview&&(this.sel.size?this.sel.has(i):i==0),m=MATS.find(m=>m.id==(pre?this.preview:this.mat[i])),o=this.over[i];bind(0,this.tex[m.id+'c']);bind(1,this.tex[m.id+'nh']);bind(2,this.tex[m.id+'r'])
   g.uniform4f(u.A,m.m*o.scale,m.d/1000*o.depth*o.scale,0,0);g.uniform1f(u.metal,m.metal||0);g.uniform1f(u.follow,this.follow?1:0);g.uniform1f(u.hot,this.shade?0:(this.sel.has(i)&&!this.preview?.45:0)+(this.hotSet?.has(i)?.7:0));const t=parseInt(o.tint.slice(1),16);g.uniform3f(u.tint,...[t>>16,t>>8&255,t&255].map(v=>Math.pow(v/255,2.2)))
   g.drawElements(g.TRIANGLES,p.count,g.UNSIGNED_INT,p.start*4)});g.activeTexture(g.TEXTURE0)}
 pick(px,py){const c=this.cam(),b=this.cv.getBoundingClientRect(),X=((px-b.left)/b.width*2-1)*c.a*c.f,Y=(1-(py-b.top)/b.height*2)*c.f,d=norm([0,1,2].map(i=>c.x[i]*X+c.y[i]*Y-c.z[i])),o=c.e;let best=1e9,hit=null
  PARTS.forEach((p,pi)=>{for(let i=p.start;i<p.start+p.count;i+=3){const a=I[i]*13,b1=I[i+1]*13,c1=I[i+2]*13,e1x=V[b1]-V[a],e1y=V[b1+1]-V[a+1],e1z=V[b1+2]-V[a+2],e2x=V[c1]-V[a],e2y=V[c1+1]-V[a+1],e2z=V[c1+2]-V[a+2]
   const hx=d[1]*e2z-d[2]*e2y,hy=d[2]*e2x-d[0]*e2z,hz=d[0]*e2y-d[1]*e2x,det=e1x*hx+e1y*hy+e1z*hz;if(Math.abs(det)<1e-9)continue;const f=1/det,sx=o[0]-V[a],sy=o[1]-V[a+1],sz=o[2]-V[a+2],u=f*(sx*hx+sy*hy+sz*hz);if(u<0||u>1)continue
   const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=f*(d[0]*qx+d[1]*qy+d[2]*qz);if(v<0||u+v>1)continue;const t=f*(e2x*qx+e2y*qy+e2z*qz);if(t>.01&&t<best){best=t;const w=1-u-v,m=k=>V[a+k]*w+V[b1+k]*u+V[c1+k]*v;hit={part:pi,s:[m(11),m(12)],
    // sheet units a metre, across and up
    k:PARTS[pi].slot<2?[.24/EAVE,.24/EAVE]:PARTS[pi].slot==5&&m(4)>.5?[.19/2.85,.19/2.85]:PARTS[pi].slot==4&&m(4)>.5?[.13/1.42,.13/1.42]:PARTS[pi].slot==2?[.04/(TAU*.085),.42/2.41]:PARTS[pi].slot==3?[.68/(TAU*1.15),.06/.91]:PARTS[pi].slot==5?[.28/(TAU*2.85),.012/.16]:[.26/(TAU*1.42),.02/.07],p:[m(0),m(1),m(2)]}}}});return hit}
 stroke(h,rad,str,soft,erase){const x=this.mx,S=1024,rx=h.k[0]*rad*S,ry=h.k[1]*rad*S;x.save();x.translate(h.s[0]*S,h.s[1]*S);x.scale(rx,ry);x.globalAlpha=str;const g=x.createRadialGradient(0,0,(1-soft)*.9,0,0,1),c=erase?'0,0,0':'255,255,255';g.addColorStop(0,`rgba(${c},1)`);g.addColorStop(1,`rgba(${c},0)`);x.fillStyle=g;x.beginPath();x.arc(0,0,1,0,7);x.fill();x.restore();this.sendMask()}
 project(p){const c=this.cam(),d=p.map((v,i)=>v-c.e[i]),q=k=>d[0]*c[k][0]+d[1]*c[k][1]+d[2]*c[k][2],z=-q('z'),b=this.cv;return[(q('x')/z/c.f/c.a*.5+.5)*b.clientWidth,(.5-q('y')/z/c.f*.5)*b.clientHeight,b.clientHeight/(z*c.f*2)]}
}
Object.assign(window,{MATS,PARTS,SLOTS,View})
}
