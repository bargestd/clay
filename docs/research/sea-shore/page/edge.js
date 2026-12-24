// The edge of the wash, seen from a crouch: foam with a body, made of bubbles. WebGL2; helpers and sky from close.js.
//   lip      a rounded roll of foam pushed up the sand by the front, a centimetre and a half high, folded, casting a shadow
//   trail    the foam behind it, carried by the water and thinning into lace
//   left     what the falling water leaves on the sand: it stays where it lies, opens into holes and is the last to go
//   bubbles  caps of two sizes, each with its own rim, shade and point of sun; they pop one by one as the foam thins
class Edge extends Close {
  constructor(cv, base) { super(cv, base); this.split = 0; this.sun = 24; this.demo = { on: false }; this.flat = 0; this.relief = 1; this.stay = 1; this.t = 1.1; }
  async load() {
    await super.load(); const N = this.img.N, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true });
    const px = async (f) => { x.drawImage(await createImageBitmap(await (await fetch(`${this.base}/${f}.jpg`)).blob()), 0, 0, N, N); return x.getImageData(0, 0, N, N).data; }; const n = await px('dense_sand_nor_gl'), h = await px('dense_sand_disp'), o = new Uint8Array(N * N * 4); for (let k = 0; k < o.length; k += 4) { o[k] = n[k]; o[k + 1] = n[k + 1]; o[k + 2] = h[k]; o[k + 3] = 255; } this.sn = o;
  }
  /** a tile of packed bubbles: each cap's slope, its height, and a number of its own (when it pops) */
  bubbles(R, sizes, seed) {
    let sd = seed; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, o = new Float32Array(R * R * 4), C = 16, W = R / C, cell = Array.from({ length: C * C }, () => []), wr = (d) => d - R * Math.round(d / R);
    // big ones first, then smaller and smaller into the gaps; neighbours may press into each other by a sixth
    for (const [n, r0, r1] of sizes) for (let i = 0; i < n; i++) {
      const cx = rnd() * R, cy = rnd() * R, r = r0 + (r1 - r0) * rnd() ** 2, id = rnd(), gx = Math.floor(cx / W), gy = Math.floor(cy / W); let ok = true;
      for (let y = -2; y <= 2 && ok; y++) for (let x = -2; x <= 2 && ok; x++) for (const q of cell[((gy + y + C) % C) * C + (gx + x + C) % C]) { const a = wr(cx - q[0]), b = wr(cy - q[1]), m = (r + q[2]) * .84; if (a * a + b * b < m * m) { ok = false; break; } }
      if (!ok) continue; cell[gy * C + gx].push([cx, cy, r]); const e = Math.ceil(r);
      for (let y = -e; y <= e; y++) for (let x = -e; x <= e; x++) { const px = Math.floor(cx) + x, py = Math.floor(cy) + y, dx = px + .5 - cx, dy = py + .5 - cy, q = (dx * dx + dy * dy) / (r * r); if (q >= 1) continue; const h = Math.sqrt(1 - q), k = (((py + R) % R) * R + (px + R) % R) * 4; if (h <= o[k + 2]) continue; const g = 1 / (r * Math.max(h, .3)); o[k] = -dx * g; o[k + 1] = -dy * g; o[k + 2] = h; o[k + 3] = id; }
    }
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, R, R, 0, gl.RGBA, gl.FLOAT, o); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
  }
  view(as) { const k = this.near, m = (a, b) => a.map((q, i) => q + (b[i] - q) * k), w = as > 1.2; return { e: m(w ? [0, .62, 1.42] : [0, .78, 1.7], [.1, .27, .60]), c: m([0, 0, .02], [.06, 0, .25]), fy: w ? .6 : .76 }; }
  build() {
    super.build(); const gl = this.gl, { ENV, QV } = this; this.D = this.pair(640, 640); this.tU = this.bubbles(1024, [[70, 26, 46], [900, 12, 26], [9000, 6, 12], [60000, 2.6, 6]], 31); this.tS = this.tex(this.sn.length ** .5 / 2, this.sn.length ** .5 / 2, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, this.sn); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); this.sn = null;
    const FR = ENV + `uniform vec4 fr;uniform vec3 op;uniform sampler2D uD,uU,uS;const float DS=3.6;
float lob(float x,float c){return (vn(vec2(x*1.25+c*7.3,c*3.1))-.5)*.42+(vn(vec2(x*3.4+c*5.1,c*1.7+4.))-.5)*.15+(vn(vec2(x*9.+c*2.,c+9.))-.5)*.045;}
float front(float x){return fr.x+mix(lob(x,fr.y),lob(x,fr.y+1.),fr.z);}
// the roll of foam: across it (d behind the front) and along it
float roll(vec2 p,float d,out float w){float s=vn(vec2(p.x*5.+fr.y,t*.35)),up=fr.w;w=mix(.022,.085,up)*(.45+1.1*s*s);float q=clamp(d/w,0.,1.);float h=mix(.0035,.0165,up)*(.35+1.1*vn(vec2(p.x*4.3+fr.y*2.,t*.22))*(.6+.7*vn(vec2(p.x*13.,fr.y+t*.5))))*sqrt(max(0.,1.-pow(abs(q*2.-1.),2.2)));float q2=clamp((d-w*.8)/(w*1.5),0.,1.);h=max(h,mix(.001,.0075,up)*(.3+vn(vec2(p.x*7.+3.,d*9.-t*.4)))*sin(3.1416*q2));return h*(1.+.75*(vn(p*vec2(27.,34.)+t*.2)-.5)+.4*(vn(p*vec2(61.,70.)-t*.2)-.5));}
`;
    this.pLeft = this.prog(QV, FR + `in vec2 uv;out vec4 o;uniform float dt;void main(){vec2 p=(uv-.5)*DS;vec4 s=texture(uD,uv);float d=front(p.x)-p.y;
if(d>0.){float w;roll(p,d,w);float on=smoothstep(.0,.012,d)*(1.-smoothstep(w,w*3.2+.05,d));s.r=max(s.r*exp(-dt*7.),on*mix(.42+.62*vn(vec2(p.x*2.1+fr.y,p.y*4.6)),.62,fr.w));s.r=max(s.r,.52*exp(-d*2.6)*smoothstep(.35,.7,vn(vec2(p.x*2.6+fr.y*3.,p.y*2.2))));s.g=0.;s.b=1.;}
else{s.g+=dt;s.r=max(0.,s.r-dt*(s.r>.62?.30:.062+.05*smoothstep(.35,.1,s.r))/op.z);s.b=max(.0,s.b-dt*(s.b>.55?.16:.022));}o=s;}`);
    this.pEd = this.prog(FR + `in vec2 a;out vec2 w;out float hh;void main(){vec2 p=vec2(a.x*.62,a.y*.62+.42);w=p;float d=front(p.x)-p.y,q,h=0.;if(d>0.){h=op.x>.5?0.:roll(p,d,q)*op.y+min(d*.02,.02);}else if(op.x<.5)h=texture(uD,p/DS+.5).r*.003*op.y;hh=h;gl_Position=VP*vec4(p.x,h,p.y,1);}`, FR + `in vec2 w;in float hh;out vec4 o;
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void add(inout vec3 acc,vec2 p,vec2 dx,vec2 dy,float L,float a,float ang,float sp){mat2 m=R(ang);vec4 s=textureGrad(uR,m*p/L+vec2(sp*t/L,.37*ang),m*dx/L,m*dy/L);acc.xy+=(s.xy*m)*a;acc.z+=a*a*max(0.,s.z-dot(s.xy,s.xy));}
// bubbles at p where the foam has density f: slope, height, how much of it is still there
vec4 bub(vec2 p,float f,vec2 dx,vec2 dy){vec4 A=textureGrad(uU,p/.105,dx/.105,dy/.105);vec2 q=R(1.1)*p/.052+.37;vec4 B=textureGrad(uU,q,R(1.1)*dx/.052,R(1.1)*dy/.052);vec2 wq=p+(vec2(vn(p*4.),vn(p*4.+9.))-.5)*.10;float la=clamp((textureGrad(uF_,wq*1.7,dx*1.7,dy*1.7).g*.62+textureGrad(uF_,R(.8)*wq*4.1+.2,dx*4.1,dy*4.1).r*.38-.12)*1.35,0.,1.);
float cv=f*1.34-(1.-la)*1.12+.02;float a=smoothstep(-.03,.05,cv-A.a*.34),b=smoothstep(-.03,.05,cv+.10-B.a*.42);vec2 s=mix(B.xy*R(1.1),A.xy,a);return vec4(s,mix(B.z*.75,A.z,a),max(a*step(-1.,A.z),b*step(-1.,B.z)));}
void main(){vec2 p=w,dx=dFdx(p),dy=dFdy(p);float F=front(p.x),d=F-p.y;vec4 D=texture(uD,p/DS+.5);vec3 P=vec3(p.x,hh,p.y),V=eye-P;float dist=length(V);V/=dist;bool wa=d>0.;float slope=(front(p.x+.01)-front(p.x-.01))/.02;
// sand: the scan at two scales, wet under and after the water
vec2 su=p/.42;vec3 sc=mix(textureGrad(uB,su,dx/.42,dy/.42).rgb,textureGrad(uB,R(2.1)*p/.37+.3,dx/.37,dy/.37).rgb,smoothstep(.35,.65,vn(p*3.1)));vec3 nt=textureGrad(uS,su,dx/.42,dy/.42).rgb;vec2 sn=(nt.xy-.5)*2.6;sc=mix(vec3(dot(sc,vec3(.3,.6,.1))),sc,.62)*vec3(1.02,.98,.95)*(.80+.5*nt.z);float wet=wa?1.:D.b;sc=pow(sc,vec3(1.+.55*wet))*mix(1.15,.62,wet);float glos=smoothstep(.5,.95,wet);
vec3 c;vec3 nS=normalize(vec3(-sn.x*.55*(1.-.75*glos),1.,sn.y*.55*(1.-.75*glos)));float nl=max(dot(nS,sunD),0.);
float w0,sd=1.;vec2 toS=-sunD.xz/sunD.y;{float m=0.;for(int i=1;i<6;i++){vec2 q=p-toS*float(i)*.0045;float e=front(q.x)-q.y;if(e>0.&&op.x<.5){float hq=roll(q,e,w0)*op.y+e*.02;m+=.2*smoothstep(-.004,.006,hq-hh-float(i)*.0045);}}sd=1.-.40*m*(wa?.3:1.);}
vec3 amb=vec3(.42,.53,.66);
if(!wa){c=sc*(sunC*nl*sd+amb*.62);vec3 r=reflect(-V,nS);float rg=mix(.5,.05,glos);c+=sky(vec3(r.x,abs(r.y),r.z),rg)*fres(max(dot(nS,V),0.))*glos*.95;c+=sunC*pow(max(dot(r,sunD),0.),mix(20.,500.,glos))*glos*3.*sd;vec2 gc=floor(p*620.),gf=fract(p*620.)-.5;float gr=h21(gc),fl=step(.9965,gr)*smoothstep(.34,.12,length(gf-vec2(h21(gc+11.)-.5,h21(gc+5.)-.5)*.3));c*=1.+(h21(floor(p*1500.))-.5)*.34*smoothstep(1.5,.4,length(fwidth(p))*1500.);c+=sunC*fl*pow(max(0.,dot(normalize(vec3(h21(gc+3.)-.5,.8,h21(gc+7.)-.5)),normalize(V+sunD))),90.)*(1.-glos)*2.2;}
else{vec3 A=vec3(0);add(A,p-vec2(0.,F*.5),dx,dy,.74,.045,.25,.10);add(A,p-vec2(0.,F*.6),dx,dy,.41,.045,-.8,.09);add(A,p,dx,dy,.16,.035,.5,.07);add(A,p,dx,dy,.11,.028,-1.3,.06);float df=smoothstep(0.,.12,d);vec2 sl=A.xy*df*(op.x>.5?.8:1.);vec3 n=normalize(vec3(-sl.x,1.,-sl.y));float dep=d*.058+.002;vec3 T=refract(-V,n,.75);vec2 q=p+T.xz/max(-T.y,.3)*dep;vec2 bx=clamp(dFdx(q),-.01,.01),by=clamp(dFdy(q),-.01,.01);vec3 s2=pow(mix(textureGrad(uB,q/.62,bx/.62,by/.62).rgb,textureGrad(uB,R(2.1)*q/.37+.3,bx/.37,by/.37).rgb,smoothstep(.35,.65,vn(q*3.1))),vec3(1.55))*.68;s2=mix(vec3(dot(s2,vec3(.3,.6,.1))),s2,.62);
float ca=.5/(abs(1.-.85*texture(uR,q/.9+vec2(t*.05,0.)).w)+.30)+.5/(abs(1.-.85*texture(uR,R(1.7)*q/.55+t*.04).w)+.30);float cf=smoothstep(.01,.05,dep);s2*=sunC*mix(.72,.30+.40*ca,cf)*sd+amb*.6;vec3 tr=exp(-vec3(5.2,2.0,2.5)*dep*2.6);c=s2*tr+vec3(.10,.27,.24)*(1.-tr)*1.35;vec3 r=reflect(-V,n);float rg=sqrt(A.z)*df;float cn=max(dot(n,V),0.);c=mix(c,sky(vec3(r.x,abs(r.y)+.01,r.z),rg),fres(cn));vec3 H=normalize(V+sunD);vec2 dh=-H.xz/H.y-sl;float s_=rg*rg*1.1+.00020,E=exp(-dot(dh,dh)/s_)/(3.1416*s_);c+=sunC*min(fres(max(dot(H,V),0.))*E/(4.*pow(H.y,4.)*max(cn,.1))*.4,16.);}
// foam
float f=D.r,rw=0.;vec2 fp=p,ms=vec2(0);if(wa){float w1;float h0=roll(p,d,w1);const float e=.004;float a;ms=vec2(roll(p+vec2(e,0),front(p.x+e)-p.y,a)-roll(p-vec2(e,0),front(p.x-e)-p.y,a),roll(p+vec2(0,e),d-e,a)-roll(p-vec2(0,e),d+e,a))/(2.*e)*op.y;ms*=smoothstep(.0,.004,d);rw=smoothstep(.0,.006,d)*(1.-smoothstep(w1*.85,w1*2.4,d));
f=max(rw*mix(.92,1.05,fr.w),(.92*exp(-d*2.3)+.16)*smoothstep(.20,.62,vn(vec2(p.x*2.3+fr.y*4.,(p.y-F*.8)*3.6))*.75+vn(vec2(p.x*6.,(p.y-F*.8)*8.))*.25));f*=smoothstep(.0,.006,d);f=max(f,D.r*smoothstep(.05,.0,d));fp=p-vec2(0.,F*.8);}
if(op.x>.5){float la=textureGrad(uF_,(p-vec2(0.,F))*.9,dx*.9,dy*.9).g;float m=wa?smoothstep(.35,.7,la+.55*exp(-d*5.)-.25)*smoothstep(1.1,.2,d):0.;c=mix(c,vec3(.80,.83,.85)*1.25,m*.9);}
else if(f>.02){vec4 b=bub(fp,min(f,1.),dx,dy);float m=clamp(b.w,0.,1.);if(m>.01){float fw=clamp(1.-length(dx)*95.,.0,1.);vec3 n=normalize(vec3(-ms.x*1.1+b.x*.55*(.2+.8*fw),1.,-ms.y*1.1+b.y*.55*(.2+.8*fw)));float nl2=dot(n,sunD),wr=max((nl2+.42)/1.42,0.),ao=mix(mix(.86,.52,fw),1.,smoothstep(0.,.55,b.z))*mix(.78,1.,smoothstep(.0,.008,hh));float th=smoothstep(.25,.9,f);vec3 fc=vec3(.90,.91,.90)*(sunC*.40*wr*mix(sd,1.,.55*float(!wa))+amb*.60*(.55+.45*n.y))*ao;fc+=sunC*vec3(.9,.95,.88)*.055*(1.-b.z);
// a thin foam is clear caps: the ground shows through their middles, their rims stay
float rim=pow(1.-b.z,1.6);float op_=mix(.22+.78*rim,mix(.97,.80+.17*rim,fw),th);vec3 r=reflect(-V,n);fc+=sky(vec3(r.x,abs(r.y),r.z),.1)*fres(max(dot(n,V),0.))*.6;vec3 cb=mix(c*.94,fc,op_*m);cb+=sunC*(pow(max(dot(r,sunD),0.),320.)*14.+pow(max(dot(r,sunD),0.),30.)*.16)*m*sd*(.35+.65*fw);c=cb;}}
o=vec4(c,1);}`);
  }
  tick(dt) {
    dt = Math.min(dt, .034) * this.slow; this.t += dt; const T = 7.2, u = this.t / T, k = Math.floor(u), p = u - k, s = p < .36 ? 1 - (1 - p / .36) ** 2 : p < .43 ? 1 : 1 - ((p - .43) / .57) ** 1.6, gl = this.gl;
    this.fr = [-.95 + 1.36 * s, k % 97, Math.min(1, Math.max(0, (p - .78) / .22)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (p - .78) / .22))), p < .36 ? 1 : Math.max(0, 1 - (p - .36) / .12)]; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.none);
    this.use(this.pLeft, { uD: this.D[0].t }, { fr: this.fr, op: [this.flat, this.relief, this.stay], t: this.t % 3600, dt }); this.pass(this.D[1]); this.D.reverse();
  }
  draw() {
    this.size(); const gl = this.gl, VP = this.cam(), { e } = this.C, a = this.sun * Math.PI / 180, az = -2.35, lo = Math.max(0, 1 - this.sun / 40), [A] = this.sc;
    const U = { VP, eye: e, sunD: [Math.cos(a) * Math.cos(az), Math.sin(a), Math.cos(a) * Math.sin(az)], sunC: [3.3, 3.0 - .9 * lo, 2.6 - 1.5 * lo], t: this.t % 3600, ob: [99, 99, 99, .1], res: [this.w, this.h], split: 0, fr: this.fr ?? [0, 0, 0, 0], op: [this.flat, this.relief, this.stay] };
    gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); gl.clearColor(.5, .6, .7, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    this.use(this.pEd, { uR: this.tR, uF_: this.tF, uB: this.tB, uD: this.D[0].t, uU: this.tU, uS: this.tS }, U); gl.bindVertexArray(this.grid.a); gl.drawElements(gl.TRIANGLES, this.grid.n, gl.UNSIGNED_INT, 0);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.none); const [b0, b1] = this.bl; this.use(this.pBr, { uC: A.t }, { br: 1 }); this.pass(b0); for (const k of [1, 2.4]) { this.use(this.pBr, { uC: b0.t }, { br: 0, dir: [k / b0.w, 0] }); this.pass(b1); this.use(this.pBr, { uC: b1.t }, { br: 0, dir: [0, k / b0.h] }); this.pass(b0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); this.use(this.pOut, { uC: A.t, uH: b0.t }, U); gl.drawArrays(gl.TRIANGLES, 0, 3); this.frame++;
  }
}
window.Edge = Edge;
