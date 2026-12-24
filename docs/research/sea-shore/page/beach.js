// The live beach of the findings page: a 16 x 11 m patch of shore, WebGL2, no library.
// It is a working sketch of the behaviour proposed for the game, not the game's look:
//   water  a nonlinear shallow-water step on a 5 cm grid (local-inertial fluxes, wetting and drying), driven at its seaward
//          edge by a train of bores; foam is made where the front is steep, carried by the flow, and left on the sand
//   sand   a 1 cm height map of what has pressed it: prints with rims, crumbling when dry, crisp when damp, filled and
//          wiped by the wash; how wet it is; the foam stranded on it
//   scans  CC0 sands from ambientCG (Ground080) and Poly Haven, laid with a hex sampler so no tile shows
class Beach {
  constructor(cv, base) {
    this.cv = cv; this.base = base; this.t = 0; this.mode = 'foot'; this.rain = 0; this.sun = 27; this.near = 0; this.pan = 0; this.spark = 1; this.swell = 1; this.kind = -1; this.run = true;
    this.st = []; this.drops = []; this.ball = null; this.walk = null; this.side = 1; this.frame = 0; this.auto = { on: true, x: -7, z: 5.6, n: 0, t: 0 };
    const gl = this.gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('This demo needs WebGL2 with float targets.');
    this.NX = 320; this.NZ = 220; const sm = Math.min(screen.width, screen.height) < 700; this.SX = sm ? 960 : 1600; this.SZ = sm ? 660 : 1100;
  }
  static async make(cv, base) { const b = new this(cv, base); await b.load(); b.build(); return b; }

  async load() {
    const N = 512, names = ['ground080', 'dense_sand', 'damp_beach_sand', 'coast_sand_03'], c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d', { willReadFrequently: true });
    const px = async (f) => { const r = await fetch(`${this.base}/${f}.jpg`); const b = await createImageBitmap(await r.blob()); x.drawImage(b, 0, 0, N, N); return x.getImageData(0, 0, N, N).data; };
    const alb = new Uint8Array(N * N * 4 * 4), nrm = new Uint8Array(N * N * 4 * 4);
    await Promise.all(names.map(async (n, i) => {
      const d = await px(n + '_diff'), h = await px(n + '_disp'), m = await px(n + '_nor_gl'), o = i * N * N * 4;
      for (let k = 0; k < N * N * 4; k += 4) { alb[o + k] = d[k]; alb[o + k + 1] = d[k + 1]; alb[o + k + 2] = d[k + 2]; alb[o + k + 3] = h[k]; nrm[o + k] = m[k]; nrm[o + k + 1] = m[k + 1]; nrm[o + k + 2] = h[k]; nrm[o + k + 3] = 255; }
    }));
    const foam = new Uint8Array(N * N * 4), F = [];
    for (const f of ['foam_sparse', 'foam_mid', 'foam_dense']) F.push(await px(f));
    for (let k = 0; k < N * N; k++) { for (let j = 0; j < 3; j++) foam[k * 4 + j] = F[j][k * 4]; foam[k * 4 + 3] = 255; }
    this.img = { N, alb, nrm, foam };
  }

  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;precision highp sampler2DArray;\n' + s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h) + s.split('\n').slice(0, 3).join('|')); gl.attachShader(p, h);
    }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const q = gl.getActiveUniform(p, i).name; u[q.replace('[0]', '')] = gl.getUniformLocation(p, q); }
    return { p, u };
  }
  tex(w, h, ifmt, fmt, type, filt, data = null) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  }
  fbo(t, d) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f; }
  pair(w, h) { const gl = this.gl, m = () => { const t = this.tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR); return { t, f: this.fbo(t), w, h }; }; return [m(), m()]; }

  build() {
    const gl = this.gl, { N, alb, nrm, foam } = this.img;
    const arr = (ifmt, data) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, ifmt, N, N, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D_ARRAY, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
    this.tA = arr(gl.SRGB8_ALPHA8, alb); this.tN = arr(gl.RGBA8, nrm);
    this.tF = this.tex(N, N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, foam); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // small wind ripples: height, its slope and its curvature, from a sum of waves that tiles over 2 m
    const R = 256, rp = new Float32Array(R * R * 4); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const W = []; for (let i = 0; i < 34; i++) { const n = 3 + Math.floor(rnd() * 20), th = rnd() * 6.283; const a = Math.round(n * Math.cos(th)), b = Math.round(n * Math.sin(th)); if (a || b) W.push([a, b, rnd() * 6.283, 1 / (1 + (a * a + b * b) * .035)]); }
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { let h = 0, hx = 0, hz = 0, l = 0; for (const [a, b, p, m] of W) { const q = 6.283185 * (a * i / R + b * j / R) + p, s = Math.sin(q), c = Math.cos(q), ka = a * 3.14159, kb = b * 3.14159; h += m * s; hx += m * ka * c; hz += m * kb * c; l -= m * (ka * ka + kb * kb) * s; } const o = (j * R + i) * 4; rp[o] = h; rp[o + 1] = hx; rp[o + 2] = hz; rp[o + 3] = l; }
    const hf = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, hf); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, R, R, 0, gl.RGBA, gl.FLOAT, rp); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); this.tR = hf;
    this.W = this.pair(this.NX, this.NZ); this.Fl = this.pair(this.NX, this.NZ); this.S = this.pair(this.SX, this.SZ);

    const COM = `
const vec2 P=vec2(16.,11.);
float bedZ(vec2 p){return (p.y-5.)*.062+.016*(sin(p.x*.7854+.6)+.6*sin(p.x*1.9635+2.1))*smoothstep(1.,5.,p.y)+.05*smoothstep(8.,10.6,p.y);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){float n=h21(p);return vec2(n,h21(p+n+3.1));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
vec2 uvOf(vec2 p){return vec2(p.x/P.x+.5,p.y/P.y);}
vec2 posOf(vec2 uv){return vec2((uv.x-.5)*P.x,uv.y*P.y);}
`;
    const QV = `const vec2 q[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 uv;void main(){uv=q[gl_VertexID]*.5+.5;gl_Position=vec4(q[gl_VertexID],0,1);}`;
    this.pFlux = this.prog(QV, COM + `in vec2 uv;out vec4 o;uniform sampler2D uW,uF,uS;uniform float dt;
float B(vec2 u){return bedZ(posOf(u))+texture(uS,u).r;}
void main(){vec2 e=1./vec2(textureSize(uW,0));float dx=P.x*e.x;vec4 w=texture(uW,uv),f=texture(uF,uv);float b=B(uv),h=b+w.r;vec4 F;
vec2 D[4]=vec2[4](vec2(-1,0),vec2(1,0),vec2(0,-1),vec2(0,1));
float sp=length(w.ba),fr=1./(1.+dt*(.25+.018*sp/max(w.r,.004)));
for(int i=0;i<4;i++){vec2 u=uv+D[i]*e;float bn=B(u),hn=bn+texture(uW,u).r;float dep=max(max(h,hn)-max(b,bn),0.);
F[i]=max(0.,f[i]*fr+dt*9.81*min(dep,.6)*(h-hn)/dx);if(u.y<0.||u.y>1.)F[i]=0.;}
float s=(F.x+F.y+F.z+F.w)*dt/dx;F*=min(1.,w.r/max(s,1e-6));o=F;}`);
    this.pWat = this.prog(QV, COM + `in vec2 uv;out vec4 o;uniform sampler2D uW,uF,uS;uniform float dt,t,sw;uniform vec4 st[16];uniform int nst;
void main(){vec2 e=1./vec2(textureSize(uW,0));float dx=P.x*e.x;vec4 w=texture(uW,uv),f=texture(uF,uv);
float il=texture(uF,uv-vec2(e.x,0)).y,ir=texture(uF,uv+vec2(e.x,0)).x,id=texture(uF,uv-vec2(0,e.y)).w,iu=texture(uF,uv+vec2(0,e.y)).z;
float d=max(0.,w.r+dt/dx*(il+ir+id+iu-f.x-f.y-f.z-f.w));vec2 p=posOf(uv);
vec2 v=.5*vec2(il-f.x+f.y-ir,id-f.z+f.w-iu)/max(.5*(d+w.r),.006);v=clamp(v,-3.,3.)*smoothstep(.0005,.004,d);
float fo=texture(uW,uv-v*dt/P).g;
// what comes in from the sea: bores some 6 s apart, none like the last, each a little early or late along the shore
float ph=t/6.4+.028*sin(p.x*.3927+1.3)+.014*sin(p.x*1.178+t*.05),k=floor(ph),q=(ph-k)*6.4,am=sw*(.17+.2*h21(vec2(k,3.7)))*(.7+.6*vn(vec2(p.x*.35+k*9.,k)));
float lv=am*smoothstep(0.,.3,q)*exp(-q*.55)-.012,edge=1.-smoothstep(.15,.6,p.y),b=bedZ(p);
d=mix(d,max(0.,lv-b),edge*min(1.,dt*22.));fo=max(fo,edge*smoothstep(0.,.15,q)*exp(-q*3.2)*(.55+.7*vn(vec2(p.x*2.3,t*1.5))));
// steep front: air is beaten in
float hx=texture(uW,uv+vec2(e.x,0)).r-texture(uW,uv-vec2(e.x,0)).r,hz=texture(uW,uv+vec2(0,e.y)).r-texture(uW,uv-vec2(0,e.y)).r;
float steep=length(vec2(hx,hz))/(2.*dx),sp=length(v);
fo=max(fo,smoothstep(.12,.42,steep)*smoothstep(.25,.9,sp)*smoothstep(.002,.012,d));
fo*=exp(-dt*(.14+.5*smoothstep(.02,0.,d)));
// the sand drinks the last of it
d=max(0.,d-dt*(.0012+.004*smoothstep(4.6,6.5,p.y)));
for(int i=0;i<nst;i++){vec4 s=st[i];float r=abs(s.w)<1.5?.13:abs(s.w)<2.5?.12:abs(s.w)<3.5?.16:.3;vec2 q2=p-s.xy;float l=length(q2)/r;if(l<3.&&d>.004){float a=min(d*.45,abs(s.w)>3.5?.09:.022);d=max(0.,d+a*(exp(-(l-1.5)*(l-1.5)*5.)*.42-exp(-l*l*1.6)));fo=max(fo,.5*(.5+.8*vn(p*22.+t))*exp(-(l-1.2)*(l-1.2)*3.)*smoothstep(.01,.05,d));}}
o=vec4(d,clamp(fo,0.,1.3),v);}`);
    this.pSand = this.prog(QV, COM + `in vec2 uv;out vec4 o;uniform sampler2D uW,uS;uniform float dt,t,rain;uniform vec4 st[16];uniform int nst;
float sg(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
void main(){vec2 e=1./vec2(textureSize(uS,0));vec4 s=texture(uS,uv),w=texture(uW,uv);vec2 p=posOf(uv);
float d=w.r,sp=length(w.ba);
float under=smoothstep(.0015,.005,d);
s.g=max(s.g-dt*(.02+.03*vn(p*3.)+.05*smoothstep(5.6,7.5,p.y)),under);
s.a=max(s.a*exp(-dt*.16),w.g*smoothstep(.014,.002,d)*step(.0004,d)*.95);if(d>.02)s.a*=exp(-dt*4.);
// the wash carries sand into the hollows and planes the rims off
s.r*=exp(-dt*under*(.12+sp*1.5));s.b*=exp(-dt*(under*(.2+sp*1.2)+.004));
// dry sand cannot hold a wall: it slumps
float n=texture(uS,uv+vec2(e.x,0)).r+texture(uS,uv-vec2(e.x,0)).r+texture(uS,uv+vec2(0,e.y)).r+texture(uS,uv-vec2(0,e.y)).r-4.*s.r;
s.r+=n*clamp(dt*(mix(2.4,.1,smoothstep(.05,.5,s.g))*smoothstep(.0035,.009,abs(n))+under*sp*9.),0.,.2);
if(rain>0.){vec2 c=floor(p/.035),r=h22(c+floor(t*9.)*1.7);if(r.x<.012*rain){float l=length(p-(c+.25+.5*h22(c+9.))*.035)/.011;s.r-=.0022*exp(-l*l)*(1.-under);s.r+=.0008*exp(-(l-1.5)*(l-1.5)*4.)*(1.-under);}s.g=max(s.g,min(s.g+dt*rain*.3,.62));}
float dry=1.-smoothstep(.05,.6,s.g);
for(int i=0;i<nst;i++){vec4 q=st[i];vec2 l=p-q.xy;float cs=cos(q.z),sn=sin(q.z);l=vec2(l.x*cs+l.y*sn,-l.x*sn+l.y*cs);float k=abs(q.w),sd,dp,wob=(vn(p*38.)-.5)*.012*(.4+dry);
if(k<1.5){l.x*=sign(q.w);float a=length((l-vec2(.003,-.082))/vec2(.031,.038))-1.,b=length((l-vec2(-.004+.014*smoothstep(-.05,.05,l.y),.045))/vec2(.042,.062))-1.;float c=sg(l-vec2(.014,-.02),vec2(.014,.06))/.03;sd=min(min(a*.034,b*.05),c*.03);
for(int j=0;j<5;j++){float jf=float(j);vec2 tc=vec2(-.034+jf*.0165,.124-jf*jf*.0024-.002*jf);float tr=j==0?.0155:.0098;sd=min(sd,length((l-tc)*vec2(1.,.85))-tr);}
dp=mix(.012,.027,dry)*(.8+.45*smoothstep(.02,-.06,l.y)+.2*smoothstep(.1,.14,l.y));}
else if(k<2.5){float r=length(l/vec2(.062,.07));sd=(r-1.)*.062;float fr=length((l-vec2(0.,-.028))/vec2(.026,.05))-1.;dp=.05*mix(.6,1.,dry)*(1.-.55*smoothstep(.2,-.3,fr));}
else if(k<3.5){sd=sg(l,vec2(.1,.05));float tr=smoothstep(-.3,.3,sin(l.x*62.)*sin((l.y+abs(l.x)*.7+q.x*.2+q.y)*52.));dp=mix(.014,.034,dry)*(.72+.35*tr);}
else{sd=length(l)-.115;dp=.06*smoothstep(1.3,0.,length(l)/.115)+.01;}
if(k<3.5||q.w>0.){sd+=wob;float so=mix(.006,.019,dry);float in_=1.-smoothstep(-so,so*.4,sd),rm=exp(-pow((sd-so*1.2)/(so*1.1),2.))*mix(.004,.011,dry)*(1.-in_);
s.r=mix(s.r,min(s.r,-dp*(1.-under*.35)),in_);s.r=max(s.r,rm*(k>2.5&&k<3.5&&abs(l.y)>.045?0.:1.)+s.r*(1.-step(.0005,rm)*.5));s.b=max(s.b,in_+.7*step(.001,rm));}}
s.r=clamp(s.r,-.09,.03);o=s;}`);

    const CAM = `uniform mat4 VP;uniform vec3 eye,sunD,sunC,skyC;uniform float kind,rain,t;`;
    const SMP = `uniform sampler2D uW,uS,uF_,uR;uniform sampler2DArray uA,uN;
// (B-spline: the 5 cm cells do not show)
vec4 bic(sampler2D s,vec2 uv){vec2 z=vec2(textureSize(s,0)),p=uv*z-.5,i=floor(p),f=p-i;vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=2./3.-.5*f*f*(2.-f),w3=f*f*f/6.,w2=1.-w0-w1-w3,g0=w0+w1,g1=w2+w3,a=(i-.5+w1/g0)/z,b=(i+1.5+w3/g1)/z;
return g0.y*(g0.x*texture(s,a)+g1.x*texture(s,vec2(b.x,a.y)))+g1.y*(g0.x*texture(s,vec2(a.x,b.y))+g1.x*texture(s,b));}
vec3 sky(vec3 r){float y=max(r.y,0.);return skyC*mix(vec3(1.25,1.2,1.12),vec3(.42,.62,.95),pow(y,.45))*(1.+.35*smoothstep(.4,.75,vn(r.xz/(y+.25)*1.7+3.)*.65+vn(r.xz/(y+.25)*4.3)*.35)*smoothstep(0.,.2,y));}`;
    const GV = COM + `in vec2 a;out vec3 w;uniform sampler2D uW,uS;uniform mat4 VP;uniform float wat;void main(){vec2 u=uvOf(a);float y=bedZ(a)+textureLod(uS,u,0.).r;if(wat>.5){y+=textureLod(uW,u,0.).r+.0015;}w=vec3(a.x,y,a.y);gl_Position=VP*vec4(w,1);}`;
    this.pLand = this.prog(GV, COM + CAM + SMP + `in vec3 w;out vec4 o;
// hex cells, three samples blended by height, so the tile never shows
void hexa(vec2 p,float sc,out vec2 u[3],out vec3 b){vec2 q=p/sc*1.6;vec2 s=vec2(q.x-q.y*.57735,q.y*1.1547),i=floor(s),f=fract(s);float z=1.-f.x-f.y;vec2 c0,c1,c2;if(z>0.){c0=i;c1=i+vec2(0,1);c2=i+vec2(1,0);b=vec3(z,f.y,f.x);}else{c0=i+1.;c1=i+vec2(1,0);c2=i+vec2(0,1);b=vec3(-z,1.-f.y,1.-f.x);}
u[0]=p/sc+h22(c0+11.);u[1]=p/sc+h22(c1+11.);u[2]=p/sc+h22(c2+11.);}
void lay(vec2 p,int L,float sc,vec2 dx,vec2 dy,out vec4 al,out vec3 nh){vec2 u[3];vec3 b;hexa(p,sc,u,b);vec4 A=vec4(0);vec3 M=vec3(0);float tw=0.;for(int i=0;i<3;i++){vec4 a=textureGrad(uA,vec3(u[i],L),dx/sc,dy/sc);vec3 n=textureGrad(uN,vec3(u[i],L),dx/sc,dy/sc).xyz;float k=pow(b[i],5.)*(.25+a.a);A+=a*k;M+=n*k;tw+=k;}al=A/tw;nh=M/tw;nh.xy=nh.xy*2.-1.;}
// single grains that flash: one possible grain to a 6 cm cell, fixed to the sand, with its own tilt. It shows only while that
// tilt is the mirror of sun and eye, so it lights and dies as you move and stays put while you stand. Most are faint, a few bright
uniform float ppx,spk;
float glint(vec2 p,vec3 H,mat2 inv){vec2 g=p/.06,i=floor(g);vec2 at=.2+.6*h22(i+3.),sl=(h22(i*1.7+31.)+h22(i*2.3+71.)-1.)*.9;float d=length(inv*((fract(g)-at)*.06));vec2 k=sl-H.xz/max(H.y,.05);float a=max(0.,1.-dot(k,k)/.0042);return a*a*(1.-smoothstep(.5,1.3,d/ppx));}
void main(){vec2 p=w.xz,uv=uvOf(p);vec4 s=texture(uS,uv);vec4 wt=bic(uW,uv);vec2 e=1./vec2(textureSize(uS,0));vec2 dx=dFdx(p),dy=dFdy(p);float px=max(length(dx),length(dy));
float n1=vn(p*.55+2.),n2=vn(p*2.1+7.);
// which sand: dry and trodden high up, packed lower down, smooth where the wash runs; shell in drifts
float hi=p.y+(n1-.5)*1.6+(n2-.5)*.5;float a0=smoothstep(6.6,8.,hi),a2=1.-smoothstep(5.4,6.7,hi),a3=smoothstep(.66,.74,n1*.6+vn(p*3.3+40.)*.4)*.0;if(kind>=0.){float up=smoothstep(5.8,6.9,hi);a0=mix(0.,kind<.5?1.:0.,up);a2=mix(a2,0.,up)*(1.-step(1.5,kind)*step(kind,1.9));a3=kind>2.5?up:0.;}float a1=max(0.,1.-a0-a2-a3);
vec4 al=vec4(0),A;vec3 nh=vec3(0),M;
if(a0>.01){lay(p,0,2.7,dx,dy,A,M);A.rgb*=vec3(.6,.62,.84);al+=A*a0;nh+=vec3(M.xy*1.5,M.z)*a0;}
if(a1>.01){lay(p,1,1.5,dx,dy,A,M);A.rgb*=vec3(1.12,1.05,1.08);al+=A*a1;nh+=vec3(M.xy*1.1,M.z)*a1;}
if(a2>.01){lay(p,2,2.4,dx,dy,A,M);A.rgb=mix(vec3(dot(A.rgb,vec3(.3,.6,.1))),A.rgb,.78)*vec3(1.6,1.52,1.5);al+=A*a2;nh+=vec3(M.xy*.8,M.z)*a2;}
if(a3>.01){lay(p,3,1.7,dx,dy,A,M);A.rgb*=vec3(1.1,1.02,.98);al+=A*a3;nh+=vec3(M.xy*1.1,M.z)*a3;}
vec3 c=al.rgb*(.9+.2*n1);
float off=s.r;vec2 g=vec2(texture(uS,uv+vec2(e.x,0)).r-texture(uS,uv-vec2(e.x,0)).r,texture(uS,uv+vec2(0,e.y)).r-texture(uS,uv-vec2(0,e.y)).r)/(2.*P.x*e.x);
float wet=smoothstep(.05,.95,s.g+(al.a-.5)*.2+(n2-.5)*.12),film=smoothstep(.78,1.,s.g);
nh.xy*=mix(1.,.35,film);nh.xy=mix(nh.xy,nh.xy*.4,clamp(-off*30.,0.,1.));
vec3 n=normalize(vec3(-g.x*1.25-nh.x*.8,1.,-g.y*1.25-.062+nh.y*.8));
// shade of the walls of a print, and of the grains' own height, towards the sun
float sh=1.;vec2 sd=sunD.xz/max(sunD.y,.05);for(int i=1;i<=9;i++){float k=float(i)*.012;float h=texture(uS,uvOf(p+normalize(sunD.xz)*k)).r;sh=min(sh,1.-smoothstep(0.,.006,h-off-k*sunD.y/max(length(sunD.xz),.05)));}
sh=mix(1.,sh,smoothstep(.02,.008,px));
float ao=clamp(1.+off*13.,.4,1.)*mix(1.,.72+.56*al.a,.7*(1.-film));
float nl=max(dot(n,sunD),0.);vec3 V=normalize(eye-w);float nv=max(dot(n,V),0.);
// rough grains: flatter than Lambert
float si=sqrt(max(0.,(1.-nl*nl)*(1.-nv*nv))),cd=max(0.,dot(normalize(sunD-n*nl+1e-4),normalize(V-n*nv+1e-4)));float on=.72+.42*cd*si/max(max(nl,nv),.15);
// water between the grains: darker and a little richer; then a mirror
c=mix(c,pow(c,vec3(1.28,1.32,1.36))*.72,wet*.9);
vec3 col=c*(sunC*nl*sh*on+skyC*vec3(.5,.56,.64)*ao*(.6+.4*n.y));
vec3 H=normalize(V+sunD);float gli=glint(p,H,inverse(mat2(dx,dy)))*(1.-smoothstep(.1,.35,wet))*sh*nl*smoothstep(.016,.007,px);col+=sunC*gli*spk*6.*vec3(1.,.97,.9);
vec3 r=reflect(-V,normalize(mix(n,vec3(0,1,0),film*.75)));r.y=abs(r.y);float F=.02+.98*pow(1.-max(dot(V,vec3(0,1,0)),0.),5.);
col=mix(col,sky(r),F*film*.9)+sunC*pow(max(dot(r,sunD),0.),mix(40.,900.,film))*wet*mix(.05,3.,film)*sh;
// foam left lying on it
if(s.a>.03){vec3 fp=texture(uF_,p*.62).rgb;float m=smoothstep(0.,.16,fp.r-(1.02-1.05*s.a));col=mix(col,(sunC*(.35+.5*nl)+skyC*.5)*(.55+.4*fp.r),m*.85);}
o=vec4(col,1);}`);
    this.pCopy = this.prog(QV, `in vec2 uv;out vec4 o;uniform sampler2D uC,uD;void main(){gl_FragDepth=texture(uD,uv).r;o=texture(uC,uv);}`);
    const TONE = `vec3 tone(vec3 c){c*=.92;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}`;
    this.pSea = this.prog(GV, COM + CAM + SMP + `in vec3 w;out vec4 o;uniform sampler2D uC;uniform vec2 res;
vec2 ring(vec2 p,float T){vec2 r=vec2(0);for(int k=0;k<2;k++){float c=.16+.07*float(k);vec2 g=p/c+float(k)*5.3,i=floor(g);float ph=h21(i+3.)+T*1.35;vec2 o_=h22(i+floor(ph)*7.)*.5+.25,q=fract(g)-o_;float l=length(q),f=fract(ph),a=(1.-f)*(1.-f);float s=(l-f*.45)*26.;r+=q/max(l,.01)*sin(s)*exp(-s*s*.14)*a*step(h21(i+floor(ph)),.8*rain);}return r*.5;}
void main(){vec2 p=w.xz,uv=uvOf(p),z=1./vec2(textureSize(uW,0));vec4 wt=bic(uW,uv);float d=wt.r;vec2 suv=gl_FragCoord.xy/res;vec3 base=texture(uC,suv).rgb;if(d<.0009){discard;}
float ed=smoothstep(.0009,.005,d);vec2 v=wt.ba;
float hL=bic(uW,uv-vec2(z.x,0)).r+texture(uS,uv-vec2(z.x,0)).r,hR=bic(uW,uv+vec2(z.x,0)).r+texture(uS,uv+vec2(z.x,0)).r,hD=bic(uW,uv-vec2(0,z.y)).r+texture(uS,uv-vec2(0,z.y)).r,hU=bic(uW,uv+vec2(0,z.y)).r+texture(uS,uv+vec2(0,z.y)).r;float dx=2.*P.x*z.x;
vec2 g=vec2(hR-hL,hU-hD)/dx+vec2(0.,.062)*smoothstep(.02,.0,d);g=clamp(g,-.9,.9);
// the small ripples ride the flow (two phases, so they never stretch) and die out in a thin film
float T=t*.7,f1=fract(T),f2=fract(T+.5),k1=abs(1.-2.*f1);vec2 fl=v*.5;vec4 R1=texture(uR,(p-fl*(f1-.5))*.5+floor(T)*.37+vec2(t*.013,t*.03)),R2=texture(uR,(p-fl*(f2-.5))*.5+floor(T+.5)*.61+vec2(t*.013,t*.03));vec4 Rp=mix(R1,R2,k1);
float ra=.0042*smoothstep(.004,.1,d)*(1.+1.4*smoothstep(.2,1.,length(v)));vec2 rg=Rp.yz*ra;if(rain>0.)rg+=ring(p,t)*smoothstep(.002,.01,d);
vec3 n=normalize(vec3(-g.x-rg.x,1.,-g.y-rg.y)),V=normalize(eye-w);
// bent by the depth that is really there: none in a film, so the sand under it does not swim
vec2 bend=vec2(n.x,n.z)*min(d,.4)*.55/max(distance(eye,w),1.)*vec2(1.,-1.)*1.2;vec3 under=texture(uC,clamp(suv+bend,.002,.998)).rgb;
// (no net of light on the bed: the water at a surf beach is full of sand and broken on top. Kobina, 22 Dec 2026)
float path=d*(1.+1./max(V.y,.25));vec3 sig=vec3(6.2,3.4,4.4),tr=exp(-sig*path);vec3 mud=(sunC*.5+skyC*.5)*vec3(.155,.178,.118);
vec3 c=under*tr+mud*(1.-tr);
vec3 r=reflect(-V,n);r.y=abs(r.y);float F=.02+.98*pow(1.-max(dot(n,V),0.),5.);c=mix(c,sky(r),F)+sunC*pow(max(dot(r,sunD),0.),420.)*5.;
// foam: thick and lit where it is fresh, thinning to lace, carried by the water
float fo=wt.g;vec2 fq=p*.62;vec3 A=texture(uF_,fq-fl*(f1-.5)*.62).rgb,B=texture(uF_,fq-fl*(f2-.5)*.62+.31*floor(T+.5)).rgb;vec3 fp=mix(A,B,k1);float lace=mix(mix(fp.r,fp.g,smoothstep(.25,.6,fo)),fp.b,smoothstep(.6,1.,fo));float m=smoothstep(0.,.22,lace-(1.04-1.12*fo));
vec3 fn=normalize(n+vec3(dFdx(lace),0.,dFdy(lace))*-.8);float fl_=max(dot(fn,sunD),0.);vec3 fc=(sunC*(.28+.5*fl_)+skyC*vec3(.5,.54,.58))*(.3+.68*lace);c=mix(c,fc,m*.96);
// the lip at the front
float lip=smoothstep(.0035,.0016,d)*smoothstep(.05,.3,fo);c=mix(c,fc*1.05,lip*.8);
c=mix(base,c,ed);o=vec4(c,1);}`);
    this.pOut = this.prog(QV, TONE + `in vec2 uv;out vec4 o;uniform sampler2D uC;void main(){vec2 q=uv-.5;o=vec4(tone(texture(uC,uv).rgb*(1.-.35*dot(q,q))),1);}`);
    this.pBall = this.prog(`in vec3 a;uniform mat4 VP;uniform vec4 b;out vec3 n,w;void main(){n=a;w=b.xyz+a*b.w*vec3(1.,1.12,1.);gl_Position=VP*vec4(w,1);}`, COM + `in vec3 n,w;out vec4 o;uniform vec3 eye,sunD,sunC,skyC;uniform float wet;void main(){vec3 N=normalize(n);float f=vn(vec2(atan(N.z,N.x)*9.,N.y*3.))*.6+vn(vec2(atan(N.z,N.x)*34.,N.y*7.))*.4;vec3 c=mix(vec3(.13,.07,.035),vec3(.3,.19,.1),f);c*=mix(1.,.55,wet);vec3 V=normalize(eye-w),H=normalize(V+sunD);float nl=max(dot(N,sunD),0.);o=vec4(c*(sunC*nl+skyC*.55*(.5+.5*N.y))+sunC*pow(max(dot(N,H),0.),mix(12.,120.,wet))*mix(.03,.7,wet)*step(0.,dot(N,sunD)),1);}`);
    this.pDrop = this.prog(`in vec4 a;uniform mat4 VP;uniform float ps;out float k;void main(){gl_Position=VP*vec4(a.xyz,1);k=a.w;float rr=fract(sin(float(gl_VertexID)*12.9898)*43758.5453);gl_PointSize=max(1.,ps*(.003+.011*rr*rr*rr+.004*a.w)/gl_Position.w);}`, `in float k;out vec4 o;uniform vec3 sunC,skyC;void main(){vec2 q=gl_PointCoord-.5;float l=dot(q,q);if(l>.25)discard;o=vec4((sunC*(.35+.8*smoothstep(.12,.0,length(q+vec2(.12,.15))))+skyC*.6)*.8,1.)*smoothstep(.25,.12,l)*min(k*2.,.85);}`);
    this.pRain = this.prog(`uniform mat4 VP;uniform float t;uniform vec3 eye;float h(float n){return fract(sin(n*12.9898)*43758.5453);}void main(){int i=gl_VertexID/2;float f=float(i),s=8.5;vec3 p=vec3(h(f)*20.-10.,0.,h(f+.5)*13.-1.);float y=5.-mod(t*s+h(f+.7)*5.,5.);p.y=y-(gl_VertexID%2==1?.16:0.);gl_Position=VP*vec4(p,1);}`, `out vec4 o;uniform vec3 skyC;void main(){o=vec4(skyC*.8,1.)*.16;}`);

    // the grid both surfaces are drawn on: finer towards the eye
    const gx = 560, gz = 330, v = new Float32Array((gx + 1) * (gz + 1) * 2), id = new Uint32Array(gx * gz * 6); let o = 0;
    for (let j = 0; j <= gz; j++) for (let i = 0; i <= gx; i++) { v[o++] = -11 + 22 * i / gx; v[o++] = -.9 + 13 * j / gz; }
    o = 0; for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const a = j * (gx + 1) + i; id[o++] = a; id[o++] = a + gx + 1; id[o++] = a + 1; id[o++] = a + 1; id[o++] = a + gx + 1; id[o++] = a + gx + 2; }
    const vao = (d, n, ix) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, ix ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, n, gl.FLOAT, false, 0, 0); if (ix) { const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); } return { a, b, n: ix ? ix.length : 0 }; };
    this.grid = vao(v, 2, id);
    const bv = [], bi = []; for (let j = 0; j <= 20; j++) for (let i = 0; i <= 30; i++) { const th = j / 20 * Math.PI, ph = i / 30 * 6.28318; bv.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); } for (let j = 0; j < 20; j++) for (let i = 0; i < 30; i++) { const a = j * 31 + i; bi.push(a, a + 1, a + 31, a + 1, a + 32, a + 31); }
    this.sph = vao(new Float32Array(bv), 3, new Uint32Array(bi)); this.dbuf = new Float32Array(500 * 4); this.dv = vao(this.dbuf, 4); this.none = gl.createVertexArray();
    // still water to begin with
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const w0 = new Float32Array(this.NX * this.NZ * 4); for (let j = 0; j < this.NZ; j++) for (let i = 0; i < this.NX; i++) { const z = (j + .5) / this.NZ * 11; w0[(j * this.NX + i) * 4] = Math.max(0, -(z - 5) * .062); }
    gl.bindTexture(gl.TEXTURE_2D, this.W[0].t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.NX, this.NZ, gl.RGBA, gl.FLOAT, w0);
    this.img = null; this.size();
  }

  size() {
    const gl = this.gl, k = Math.min(devicePixelRatio || 1, 1.5), w = Math.max(2, Math.round(this.cv.clientWidth * k)), h = Math.max(2, Math.round(this.cv.clientHeight * k));
    if (w === this.w && h === this.h) return; this.w = this.cv.width = w; this.h = this.cv.height = h;
    for (const t of this.sc ?? []) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); if (t.d) gl.deleteTexture(t.d); }
    const mk = () => { const t = this.tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); const d = this.tex(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); return { t, d, f: this.fbo(t, d) }; }; this.sc = [mk(), mk()];
  }
  cam() {
    const as = this.w / this.h, fy = as > 1.2 ? .58 : .8, k = this.near, wide = as > 1.2, m = (a, b) => a.map((q, i) => q + (b[i] - q) * k), e = m(wide ? [0, 3.9, 12.1] : [0, 6.6, 13.4], [0, 1.5, 8.7]), c = m([0, 0, wide ? 5.1 : 5.2], [0, 0, 6.35]);
    e[0] += this.pan; c[0] += this.pan * .35;
    const nrm = (a) => { const l = Math.hypot(...a); return a.map((q) => q / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = nrm(e.map((q, i) => q - c[i])), x = nrm(cr([0, 1, 0], z)), y = cr(z, x), f = 1 / Math.tan(fy / 2), n = .5, r = 60;
    const V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dt(x, e), -dt(y, e), -dt(z, e), 1], Q = [f / as, 0, 0, 0, 0, f, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0], M = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += Q[k * 4 + j] * V[i * 4 + k]; M[i * 4 + j] = s; }
    this.C = { e, x, y, z, f, as }; return M;
  }
  /** the place on the beach under a point of the canvas (0 to 1 both ways) */
  pick(u, v) { this.cam(); const { e, x, y, z, f, as } = this.C, a = (u * 2 - 1) * as / f, b = (1 - v * 2) / f, d = [0, 1, 2].map((i) => x[i] * a + y[i] * b - z[i]); let t = -e[1] / d[1]; for (let i = 0; i < 4; i++) { const pz = e[2] + d[2] * t; t = ((pz - 5) * .062 - e[1]) / d[1]; } return [e[0] + d[0] * t, e[2] + d[2] * t]; }

  /** how deep the water is at a place (one texel read back: a click's worth in a demo, never in the game's frame) */
  depth(x, z) { const gl = this.gl, a = new Float32Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, this.W[0].f); gl.readPixels(Math.floor((((x / 16 + .5) % 1 + 1) % 1) * this.NX), Math.max(0, Math.min(this.NZ - 1, Math.floor(z / 11 * this.NZ))), 1, 1, gl.RGBA, gl.FLOAT, a); return a[0] || 0; }
  bed(x, z) { return (z - 5) * .062 + .016 * (Math.sin(x * .7854 + .6) + .6 * Math.sin(x * 1.9635 + 2.1)) * Math.min(1, Math.max(0, (z - 1) / 4)) + .05 * Math.min(1, Math.max(0, (z - 8) / 2.6)); }
  splash(x, z, n, sp, up, r = .05) { const y = this.bed(x, z); for (let i = 0; i < n && this.drops.length < 500; i++) { const a = Math.random() * 6.283, s = sp * (.1 + Math.random() ** 1.5); this.drops.push({ p: [x + Math.cos(a) * r, y + .04, z + Math.sin(a) * r], v: [Math.cos(a) * s, up * (.25 + Math.random() ** 1.7), Math.sin(a) * s], l: .4 + Math.random() * .6 }); } }
  step(x, z, a) {
    if (z < .3 || z > 10.8) return; const k = { foot: 1, hoof: 2, quad: 3 }[this.mode] ?? 1; this.st.push([x, z, a, k === 1 ? this.side : k]); if (k < 3) this.side = -this.side;
    if (k < 3 || Math.random() < .35) { const d = this.depth(x, z); if (d > .008) { const s = Math.min(1, d / .1); this.splash(x, z, k === 3 ? 5 : Math.round(7 + 16 * s), k === 2 ? 1.5 : .8, k === 2 ? 2.1 : .9 + s * .7); } }
  }
  /** a path followed by feet, hooves or wheels */
  move(x, z) {
    const w = this.walk; if (!w) { this.walk = { x, z, a: 0, d: 0 }; return; } let dx = x - w.x, dz = z - w.z, l = Math.hypot(dx, dz); if (l < .02) return; const a = Math.atan2(-dx, dz), st = this.mode === 'quad' ? .085 : this.mode === 'hoof' ? .46 : .6; dx /= l; dz /= l;
    let n = 0; while (l > 0 && n++ < 40) { const need = st - w.d; if (l < need) { w.d += l; w.x += dx * l; w.z += dz * l; break; } w.x += dx * need; w.z += dz * need; l -= need; w.d = 0;
      const off = this.mode === 'quad' ? .47 : this.mode === 'hoof' ? .14 : .085; if (this.mode === 'quad') { this.step(w.x - dz * off, w.z + dx * off, a); this.step(w.x + dz * off, w.z - dx * off, a); } else this.step(w.x - dz * off * this.side * -1, w.z + dx * off * this.side * -1, a + this.side * .1 * -1); }
    w.a = a;
  }
  drop(x, z) {
    const b = this.ball; if (b && b.s === 'down' && Math.hypot(b.x - x, b.z - z) < .5) { b.s = 'up'; b.v = 0; b.t = 0; if (b.wet) this.splash(b.x, b.z, 26, .5, 1.1, .1); this.st.push([b.x, b.z, 0, -4]); return; }
    if (z < .4 || z > 10.6) return; this.ball = { x, z, y: 3.4, v: 0, s: 'fall', wet: 0, t: 0 };
  }
  life(dt) {
    const b = this.ball; if (b) { const y0 = this.bed(b.x, b.z); b.t += dt;
      if (b.s === 'fall') { b.v -= 9.81 * dt; b.y += b.v * dt; if (b.y < y0 + .1) { const d = this.depth(b.x, b.z); b.s = 'down'; b.y = y0 + .07; this.st.push([b.x, b.z, 0, 4]); if (d > .008) { b.wet = 1; const s = Math.min(1, d / .16); this.splash(b.x, b.z, 130 + 240 * s, .9 + .9 * s, 2.3 + 1.9 * s, .1); } } }
      else if (b.s === 'up') { b.v = Math.min(1.1, b.v + dt * 1.6); b.y += b.v * dt; if (b.wet && b.y < 2.2) { for (let i = 0; i < 2; i++) if (Math.random() < 1.2 - b.y * .45) this.drops.push({ p: [b.x + (Math.random() - .5) * .1, b.y - .1, b.z + (Math.random() - .5) * .1], v: [0, 0, 0], l: 1.4, drip: 1 }); } if (b.y > 5) this.ball = null; } }
    for (const d of this.drops) { d.v[1] -= 9.81 * dt; for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * dt; d.l -= dt; if (d.p[1] < this.bed(d.p[0], d.p[2]) + .01) { if (d.drip && this.st.length < 14) this.st.push([d.p[0], d.p[2], 0, -1.2]); d.l = 0; } }
    this.drops = this.drops.filter((d) => d.l > 0);
    // someone walks until you do
    const A = this.auto; if (A.on) { A.t += dt; if (A.t > .52) { A.t = 0; const m = this.mode; this.mode = 'foot'; A.x += .6; A.n++; if (A.x > 7.4) { A.x = -7.4; A.z = 4.4 + ((A.n * .37) % 1) * 3.2; } const z = A.z + .5 * Math.sin(A.x * .55), a = Math.atan2(-1, .275 * Math.cos(A.x * .55)); this.step(A.x, z - .085 * this.side * -1, a); this.mode = m; } }
  }
  clear() { const gl = this.gl; for (const s of this.S) { gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }

  use(P, tx = {}, un = {}) { const gl = this.gl; gl.useProgram(P.p); let i = 0; for (const k in tx) if (P.u[k] !== undefined) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(k === 'uA' || k === 'uN' ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, tx[k]); gl.uniform1i(P.u[k], i++); } for (const k in un) if (P.u[k] !== undefined) { const v = un[k]; if (typeof v === 'number') gl.uniform1f(P.u[k], v); else if (v.length === 16) gl.uniformMatrix4fv(P.u[k], false, v); else gl[`uniform${v.length}fv`](P.u[k], v); } }
  pass(T) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, T.w, T.h); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  sim(dt, first) {
    const gl = this.gl, { W, Fl, S } = this; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.none);
    const st = first ? this.st.splice(0, 16) : [], sf = new Float32Array(64); st.forEach((s, i) => sf.set(s, i * 4));
    this.use(this.pFlux, { uW: W[0].t, uF: Fl[0].t, uS: S[0].t }, { dt }); this.pass(Fl[1]); Fl.reverse();
    this.use(this.pWat, { uW: W[0].t, uF: Fl[0].t, uS: S[0].t }, { dt, t: this.t, sw: this.swell }); gl.uniform4fv(this.pWat.u.st, sf); gl.uniform1i(this.pWat.u.nst, st.length); this.pass(W[1]); W.reverse();
    if (first) { this.use(this.pSand, { uW: W[0].t, uS: S[0].t }, { dt: first, t: this.t, rain: this.rain }); gl.uniform4fv(this.pSand.u.st, sf); gl.uniform1i(this.pSand.u.nst, st.length); this.pass(S[1]); S.reverse(); }
    this.t += dt;
  }
  tick(dt) { dt = Math.min(dt, .034); this.life(dt); const n = Math.max(1, Math.round(dt / .0084)); for (let i = 0; i < n; i++) this.sim(dt / n, i === 0 ? dt : 0); }
  draw() {
    this.size(); const gl = this.gl, VP = this.cam(), a = this.sun * Math.PI / 180, lo = Math.max(0, 1 - this.sun / 42), cl = this.rain ? .3 : 1, az = -2.25;
    const sunD = [Math.cos(a) * Math.cos(az), Math.sin(a), Math.cos(a) * Math.sin(az)], sunC = [3.1, 2.85 - .75 * lo, 2.45 - 1.35 * lo].map((q) => q * cl * (.45 + .55 * Math.min(1, this.sun / 30))), skyC = [.62, .72, .84].map((q, i) => q * (this.rain ? 1.12 - .06 * i : 1) * (1 - .35 * lo));
    const U = { ppx: Math.max(1, this.w / (this.cv.clientWidth || this.w) * .8), spk: this.spark, VP, eye: this.C.e, sunD, sunC, skyC, kind: this.kind, rain: this.rain, t: this.t % 600, res: [this.w, this.h] }, T = { uW: this.W[0].t, uS: this.S[0].t, uF_: this.tF, uR: this.tR, uA: this.tA, uN: this.tN };
    const [A, B] = this.sc; gl.viewport(0, 0, this.w, this.h); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); gl.clearColor(.5, .55, .55, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(this.grid.a); this.use(this.pLand, T, { ...U, wat: 0 }); gl.drawElements(gl.TRIANGLES, this.grid.n, gl.UNSIGNED_INT, 0);
    const b = this.ball; if (b) { gl.bindVertexArray(this.sph.a); this.use(this.pBall, {}, { ...U, b: [b.x, b.y, b.z, .115], wet: b.wet }); gl.drawElements(gl.TRIANGLES, this.sph.n, gl.UNSIGNED_INT, 0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.f); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.ALWAYS); gl.bindVertexArray(this.none); this.use(this.pCopy, { uC: A.t, uD: A.d }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LEQUAL);
    gl.bindVertexArray(this.grid.a); this.use(this.pSea, { ...T, uC: A.t }, { ...U, wat: 1 }); gl.drawElements(gl.TRIANGLES, this.grid.n, gl.UNSIGNED_INT, 0);
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.drops.length) { this.drops.forEach((d, i) => { if (i < 500) this.dbuf.set([...d.p, Math.min(1, d.l * 1.4)], i * 4); }); gl.bindVertexArray(this.dv.a); gl.bindBuffer(gl.ARRAY_BUFFER, this.dv.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dbuf); this.use(this.pDrop, {}, { ...U, ps: this.h * this.C.f }); gl.drawArrays(gl.POINTS, 0, Math.min(500, this.drops.length)); }
    if (this.rain) { gl.bindVertexArray(this.none); this.use(this.pRain, {}, U); gl.drawArrays(gl.LINES, 0, Math.round(1400 * this.rain)); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(this.none); this.use(this.pOut, { uC: B.t }); gl.drawArrays(gl.TRIANGLES, 0, 3); this.frame++;
  }
}
window.Beach = Beach;
