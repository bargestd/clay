// The ballast on the research page: a piece of track traced in one pixel shader, our own scan (Poly Haven gravel_stones,
// CC0) on it, a line down the middle with today's High on the left. It draws only when something changes. It shows the
// look; it says nothing about the cost in the game.
(function () {
  const cv = document.getElementById('ballast'); if (!cv) return;
  const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true });
  if (!gl) { document.getElementById('ballast-note').textContent = 'This browser has no WebGL2, so the viewer cannot draw.'; return; }
  const FS = `#version 300 es
precision highp float; out vec4 o; uniform vec2 R; uniform vec3 E; uniform vec2 A; uniform float split, tile, depth, sunH; uniform int way; uniform bool slopes, toe, loose;
uniform sampler2D C, H;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+19.7)); }
float box(vec3 p, vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
const float TOP=.45, HW=1.75, RUN=.68;            // the bank: its top over the ground, half its crest, its slope's run
bool now, far;                                          // left of the line: today's High
float bank(vec3 p){ vec2 n=normalize(vec2(TOP,RUN)); return max(p.y-TOP, dot(vec2(abs(p.x)-HW,p.y-TOP),n)); }
float metal(vec3 p){ float x=abs(p.x)-.7175; float y=p.y-TOP;
  return min(box(vec3(x,y-.195,0),vec3(.036,.02,99.)), min(box(vec3(x,y-.115,0),vec3(.009,.07,99.)), box(vec3(x,y-.045,0),vec3(.075,.012,99.)))); }
float sleeper(vec3 p){ p.z=mod(p.z,.6)-.3; return box(p-vec3(0,TOP-.06,0),vec3(1.3,.085,.13))-.008; }
float stones(vec3 p){ if(now||!loose||far) return 9.; vec2 c=floor(p.xz/.11), f=(fract(p.xz/.11)-.5)*.11; vec2 r=h2(c); float ax=abs((c.x+.5)*.11);
  float at=smoothstep(.3,.0,abs(ax-(HW+RUN+.05)))*.75+ (ax>1.35&&ax<HW+.05?.42:0.)+(ax<1.3?.07:0.)+(ax>HW&&ax<HW+RUN?.25:0.);
  if(h1(c+5.)>at) return .05; float base=ax<HW?TOP:max(0.,TOP-(ax-HW)*TOP/RUN); float s=mix(.014,.026,r.x); vec3 q=vec3(f.x-(r.x-.5)*.03,p.y-base-s*.45,f.y-(r.y-.5)*.03);
  float a=r.y*6.28; q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz; a=(r.x-.5)*1.4; q.xy=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xy;
  return (box(q,vec3(s,s*.62,s*.8))+ (abs(q.x)+abs(q.y)+abs(q.z)-s*1.75)*.35)*.6; }
int what; float map(vec3 p){ float d=p.y; what=0; float b=bank(p); if(b<d){d=b;what=1;} float m=metal(p); if(m<d){d=m;what=2;} float s=sleeper(p); if(s<d){d=s;what=3;} float t=stones(p); if(t<d){d=t;what=4;} return d; }
// the scan read shifted its own way in each cell of a grid fixed to the world, the cells' edges ragged: no repeat shows
vec2 shift(vec2 p){ p+=(texture(H,p*.37).r-.5)*.5; vec2 c=floor(p/.9),best=c; float d=9.; for(int i=0;i<9;i++){ vec2 k=c+vec2(i%3-1,i/3-1); float e=length(p/.9-k-h2(k)); if(e<d){d=e;best=k;} } return h2(best+3.)*7.; }
float ht(vec2 u,float l){ return clamp((textureLod(H,u,l).r-.4)*2.4,0.,1.); }
vec3 gravel(vec3 p, vec3 V, vec3 N, vec3 L, float lod, bool relief, out float edge){
  float tl=now?2.0:tile, dp=now?.03:depth; int w=now?1:way; vec3 T=normalize(cross(vec3(0,0,1),N)), B=vec3(0,0,1); T=-T;
  vec2 q=vec2(dot(p,T),p.z), s=shift(q), u=q/tl+s; vec3 v=vec3(dot(V,T),dot(V,B),dot(V,N)); vec2 d=-v.xy/max(v.z,.16)*dp/tl; float hit=1.;
  if(!relief) w=0;
  if(w==1){ vec2 k=u; vec2 d1=-v.xy/max(v.z,.3)*dp/tl; for(int i=0;i<2;i++) k=u+d1*(1.-ht(k,lod+1.)); u=k; }
  if(w>=2){ float n=mix(28.,10.,v.z), ph=ht(u,lod),pl=1.; hit=1.; vec2 k=u; for(int i=0;i<28;i++){ float hh=ht(k,lod); if(hh>=hit||float(i)>=n){ float a=pl-ph, b=hh-hit; float t=clamp(a/(a+b+1e-4),0.,1.); k-=d/n*(1.-t); hit+=(1.-t)/n; break; } ph=hh; pl=hit; hit-=1./n; k+=d/n; } u=k; }
  float e=exp2(lod)*1.5/1024.; float hc=ht(u,lod); vec2 g=vec2(ht(u+vec2(e,0),lod)-ht(u-vec2(e,0),lod),ht(u+vec2(0,e),lod)-ht(u-vec2(0,e),lod))*dp/(2.*e*tl);
  vec3 n=normalize(N*1.-(T*g.x+B*g.y)*.8); float sh=1.;
  if(w==3){ vec3 l=vec3(dot(L,T),dot(L,B),dot(L,N)); vec2 ds=l.xy/max(l.z,.2)*dp/tl; float m=0.; for(int i=1;i<=8;i++){ float t=float(i)/8.*(1.-hc); m=max(m,(ht(u+ds*t,lod)-hc-t)*(1.-float(i)/10.)); } sh=1.-clamp(m*7.,0.,1.); }
  edge=hc; vec3 col=pow(textureLod(C,u,lod).rgb,vec3(2.2))*vec3(2.5,2.36,2.2); float ao=w>=2?mix(.35,1.,hc):mix(.7,1.,hc);
  return col*(vec3(2.5,2.35,2.1)*max(dot(n,L),0.)*sh+vec3(.42,.5,.6)*ao*(.6+.4*n.y)); }
float sunlit(vec3 p, vec3 L){ float t=.02; for(int i=0;i<40;i++){ float d=map(p+L*t); if(d<.0008) return 0.; t+=max(d,.006); if(t>2.5) break; } return 1.; }
void main(){ vec2 f=gl_FragCoord.xy; now=f.x<split*R.x; if(abs(f.x-split*R.x)<1.) { o=vec4(1); return; }
  vec2 s=(f-.5*R)/R.y*1.15; vec3 F=vec3(sin(A.x)*cos(A.y),sin(A.y),cos(A.x)*cos(A.y)), X=normalize(cross(F,vec3(0,1,0))), Y=cross(X,F); vec3 D=normalize(F+s.x*X+s.y*Y), L=normalize(vec3(.75,sunH,.35));
  float t=0.; bool hit=false; for(int i=0;i<190;i++){ far=t>9.; float d=map(E+D*t); if(d<.0006*max(t,.4)){hit=true;break;} t+=d*.95; if(t>45.) break; }
  vec3 sky=mix(vec3(.62,.7,.78),vec3(.2,.36,.62),clamp(D.y*2.,0.,1.)), c=sky; 
  if(!hit&&D.y<0.){ t=-E.y/D.y; hit=t<400.; } if(hit){ vec3 p=E+D*t; map(p); int w=what; vec2 e=vec2(.0015,0); vec3 N=normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));
    float lod=max(0.,log2(t*1.15/R.y*1024./(now?2.:tile)/max(abs(dot(D,N)),.3))), ed; float S=sunlit(p+N*.004,L); 
    float past=abs(p.x)-(HW+RUN); bool spill=false;
    if(w==0&&!now&&toe&&past>0.&&past<.35){ vec3 g=gravel(p,-D,vec3(0,1,0),L,lod,true,ed); if(ed>.25+past*2.6){ c=g; spill=true; } }
    if(!spill){
    if(w==0){ float n=texture(H,p.xz*.11).r*.5+texture(H,p.zx*.9).r*.5; vec3 k=mix(vec3(.23,.15,.09),vec3(.33,.23,.14),n); c=k*(vec3(2.5,2.35,2.1)*max(L.y,0.)*S+vec3(.42,.5,.6)); }
    if(w==1){ bool flatTop=N.y>.95; vec3 n=flatTop?vec3(0,1,0):normalize(vec3(sign(p.x)*TOP,RUN,0)); c=gravel(p,-D,n,L,lod,flatTop||now||slopes,ed); vec3 a=gravel(p,-D,n,vec3(0,-1,0),lod,flatTop||now||slopes,ed); c=mix(a,c,S); }
    if(w==2){ bool head=p.y>TOP+.212; vec3 k=head?vec3(.55):vec3(.16,.085,.05)*(.7+.6*texture(H,p.zy*3.).r); c=k*(vec3(2.5,2.35,2.1)*max(dot(N,L),0.)*S+vec3(.5,.56,.64)*(.6+.4*N.y)); }
    if(w==3){ vec3 k=vec3(.31,.29,.25)*(.75+.4*texture(H,p.xz*1.7).r); c=k*(vec3(2.5,2.35,2.1)*max(dot(N,L),0.)*S+vec3(.42,.5,.6)*(.6+.4*N.y)); }
    if(w==4){ vec3 k=pow(textureLod(C,p.xz*.5+p.y,max(lod,1.)).rgb,vec3(2.2))*vec3(2.5,2.36,2.2)*(.75+.5*h1(floor(p.xz/.11)+9.)); c=k*(vec3(2.5,2.35,2.1)*max(dot(N,L),0.)*S+vec3(.42,.5,.6)*(.6+.4*N.y)); } }
    c=mix(c,sky,1.-exp(-t*.012)); }
  c*=.62; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1); }`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0,1); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p);
  const U = (n) => gl.getUniformLocation(p, n), W = window.ballast = { way: 3, tile: 2.3, depth: 0.055, slopes: true, toe: true, loose: true, sun: 0.75, split: 0.5, view: 'walk', yaw: 0, pitch: 0, ready: false };
  const VIEWS = W.views = { walk: [[3.6, 1.7, -1.5], -1.05, -0.42], kneel: [[2.75, 0.75, -0.6], -0.8, -0.3], down: [[1.9, 2.4, 0], -1.57, -1.45] };
  let left = 2, want = 0;
  const tex = (unit, src) => { const im = new Image(); im.onload = () => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (!--left) { W.ready = true; W.draw(); } };
    im.onerror = () => { document.getElementById('ballast-note').textContent = 'The scan did not load: open this page through a local server, not as a file.'; }; im.src = src; };
  W.draw = () => { if (left || want) return; want = requestAnimationFrame(() => { want = 0; const k = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(cv.clientWidth * k), h = Math.round(cv.clientHeight * k); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const v = VIEWS[W.view]; gl.viewport(0, 0, w, h); gl.uniform2f(U('R'), w, h); gl.uniform3fv(U('E'), v[0]); gl.uniform2f(U('A'), v[1] + W.yaw, Math.max(-1.5, Math.min(0.3, v[2] + W.pitch))); gl.uniform1i(U('C'), 0); gl.uniform1i(U('H'), 1); gl.uniform1i(U('way'), W.way);
    for (const n of ['split', 'tile', 'depth']) gl.uniform1f(U(n), W[n]); gl.uniform1f(U('sunH'), W.sun); for (const n of ['slopes', 'toe', 'loose']) gl.uniform1i(U(n), W[n] ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }); };
  tex(0, 'img/ballast-colour.jpg'); tex(1, 'img/ballast-height.jpg');
  let from = null; cv.onpointerdown = (e) => { const x = (e.offsetX) / cv.clientWidth; from = [e.clientX, e.clientY, W.yaw, W.pitch, Math.abs(x - W.split) < 0.03]; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = (e) => { if (!from) return; if (from[4]) W.split = Math.max(0, Math.min(1, e.offsetX / cv.clientWidth)); else { W.yaw = from[2] - (e.clientX - from[0]) * 0.004; W.pitch = from[3] + (e.clientY - from[1]) * 0.004; } W.draw(); }; cv.onpointerup = cv.onpointercancel = () => { from = null; };
  addEventListener('resize', W.draw);
})();
