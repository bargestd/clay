// The water up close: 1.5 m from the eye, today's recipe on the left of the line and the proposed one on the right.
// A sketch for the findings page, WebGL2, no library; shares the small helpers of beach.js. Written for this page:
//   ripples   three sizes at once (waves from 1.5 m down to 8 mm), each crossing itself; what a pixel cannot resolve is kept
//             as roughness, so glints stay sharp close by and spread into a path further off
//   light     the sky with its clouds, the sun as a small bright disc, bed and coconut seen through and in the surface
//   splash    a thrown sheet that tears, threads that pinch into drops, a jet, then what runs off a thing lifted out
//   drops     each one a small lens: it shows the scene behind it upside down, the sky on its rim and the sun as a point
class Close extends Beach {
  constructor(cv, base) { super(cv, base); this.split = .42; this.slow = 1; this.near = 0; this.sun = 30; this.dr = []; this.sheets = []; this.taps = []; this.o = { x: .34, z: -.1, y: -.02, v: 0, s: 'float', wet: 1, t: 0 }; this.demo = { on: true, t: 1.2 }; }
  async load() {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true });
    const px = async (f) => { const b = await createImageBitmap(await (await fetch(`${this.base}/${f}.jpg`)).blob()); x.drawImage(b, 0, 0, N, N); return x.getImageData(0, 0, N, N).data; };
    const a = new Uint8Array(N * N * 4), F = [await px('foam_sparse'), await px('foam_mid'), await px('foam_dense')], s = await px('dense_sand_diff');
    for (let k = 0; k < N * N; k++) { for (let j = 0; j < 3; j++) a[k * 4 + j] = F[j][k * 4]; a[k * 4 + 3] = 255; } this.img = { N, foam: a, sand: new Uint8Array(s) };
  }
  /** a tile of crossing waves: slope x and z, slope squared (its mips hold what they lose), curvature */
  waves(R, n, lo, hi, spread, seed) {
    let sd = seed; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, o = new Float32Array(R * R * 4), ca = new Float32Array(R), sa = new Float32Array(R); let sum = 0;
    for (let w = 0; w < n; w++) {
      const k = lo * (hi / lo) ** rnd(), th = (rnd() + rnd() - 1) * spread, a = Math.round(k * Math.cos(th)), b = Math.round(k * Math.sin(th)); if (!a && !b) continue; const K = Math.hypot(a, b), m = (K / lo) ** -.2, p = rnd() * 6.2832, dx = m * a / K, dz = m * b / K, q = 6.283185 / R; sum += m * m * .5;
      for (let i = 0; i < R; i++) { ca[i] = Math.cos(q * a * i); sa[i] = Math.sin(q * a * i); }
      for (let j = 0; j < R; j++) { const cb = Math.cos(q * b * j + p), sb = Math.sin(q * b * j + p); for (let i = 0, e = j * R * 4; i < R; i++, e += 4) { const co = ca[i] * cb - sa[i] * sb; o[e] += dx * co; o[e + 1] += dz * co; o[e + 3] -= m * (sa[i] * cb + ca[i] * sb) * (K / lo) ** .4; } }
    }
    const g = 1 / Math.sqrt(sum); for (let e = 0; e < o.length; e += 4) { o[e] *= g; o[e + 1] *= g; o[e + 3] *= g; o[e + 2] = o[e] * o[e] + o[e + 1] * o[e + 1]; }
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, R, R, 0, gl.RGBA, gl.FLOAT, o); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
  }
  /** the ring grid's size (m), its middle and its waves' speed (m/s), written into the shaders */
  prog(vs, fs) { const f = (s) => s.replaceAll('GSZ', (this.gs ?? 5).toFixed(1)).replaceAll('GCZ', this.gc ?? 'vec2(0.,-.6)').replaceAll('CSZ', (this.cs ?? .55).toFixed(2)); return super.prog(f(vs), f(fs)); }
  build() {
    const gl = this.gl, { N, foam, sand } = this.img, img = (f, d) => { const t = this.tex(N, N, f, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; };
    this.tF = img(gl.RGBA8, foam); this.tB = img(gl.SRGB8_ALPHA8, sand); this.tR = this.waves(512, 60, 2, 30, 2.2, 11); this.tO = this.waves(256, 26, 7, 13, .34, 5);
    this.G = this.pair(320, 320); this.GN = this.pair(320, 320)[0]; this.none = gl.createVertexArray();
    const QV = `const vec2 q[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 uv;void main(){uv=q[gl_VertexID]*.5+.5;gl_Position=vec4(q[gl_VertexID],0,1);}`;
    const ENV = `uniform vec3 eye,sunD,sunC;uniform float t;uniform mat4 VP;uniform vec4 ob;uniform vec2 res;uniform sampler2D uR,uO,uG,uF_,uB,uC;
const float GS=GSZ;const vec2 GC=GCZ;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
vec3 sky(vec3 d,float r){float y=max(d.y,0.);vec3 c=mix(vec3(.66,.79,.9),vec3(.11,.27,.58),pow(y,.5));vec2 q=d.xz/(y+.22)*1.15+vec2(t*.006,2.);
float a=vn(q*1.2)*.52+vn(q*2.7+3.)*.27+mix(vn(q*6.3+1.)*.14+vn(q*13.)*.07,.105,smoothstep(.02,.25,r));float k=smoothstep(.46,.66,a)*smoothstep(.0,.2,y);
c=mix(c,mix(vec3(.62,.67,.74),vec3(1.36,1.37,1.38),smoothstep(.5,.75,a)),k*.88);float s=max(dot(d,sunD),0.);return c+vec3(1.,.82,.58)*(pow(s,10.)*.35+pow(s,90.)*.9);}
float fres(float c){float k=sqrt(max(0.,.4375+.5625*c*c)),a=(.75*c-k)/(.75*c+k),b=(c-.75*k)/(c+.75*k);return .5*(a*a+b*b);}
// the long waves: height and slope, crests a little sharper than troughs
vec3 mac(vec2 p){vec3 o=vec3(0);const vec4 W[7]=vec4[7](vec4(.92,.39,1.05,.050),vec4(.99,-.1,1.75,.030),vec4(.75,.66,2.6,.019),vec4(.87,-.49,3.9,.012),vec4(.42,.9,5.6,.0078),vec4(1.,.05,8.3,.0052),vec4(.62,-.78,11.5,.0034));
for(int i=0;i<7;i++){vec4 w=W[i];float ph=dot(p,w.xy)*w.z+sqrt(9.81*w.z)*t+float(i)*1.7,e=exp(sin(ph)-1.);o+=vec3(e-.47,vec2(w.xy)*w.z*e*cos(ph))*w.w*1.25;}return o;}
vec4 grid(vec2 p){vec2 u=(p-GC)/GS+.5;float m=smoothstep(.5,.42,max(abs(u.x-.5),abs(u.y-.5)));return texture(uG,u)*m;}
float hitS(vec3 o,vec3 d,vec4 s){vec3 q=o-s.xyz;float b=dot(q,d),c=dot(q,q)-s.w*s.w,h=b*b-c;if(h<0.)return -1.;return -b-sqrt(h);}
vec3 nutC(vec3 n){float a=atan(n.z,n.x),f=vn(vec2(a*9.,n.y*3.))*.55+vn(vec2(a*36.,n.y*6.))*.45;return mix(vec3(.05,.026,.014),vec3(.25,.15,.075),f*f*1.5);}
vec3 nut(vec3 p,vec3 n,vec3 v,float wet){vec3 s=texture(uR,vec2(atan(n.z,n.x)*.5,n.y*.7-t*.12)).xyz;vec3 m=normalize(n+vec3(s.x,s.y*.4,s.y)*.2*wet);float nl=max(dot(n,sunD),0.);vec3 r=reflect(-v,m);return nutC(n)*mix(1.,.6,wet)*(sunC*nl+vec3(.5,.62,.75)*(.55+.45*n.y))+wet*(sky(r,.2)*fres(max(dot(m,v),0.))*1.2+sunC*pow(max(dot(r,sunD),0.),260.)*6.*step(0.,dot(n,sunD)));}
`;
    this.QV = QV; this.ENV = ENV;
    // rings, a cavity and froth: a small wave grid round the coconut
    this.pG = this.prog(QV, `in vec2 uv;out vec4 o;uniform sampler2D uG;uniform float dt,tt;uniform vec4 tp[24];uniform int nt;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec2 e=vec2(1./320.,0);vec4 c=texture(uG,uv);float l=texture(uG,uv-e).r+texture(uG,uv+e).r+texture(uG,uv-e.yx).r+texture(uG,uv+e.yx).r;
float d=texture(uG,uv+e+e.yx).r+texture(uG,uv+e-e.yx).r+texture(uG,uv-e+e.yx).r+texture(uG,uv-e-e.yx).r;float L=(l*4.+d-20.*c.r)/6.;
float k=CSZ*dt/(GSZ/320.);float n=2.*c.r-c.g+k*k*L*1.6;n=mix(n,c.r+(n-c.r)*.996,1.)*.9985;float f=c.b*exp(-dt*(.55+.6*smoothstep(.5,.05,c.b)))+ (texture(uG,uv+e*.7).b+texture(uG,uv-e*.7).b+texture(uG,uv+e.yx*.7).b+texture(uG,uv-e.yx*.7).b-4.*c.b)*.01;
vec2 p=(uv-.5)*GSZ+GCZ;float prev=c.r;for(int i=0;i<nt;i++){vec4 q=tp[i];float r=abs(q.z),x=length(p-q.xy)/r;float g=exp(-x*x)-.38*exp(-x*x*.38);n+=q.w*g;prev+=q.w*g*(q.z<0.?1.:.25);if(abs(q.w)>.006)f=max(f,min(1.,abs(q.w)*22.)*exp(-x*x*.55)*(.55+.6*h21(floor(p*60.))));}
float ed=smoothstep(0.,.06,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));o=vec4(clamp(n,-.16,.16)*mix(.94,1.,ed),prev*mix(.94,1.,ed),clamp(f,0.,1.),1.);}`);
    this.pN = this.prog(QV, `in vec2 uv;out vec4 o;uniform sampler2D uG;void main(){vec2 e=1./vec2(textureSize(uG,0));float h[25];int k=0;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++)h[k++]=texture(uG,uv+vec2(i,j)*e).r;
float w[5]=float[5](1.,4.,6.,4.,1.);float d[5]=float[5](-1.,-2.,0.,2.,1.);float H=0.,X=0.,Z=0.;for(int j=0;j<5;j++)for(int i=0;i<5;i++){float v=h[j*5+i];H+=v*w[i]*w[j];X+=v*d[i]*w[j];Z+=v*d[j]*w[i];}o=vec4(H/256.,vec2(X,Z)/(16.*8.)*float(textureSize(uG,0).x)/GSZ,texture(uG,uv).b);}`);
    this.pSky = this.prog(QV, ENV + `in vec2 uv;out vec4 o;uniform vec3 cx,cy,cz;uniform vec2 ff;void main(){vec3 d=normalize(cx*(uv.x*2.-1.)*ff.x+cy*(uv.y*2.-1.)*ff.y-cz);o=vec4(sky(d,0.)+sunC*smoothstep(.99985,.99995,dot(d,sunD))*30.,1.);}`);
    this.pSurf = this.prog(ENV + `in vec2 a;out vec2 w;void main(){w=a;float y=mac(a).x+grid(a).x;gl_Position=VP*vec4(a.x,y,a.y,1);}`, ENV + `in vec2 w;out vec4 o;uniform float split,wetO;
vec4 S(sampler2D s,vec2 u,vec2 x,vec2 y){return textureGrad(s,u,x,y);}
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
// mean slope (xy) and what the pixel cannot see of it (z)
void add(inout vec3 acc,vec2 p,vec2 dx,vec2 dy,float L,float a,float ang,float sp){mat2 m=R(ang);vec4 s=S(uR,m*p/L+vec2(sp*t/L,.37*ang),m*dx/L,m*dy/L);vec2 q=s.xy*m;acc.xy+=q*a;acc.z+=a*a*max(0.,s.z-dot(s.xy,s.xy));}
vec3 bed(vec2 q,float dep,vec2 dx,vec2 dy){vec3 c=S(uB,q/1.9,dx/1.9,dy/1.9).rgb;c*=mix(vec3(1.),S(uB,q/.83+.4,dx/.83,dy/.83).rgb*2.4,.2)*1.25;
float l1=S(uR,q/2.3+vec2(t*.08,0.),dx/2.3,dy/2.3).w,l2=S(uR,R(1.9)*q/1.7+vec2(t*.07,.3),dx/1.7,dy/1.7).w;float ca=.55/(abs(1.-.62*l1)+.32)+.55/(abs(1.-.62*l2)+.32);return c*vec3(1.05,1.,.92)*(.34+.62*(ca*.62));}
void main(){vec2 p=w,dx=dFdx(p),dy=dFdy(p);bool old=gl_FragCoord.x<split;vec3 M=mac(p);vec4 G=grid(p);float lost=0.;vec2 sl=M.yz+G.yz;
if(old){const float D[3]=float[3](0.,.314,-.244);for(int i=0;i<3;i++){float L=(i==0?.5:i==1?.36:.26)*10.6;mat2 m=R(D[i]-.4);vec2 s=S(uO,m*p/L+vec2(t*(.9-.1*float(i))/L,float(i)*.31),m*dx/L,m*dy/L).xy*m;sl+=s*.115;}}
else{float gu=.5+.95*smoothstep(.28,.72,vn(p*.45+vec2(t*.16,3.))*.65+vn(p*1.3-t*.12)*.35);vec3 A=vec3(0);
add(A,p,dx,dy,2.9,.062,-.35,.62);add(A,p,dx,dy,2.3,.05,.75,.55);add(A,p,dx,dy,.83,.064,.2,.36);add(A,p,dx,dy,.67,.055,-1.05,.33);add(A,p,dx,dy,.24,.052,.55,.24);add(A,p,dx,dy,.19,.045,-.5,.25);
sl+=A.xy*gu;lost=A.z*gu*gu;}
vec3 P=vec3(p.x,M.x+G.x,p.y),V=eye-P;float dist=length(V);V/=dist;vec3 n=normalize(vec3(-sl.x,1.,-sl.y));float c0=dot(n,V);if(c0<.03)n=normalize(n+V*(.03-c0));float cn=max(dot(n,V),0.);float rg=sqrt(lost);
// through the surface: the bed, or the coconut, bent by the wave that is really there
vec3 D=refract(-V,n,.75);const float DEP=1.05;float tb=(DEP+P.y)/max(-D.y,.2);vec2 q=p+D.xz*tb;vec3 u;float path=tb;float tn=hitS(P,D,ob);
vec3 oq=P-ob.xyz;float ob_=dot(oq,D);float edge=smoothstep(0.,.16,1.-(dot(oq,oq)-ob_*ob_)/(ob.w*ob.w));bool nutH=tn>0.&&tn<tb&&!old;vec3 un=vec3(0.);float pn=0.;
if(nutH){vec3 hp=P+D*tn,hn=(hp-ob.xyz)/ob.w;pn=tn;un=nutC(hn)*.75*(sunC*max(dot(hn,sunD),0.)*.8+vec3(.3,.42,.42)*(.6+.4*hn.y));}
if(tn>0.&&tn<tb&&old){path=tn;u=vec3(.05,.03,.02);}else{vec2 bx=dFdx(q),by=dFdy(q);bx=clamp(bx,-.05,.05);by=clamp(by,-.05,.05);u=bed(q,DEP,bx,by)*sunC*.5;vec2 sh=ob.xz-sunD.xz/sunD.y*(DEP+ob.y)*.62;u*=1.-.55*smoothstep(ob.w*2.2,ob.w*.6,length(q-sh))*smoothstep(.3,-.1,ob.y);}
if(nutH){u=mix(u,un,edge);path=mix(path,pn,edge);}
vec3 sg=vec3(1.05,.40,.46),tr=exp(-sg*path*1.5);vec3 body=vec3(.030,.115,.105)*(1.+1.5*clamp(M.x*6.,-.4,1.));vec3 c=u*tr+body*(1.-tr)*1.7;
float F=fres(cn);vec3 r=reflect(-V,n);
if(old){r.y=abs(r.y);vec3 so=mix(vec3(.62,.75,.86),vec3(.2,.36,.62),pow(r.y,.55));c=mix(vec3(.02,.10,.085),so,.02+.98*pow(1.-cn,5.))+sunC*2.6*pow(max(dot(r,sunD),0.),600.);}
else{F=mix(F,.02+.98*pow(1.-cn,5.*exp(-2.69*rg))/(1.+22.7*pow(rg,1.5)),smoothstep(.0,.08,rg));r=normalize(r+vec3(0.,1.4*rg,0.));r.y=abs(r.y)+.004;vec3 rf=sky(r,rg);float tr_=hitS(P,r,ob);if(tr_>0.){vec3 hp=P+r*tr_;rf=nut(hp,(hp-ob.xyz)/ob.w,-r,wetO);}
c=mix(c,rf,F);
// the sun: how much of the facet's spread points it at the eye; a disc, not a lobe
vec3 H=normalize(V+sunD);vec2 dh=-H.xz/H.y-sl;float s2=lost*1.1+.00016;float E=exp(-dot(dh,dh)/s2)/(3.1416*s2);float g=fres(max(dot(H,V),0.))*E/(4.*pow(H.y,4.)*max(cn,.08));c+=sunC*min(g*.55,38.)*vec3(1.,.95,.86);
// froth: thin where it is old, thick where it was just made, its bubbles lit one by one
float fo=G.w;fo=max(fo,.2*smoothstep(.62,.8,vn(p*vec2(.9,.35)+t*.05)));if(fo>.03){vec2 fq=R(.4)*(p+M.yz*.03)*1.15;vec3 f1=S(uF_,fq,dx*1.15,dy*1.15).rgb,f2=S(uF_,fq*2.7+.3,dx*3.1,dy*3.1).rgb;float la=mix(f1.r,f1.g,smoothstep(.3,.7,fo))*.72+f2.r*.28;float m=smoothstep(0.,.26,la-(1.-1.02*fo));vec3 fn=normalize(n+vec3(dFdx(la),0.,dFdy(la))*-1.6);vec3 fc=(sunC*(.22+.4*max(dot(fn,sunD),0.))+vec3(.36,.44,.5))*(.42+.62*la);c=mix(c,fc,m*.9);c=mix(c,body*4.2,(1.-m)*smoothstep(.1,.7,fo)*.35);c+=sunC*pow(max(dot(reflect(-V,normalize(fn+(f2-.5)*.9)),sunD),0.),60.)*m*1.3;}}
c=mix(c,vec3(.66,.79,.9),1.-exp(-max(dist-6.,0.)*.018));
if(abs(gl_FragCoord.x-split)<1.2)c=vec3(3.);o=vec4(c,1);}`);
    this.pNut = this.prog(ENV + `in vec3 a;out vec3 n,w;void main(){n=a;w=ob.xyz+a*ob.w;gl_Position=VP*vec4(w,1);}`, ENV + `in vec3 n,w;out vec4 o;uniform float wetO,split;void main(){vec3 V=normalize(eye-w);o=vec4(nut(w,normalize(n),V,gl_FragCoord.x<split?0.:wetO),1);}`);
    // ---- water in the air
    const LIT = `
vec3 seen(vec3 p,vec3 d,float r){vec4 q=VP*vec4(p+d*.55,1.);vec2 u=q.xy/max(q.w,.01)*.5+.5;float in_=smoothstep(.0,.06,min(min(u.x,1.-u.x),min(u.y,1.-u.y)))*step(.05,q.w);vec3 s=texture(uC,clamp(u,.002,.998)).rgb;return mix(d.y>0.?sky(d,r):vec3(.05,.16,.15),min(s,vec3(6.)),in_*smoothstep(.5,.0,d.y));}`;
    this.LIT = LIT;
    this.pSheet = this.prog(ENV + `in vec2 a;out vec3 w,n;out vec2 st;out float ag;uniform float T,V0,seed,md,gap;uniform vec4 org;
vec3 at(float u,float v){float a=u*6.283185;vec2 d=vec2(cos(a),sin(a));float R0=org.w;
if(md<.5){float ns=vn(d*2.1+seed),fi=pow(.5+.5*sin(a*15.+seed+1.6*sin(a*3.+seed*2.)),3.),Te=.10,te=(1.-v)*min(T,Te),q=T-te;float vy=V0*(1.-.6*te/Te)*(.72+.5*ns)+fi*.26*V0*v*v,vr=V0*(.44+.26*ns)*(1.-.25*te/Te);float r=R0*(.92+.3*te/Te)+vr*(1.-exp(-2.4*q))/2.4;vec2 k=d*r+vec2(vn(vec2(u*9.,v*3.+T*2.)+seed)-.5,vn(vec2(u*9.+4.,v*3.-T*2.)+seed)-.5)*.05*v;return org.xyz+vec3(k.x,vy*q-4.905*q*q-.01,k.y);}
if(md<1.5){float q=T,H=max(V0*q-4.905*q*q,0.);float r=.034*pow(1.-v,1.6)+.0075+.0125*exp(-pow((v-.95)/.055,2.))+.003*sin(v*26.-T*30.+seed);r*=smoothstep(1.02,.985,v);vec2 b=vec2(sin(v*3.+seed),cos(v*2.3+seed))*.02*v;return org.xyz+vec3(d.x*r+b.x,H*v-.012,d.y*r+b.y);}
float th=mix(1.25,.35,smoothstep(0.,.13,gap));float rc=R0*sin(th),yc=org.y-R0*cos(th);float g01=smoothstep(0.,.13,gap),nk=1.-(.35+.35*g01)*sin(3.14159*v)*(.7+.6*vn(d*2.+seed));float r=mix(R0*1.12,rc,v)*nk+.006*sin(a*9.+seed+v*4.);return vec3(org.x+d.x*r,mix(-.02,yc,v),org.z+d.y*r);}
void main(){vec3 p=at(a.x,a.y),u=at(a.x+.004,a.y),v=at(a.x,min(a.y+.02,1.)),z=at(a.x,a.y-.02);w=p;n=normalize(cross(v-z,u-p)+1e-9);st=a;ag=T;gl_Position=VP*vec4(p,1);}`, ENV + LIT + `in vec3 w,n;in vec2 st;in float ag;out vec4 o;uniform float md,seed,gap;
void main(){vec3 V=normalize(eye-w);vec2 k=vec2(st.x*(md<1.5&&md>.5?1.:3.),st.y*(md<.5?.55:.35)-ag*(md<.5?.25:.9))+seed;vec4 f=texture(uR,k),h=texture(uR,k*vec2(2.7,1.9)+.3);
vec3 N=normalize(n);vec3 T_=normalize(cross(N,vec3(.01,1,.02))),B=cross(N,T_);N=normalize(N+(T_*(f.x+h.x*.7)+B*(f.y+h.y*.7))*(md>.5&&md<1.5?.1:.15));if(dot(N,V)<0.)N=-N;float nv=max(dot(N,V),0.);
// the sheet thins, opens in holes, and the bands between them draw into threads
float th=.5+.17*f.w+.11*h.w+.09*sin(st.x*94.2+seed),cut=md<.5?mix(-.1,1.05,smoothstep(.04,.27,ag))+.22*st.y*smoothstep(.03,.2,ag):md<1.5?-1.:mix(-.2,.95,smoothstep(.02,.15,gap))+.1*sin(st.y*3.14);
float aa=fwidth(th)+.01,al=smoothstep(cut-aa,cut+aa,th),rim=1.-smoothstep(cut,cut+.13,th);if(al<.01)discard;
vec3 d1=normalize(-V+(-N)*(md>.5&&md<1.5?.5:.16+.35*rim));vec3 bg=seen(w,d1,.1);float F=clamp(fres(nv)*1.7+.02,0.,1.);vec3 r=reflect(-V,N);vec3 c=mix(bg*vec3(.95,.985,.98),sky(vec3(r.x,abs(r.y),r.z),.05),F);
c+=sunC*pow(max(dot(r,sunD),0.),420.)*16.+sunC*pow(max(dot(refract(-V,N,.75),sunD),0.),40.)*1.1;c*=1.-.3*rim*(1.-rim)*4.;c+=(sunC*.05+vec3(.05,.07,.08))*rim*rim*(1.+.8*h.w);
float air=md<.5?smoothstep(.35,.0,st.y)*.5*smoothstep(.02,.1,ag):0.;c=mix(c,sunC*.3+vec3(.34,.42,.46),air*smoothstep(.3,.8,th));o=vec4(c,1.)*al*(md<.5?.92:1.);}`);
    this.pDr = this.prog(ENV + `in vec2 a;layout(location=1) in vec4 b;layout(location=2) in vec4 c;out vec2 q;out vec3 P,ax,ay;flat out vec2 k;uniform vec3 cx,cy;void main(){vec3 v=c.xyz;float r=b.w,sp=length(v);vec2 s=vec2(dot(v,cx),dot(v,cy));float l=length(s);s=l>.02?s/l:vec2(0,1);float len=r*(1.+min(c.w,9.))+l*.0011;float px=2.4/(res.y*VP[1][1])*max(dot(eye-b.xyz,normalize(cross(cx,cy))),.1);float rr=max(r,px*.55);ay=cx*s.x+cy*s.y;ax=cx*s.y-cy*s.x;P=b.xyz;vec3 w=b.xyz+ax*a.x*(rr/(1.+.35*min(c.w,3.))+px*.5)+ay*a.y*(len+px*.5);q=a;k=vec2(r/rr,c.w);gl_Position=VP*vec4(w,1);}`, ENV + LIT + `in vec2 q;in vec3 P,ax,ay;flat in vec2 k;out vec4 o;
void main(){vec2 s=q;s.x*=1.+.22*s.y*step(.4,k.y);float r2=dot(s,s);if(r2>1.)discard;vec3 V=normalize(eye-P),N=normalize(ax*s.x+ay*s.y+V*sqrt(1.-r2));
// in through the front of the drop, out through its back: what lies behind arrives upside down
vec3 t1=refract(-V,N,.75),e2=N-2.*dot(N,t1)*t1,t2=refract(t1,-e2,1.333);if(dot(t2,t2)<.01)t2=reflect(t1,-e2);float nv=max(dot(N,V),0.),F=fres(nv);vec3 r=reflect(-V,N);
vec3 c=seen(P,t2,.05)*.96;c=mix(c,sky(vec3(r.x,abs(r.y),r.z),.05),clamp(F*1.25,0.,1.));c+=sunC*pow(max(dot(r,sunD),0.),160.)*14.+sunC*pow(max(dot(t2,sunD),0.),48.)*5.;c*=1.-.45*smoothstep(.62,.95,r2)*(1.-F);
float e=fwidth(r2)*1.2;o=vec4(c,1.)*smoothstep(1.,1.-max(e,.12),r2)*k.x*k.x;}`);
    this.pCopy = this.prog(QV, `in vec2 uv;out vec4 o;uniform sampler2D uC,uD;void main(){gl_FragDepth=texture(uD,uv).r;o=texture(uC,uv);}`);
    this.pBr = this.prog(QV, `in vec2 uv;out vec4 o;uniform sampler2D uC;uniform vec2 dir;uniform float br;void main(){vec3 c=vec3(0);if(br>0.){vec2 e=1./vec2(textureSize(uC,0));for(int i=0;i<4;i++){vec3 q=texture(uC,uv+(vec2(i&1,i>>1)*2.-1.)*e).rgb;c+=min(max(q-1.6,0.),vec3(12.))*.25;}}else{float w[5]=float[5](.227,.1946,.1216,.054,.0162);c=texture(uC,uv).rgb*w[0];for(int i=1;i<5;i++)c+=(texture(uC,uv+dir*float(i)).rgb+texture(uC,uv-dir*float(i)).rgb)*w[i];}o=vec4(c,1);}`);
    this.pOut = this.prog(QV, `in vec2 uv;out vec4 o;uniform sampler2D uC,uH;uniform float split;uniform vec2 res;void main(){vec3 c=texture(uC,uv).rgb;if(gl_FragCoord.x>split)c+=texture(uH,uv).rgb*.32;c*=.8;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);o=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1);}`);
    // ---- meshes
    const gx = 260, gz = 300, v = new Float32Array((gx + 1) * (gz + 1) * 2), id = new Uint32Array(gx * gz * 6); let o = 0;
    for (let j = 0; j <= gz; j++) { const f = j / gz, z = 1.75 - 3.6 * f - 90 * f ** 7, wd = 1.6 + .85 * (1.75 - z); for (let i = 0; i <= gx; i++) { v[o++] = (i / gx * 2 - 1) * wd; v[o++] = z; } }
    o = 0; for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const a = j * (gx + 1) + i; id.set([a, a + gx + 1, a + 1, a + 1, a + gx + 1, a + gx + 2], o); o += 6; }
    const vao = (d, n, ix) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, n, gl.FLOAT, false, 0, 0); if (ix) { const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); } return { a, b, n: ix ? ix.length : 0 }; };
    this.grid = vao(v, 2, id);
    const bv = [], bi = []; for (let j = 0; j <= 40; j++) for (let i = 0; i <= 60; i++) { const th = j / 40 * Math.PI, ph = i / 60 * 6.28318; bv.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); } for (let j = 0; j < 40; j++) for (let i = 0; i < 60; i++) { const a = j * 61 + i; bi.push(a, a + 1, a + 61, a + 1, a + 62, a + 61); } this.sph = vao(new Float32Array(bv), 3, new Uint32Array(bi));
    const sx = 240, sy = 36, sv = [], si = []; for (let j = 0; j <= sy; j++) for (let i = 0; i <= sx; i++) sv.push(i / sx, j / sy); for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { const a = j * (sx + 1) + i; si.push(a, a + 1, a + sx + 1, a + 1, a + sx + 2, a + sx + 1); } this.sm = vao(new Float32Array(sv), 2, new Uint32Array(si));
    this.MAX = 900; this.db = new Float32Array(this.MAX * 8); this.dq = vao(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2); this.di = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.di); gl.bufferData(gl.ARRAY_BUFFER, this.db, gl.DYNAMIC_DRAW); for (const [l, of] of [[1, 0], [2, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, of); gl.vertexAttribDivisor(l, 1); } gl.bindVertexArray(null);
    this.img = null; this.size();
  }
  size() {
    const w0 = this.w, h0 = this.h; super.size(); if (w0 === this.w && h0 === this.h && this.bl) return; const gl = this.gl; for (const b of this.bl ?? []) { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); }
    const w = Math.max(2, this.w >> 2), h = Math.max(2, this.h >> 2); this.bl = [0, 1].map(() => { const t = this.tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); return { t, f: this.fbo(t), w, h }; });
  }
  view(as) { const k = this.near, m = (a, b) => a.map((q, i) => q + (b[i] - q) * k), wide = as > 1.2, ob = this.o; return { e: m(wide ? [0, .92, 1.75] : [.1, 1.05, 1.95], [ob.x - .05, .4, .72]), c: m([wide ? 0 : .22, .06, -.12], [ob.x, .07, ob.z]), fy: wide ? .62 : .78 }; }
  cam() {
    const as = this.w / this.h, { e, c, fy } = this.view(as);
    const nr = (a) => { const l = Math.hypot(...a); return a.map((q) => q / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = nr(e.map((q, i) => q - c[i])), x = nr(cr([0, 1, 0], z)), y = cr(z, x), f = 1 / Math.tan(fy / 2), n = .1, r = 200, V = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dt(x, e), -dt(y, e), -dt(z, e), 1], Q = [f / as, 0, 0, 0, 0, f, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0], M = new Float32Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let q = 0; q < 4; q++) s += Q[q * 4 + j] * V[i * 4 + q]; M[i * 4 + j] = s; } this.C = { e, x, y, z, f, as }; return M;
  }
  pick(u, v) { this.cam(); const { e, x, y, z, f, as } = this.C, a = (u * 2 - 1) * as / f, b = (1 - v * 2) / f, d = [0, 1, 2].map((i) => x[i] * a + y[i] * b - z[i]), t = -e[1] / Math.min(d[1], -.05); return [e[0] + d[0] * t, e[2] + d[2] * t]; }
  put(p, v, r, s, l, w = 0) { if (this.dr.length < this.MAX) this.dr.push({ p, v, r, s, l, w }); }
  /** click: lifts the coconut out if it lies in the water, else drops it at the place */
  act(x, z) { const o = this.o; if (o.s === 'float') { o.s = 'lift'; o.t = 0; o.v = 0; this.sheets.push({ md: 2, t: 0, s: Math.random() * 9 }); } else if (o.s !== 'fall') { if (x !== undefined) { o.x = Math.max(-1.2, Math.min(1.4, x)); o.z = Math.max(-1.6, Math.min(.5, z)); } o.y = 1.15; o.v = -1; o.s = 'fall'; } }
  hit(sp) {
    const o = this.o, R = .1, V0 = Math.min(3, .55 * sp); this.sheets.push({ md: 0, t: 0, V: V0, x: o.x, z: o.z, s: Math.random() * 9 }); this.sheets.push({ md: 1, t: -.27, V: 1.95 + Math.random() * .4, x: o.x, z: o.z, s: Math.random() * 9 }); this.taps.push([o.x, o.z, -.105, -.085]);
    for (let i = 0; i < 330; i++) { const a = Math.random() * 6.283, late = Math.random() * .16, u = Math.random(), up = V0 * (.55 + .85 * u * (1 - late * 2.4)), out = V0 * (.35 + .55 * Math.random()), r = .0011 + .0062 * Math.random() ** 3.2, q = R * (1 + Math.random() * .25); this.put([o.x + Math.cos(a) * q, .01, o.z + Math.sin(a) * q], [Math.cos(a) * out, up, Math.sin(a) * out], r, Math.random() < .35 ? 2 + Math.random() * 5 : .3, 2, late); }
  }
  life(dt) {
    const o = this.o, R = .1; o.t += dt; const D = this.demo; if (D.on) { D.t -= dt; if (D.t < 0) { const up = o.s === 'float'; this.act(.2 + Math.random() * .35, -.25 + Math.random() * .3); D.t = up ? 3 : 4.2; } }
    if (o.s === 'fall') { o.v -= 9.81 * dt; o.y += o.v * dt; if (o.y < R * .8) { o.s = 'float'; o.t = 0; o.wet = 1; this.hit(-o.v); o.v *= .5; } }
    else if (o.s === 'float') { const sub = Math.min(1, Math.max(0, (R - o.y) / (2 * R))), v0 = o.v; o.v += (-9.81 + 9.81 * 1.75 * sub) * dt; o.v *= Math.exp(-dt * 3.4 * sub); o.y += o.v * dt; if (sub > 0 && sub < 1 && Math.abs(v0) > .03) this.taps.push([o.x, o.z, .12, o.v * dt * .55]); }
    else if (o.s === 'lift') { o.v = Math.min(.95, o.v + dt * 2.6); o.y += o.v * dt; const g = o.y - R; if (o.y > 1.2) o.s = 'out';
      if (g > .0 && g < .16) for (let i = 0; i < 3; i++) if (Math.random() < dt * 60) { const a = Math.random() * 6.283, q = R * (.35 + .4 * Math.random()); this.put([o.x + Math.cos(a) * q, o.y - R * .85, o.z + Math.sin(a) * q], [Math.cos(a) * .12, o.v * .4 - Math.random() * .3, Math.sin(a) * .12], .0018 + .0035 * Math.random(), 5 + Math.random() * 8, 2); }
      if (g < .03) this.taps.push([o.x, o.z, .13, o.v * dt * .8]); }
    if (o.s === 'lift' || o.s === 'out') { const rate = 46 * Math.exp(-o.t * 1.25) + .8; if (o.y > R * 1.4 && Math.random() < rate * dt) { const a = Math.random() * 6.283, q = R * .28 * Math.random(); this.put([o.x + Math.cos(a) * q, o.y - R * 1.0, o.z + Math.sin(a) * q], [0, o.s === 'lift' ? o.v * .3 : 0, 0], .0026 + .0022 * Math.random(), o.t < 1 ? 3 + 4 * Math.random() : .5, 3); } o.wet = Math.max(.25, o.wet - dt * .06); if (o.s === 'out') o.y += (1.2 - o.y) * dt; }
    for (const s of this.sheets) s.t += dt; this.sheets = this.sheets.filter((s) => s.md === 0 ? s.t < .42 : s.md === 1 ? s.t < .45 : o.s === 'lift' && o.y - R < .17);
    for (const d of this.dr) { if (d.w > 0) { d.w -= dt; continue; } const k = Math.exp(-dt * .0016 / d.r); d.v[0] *= k; d.v[2] *= k; d.v[1] = d.v[1] * k - 9.81 * dt; for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * dt; d.s *= Math.exp(-dt * 11); d.l -= dt; if (d.p[1] < -.01 && d.v[1] < 0) { d.l = 0; if (d.r > .0024 && this.taps.length < 22) this.taps.push([d.p[0], d.p[2], .017 + d.r * 2, -Math.min(.0058, d.r * 1.25)]); } }
    this.dr = this.dr.filter((d) => d.l > 0);
  }
  tick(dt) {
    dt = Math.min(dt, .034) * this.slow; const gl = this.gl, n = Math.max(1, Math.round(dt / .0084)); this.t += dt; this.life(dt); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.none);
    for (let i = 0; i < n; i++) { const tp = i ? [] : this.taps.splice(0, 24), f = new Float32Array(96); tp.forEach((q, j) => f.set(q, j * 4)); this.use(this.pG, { uG: this.G[0].t }, { dt: dt / n }); gl.uniform4fv(this.pG.u.tp, f); gl.uniform1i(this.pG.u.nt, tp.length); this.pass(this.G[1]); this.G.reverse(); }
    this.use(this.pN, { uG: this.G[0].t }); this.pass(this.GN);
  }
  /** where the coconut sits on the moving water: the same long waves as the shader's */
  swellAt(x, z) { const W = [[.92, .39, 1.05, .05], [.99, -.1, 1.75, .03], [.75, .66, 2.6, .019], [.87, -.49, 3.9, .012], [.42, .9, 5.6, .0078], [1, .05, 8.3, .0052], [.62, -.78, 11.5, .0034]]; return W.reduce((s, w, i) => s + (Math.exp(Math.sin((x * w[0] + z * w[1]) * w[2] + Math.sqrt(9.81 * w[2]) * (this.t % 3600) + i * 1.7) - 1) - .47) * w[3] * 1.25, 0); }
  draw() {
    this.size(); const gl = this.gl, VP = this.cam(), { e, x, y, z, f, as } = this.C, a = this.sun * Math.PI / 180, az = -1.72, o = this.o, h = this.swellAt(o.x, o.z), fl = o.s === 'float' ? 1 : Math.max(0, 1 - o.y * 2);
    const sunD = [Math.cos(a) * Math.cos(az), Math.sin(a), Math.cos(a) * Math.sin(az)], lo = Math.max(0, 1 - this.sun / 40), sunC = [3.1, 2.9 - .9 * lo, 2.55 - 1.6 * lo], [A, B] = this.sc, sp = this.split * this.w;
    const U = { VP, eye: e, sunD, sunC, t: this.t % 3600, ob: [o.x, o.y + h * fl, o.z, .1], res: [this.w, this.h], split: sp, wetO: o.wet, cx: x, cy: y, cz: z, ff: [as / f, 1 / f] }, T = { uR: this.tR, uO: this.tO, uG: this.GN.t, uF_: this.tF, uB: this.tB };
    gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(this.none); this.use(this.pSky, T, U); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.grid.a); this.use(this.pSurf, T, U); gl.drawElements(gl.TRIANGLES, this.grid.n, gl.UNSIGNED_INT, 0); gl.bindVertexArray(this.sph.a); this.use(this.pNut, T, U); gl.drawElements(gl.TRIANGLES, this.sph.n, gl.UNSIGNED_INT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.f); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.ALWAYS); gl.bindVertexArray(this.none); this.use(this.pCopy, { uC: A.t, uD: A.d }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LEQUAL);
    gl.bindTexture(gl.TEXTURE_2D, A.t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.ceil(sp), 0, this.w, this.h); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const TC = { ...T, uC: A.t };
    gl.bindVertexArray(this.sm.a); for (const s of this.sheets) if (s.t > 0) { this.use(this.pSheet, TC, { ...U, T: s.t, V0: s.V ?? 0, seed: s.s, md: s.md, gap: Math.max(0, o.y - .1), org: s.md === 2 ? [o.x, o.y + h * fl, o.z, .1] : [s.x, 0, s.z, .1] }); gl.drawElements(gl.TRIANGLES, this.sm.n, gl.UNSIGNED_INT, 0); }
    let n = 0; for (const d of this.dr) if (d.w <= 0) { this.db.set([...d.p, d.r, ...d.v, d.s], n * 8); n++; } if (n) { gl.bindVertexArray(this.dq.a); gl.bindBuffer(gl.ARRAY_BUFFER, this.di); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.db, 0, n * 8); this.use(this.pDr, TC, U); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    gl.disable(gl.SCISSOR_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.none); const [b0, b1] = this.bl;
    this.use(this.pBr, { uC: B.t }, { br: 1 }); this.pass(b0); for (const k of [1, 2.4]) { this.use(this.pBr, { uC: b0.t }, { br: 0, dir: [k / b0.w, 0] }); this.pass(b1); this.use(this.pBr, { uC: b1.t }, { br: 0, dir: [0, k / b0.h] }); this.pass(b0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); this.use(this.pOut, { uC: B.t, uH: b0.t }, U); gl.drawArrays(gl.TRIANGLES, 0, 3); this.frame++;
  }
}
window.Close = Close;
