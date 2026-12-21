// The leaf playground's drawing side: WebGL2 calls and the page's wiring only. Everything computed (the leaves' pictures,
// the street's triangles, the wind, the heap, every leaf) comes from wasm/accra-leaves through pointers.
// N_GLSL, LEAF_SHAPE_GLSL, LEAF_TINT_GLSL, HEAP_GLSL: src/render/leafGlsl.ts, the game's too (build.mjs puts it in)
const LIGHT = `
uniform vec3 uSun,uSunC,uSkyC,uGndC,uFog,uEye; uniform float uExp,uHaze,uTime,uWet; uniform highp sampler2DShadow uSh; uniform mat4 uShM;
float shadow(vec3 p,float b){ vec4 q=uShM*vec4(p,1.); vec3 s=q.xyz*.5+.5; if(s.x<0.||s.y<0.||s.x>1.||s.y>1.||s.z>1.) return 1.; float a=0.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) a+=texture(uSh,vec3(s.xy+vec2(i,j)*1.15/2048.,s.z-b)); return a/9.; }
float ggx(vec3 n,vec3 v,vec3 l,float r){ vec3 h=normalize(v+l); float a=r*r,nh=max(dot(n,h),0.),d=nh*nh*(a*a-1.)+1.; float k=a*.5+.05; float nl=max(dot(n,l),0.),nv=max(dot(n,v),0.02); float f=.04+.96*pow(1.-max(dot(v,h),0.),5.); return min(a*a/(3.14159*d*d)*f/(4.*(nl*(1.-k)+k)*(nv*(1.-k)+k)),6.)*nl; }
vec3 hemi(vec3 n){ return mix(uGndC,uSkyC,n.y*.5+.5); }
vec3 done(vec3 c,vec3 p){ float d=length(p-uEye); c=mix(c,uFog,1.-exp(-pow(d*uHaze,1.4))); c*=uExp; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); return pow(clamp(c,0.,1.),vec3(1./2.2)); }`;
const LEAF_VS = `#version 300 es
precision highp float; precision highp sampler2DArray;
layout(location=0) in vec2 aP; layout(location=1) in vec4 a0; layout(location=2) in vec4 a1; layout(location=3) in vec4 a2; layout(location=4) in vec4 a3;
uniform mat4 uVP; uniform float uTime,uWindA,uFlat; uniform vec2 uWindD;
out vec2 vUV; out vec3 vW,vN,vT; flat out float vL; flat out vec4 vA; out float vB;
${LEAF_SHAPE_GLSL}
void main(){ float u=aP.x,t=aP.y; vec3 p,n,pt; leafForm(u,t,p,n,pt);
  vec3 c=a0.xyz; if(a3.w>1.5){ float ph=c.x*1.3+c.z*.9; float g=uWindA; c.xz+=uWindD*g*(.018+.022*sin(uTime*1.7+ph)); c.y+=g*.012*sin(uTime*2.3+ph*1.7); }
  vec3 w=c+qr(a1,p); vW=w; vN=qr(a1,n); vT=qr(a1,normalize(pt)); vUV=vec2(u*.5+.5,t); vL=a0.w; vA=vec4(a3.x,a3.y,a2.w,a3.w); vB=abs(u); gl_Position=uVP*vec4(w,1.); }`;
const LEAF_FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 vUV; in vec3 vW,vN,vT; flat in float vL; flat in vec4 vA; in float vB; out vec4 o; uniform sampler2DArray uCol,uNrm; uniform vec4 uDbg;
${LIGHT}${LEAF_TINT_GLSL}
void main(){ vec4 c=texture(uCol,vec3(vUV,vL)); float lod=log2(max(max(length(dFdx(vUV*vec2(128,256))),length(dFdy(vUV*vec2(128,256)))),1.)); float a=c.a*(1.+lod*.28); a=clamp((a-.5)/max(fwidth(a),.08)+.5,0.,1.); if(a<.06) discard;
  vec4 m=texture(uNrm,vec3(vUV,vL)); vec3 V=normalize(uEye-vW); vec3 n=normalize(vN),t=normalize(vT-n*dot(n,vT)),b=cross(n,t); bool back=dot(n,V)<0.; 
  vec2 g=(m.xy-.5)*2.; n=normalize(n-(b*g.x*-1.-t*g.y*-1.)*.9); if(back) n=-n;
  vec3 alb=mix(c.rgb,uDbg.rgb,uDbg.a); float s=vA.z; alb=leafTint(alb,s); if(back) alb=leafBack(alb);
  float wet=vA.y; alb*=mix(1.,.5,wet*.85); float gl=mix(m.a*(back?.4:1.),.82,wet*.8); float r=mix(.85,.24,gl);
  float ao=vA.x; float sh=shadow(vW+n*.004,.0009); float nl=dot(n,uSun);
  vec3 dif=alb*(uSunC*sh*max(nl,0.)+hemi(n)*ao*mix(.65,1.,vA.x));
  float th=m.b*(1.-wet*.45); float bt=max(-nl,0.)*.75+.25*pow(max(dot(-V,uSun),0.),4.); vec3 tc=pow(alb,vec3(.72))*vec3(1.15,1.1,.5); dif+=tc*uSunC*sh*th*bt*.95;
  dif+=tc*uSkyC*th*.10*ao;
  vec3 sp=uSunC*sh*ggx(n,V,uSun,r); vec3 R=reflect(-V,n); float fr=.04+.5*pow(1.-max(dot(n,V),0.),5.); sp+=mix(uGndC,uSkyC*1.25,smoothstep(-.2,.5,R.y))*fr*gl*ao*mix(.55,.3,wet);
  o=vec4(done(dif+sp,vW),a); }`;
const LEAF_FAR_FS = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 vUV; in vec3 vW,vN; flat in float vL; flat in vec4 vA; out vec4 o; uniform sampler2DArray uCol; uniform vec4 uDbg;
${LIGHT}${LEAF_TINT_GLSL}
void main(){ vec4 c=texture(uCol,vec3(vUV,vL)); float lod=log2(max(length(dFdy(vUV*vec2(128,256))),1.)); float a=clamp((c.a*(1.+lod*.3)-.5)/max(fwidth(c.a),.12)+.5,0.,1.); if(a<.06) discard; vec3 V=normalize(uEye-vW),n=normalize(vN); if(dot(n,V)<0.) n=-n;
  float s=vA.z; vec3 alb=leafTint(mix(c.rgb,uDbg.rgb,uDbg.a),s); alb*=mix(1.,.55,vA.y*.85);
  float ao=vA.x,sh=shadow(vW+n*.006,.0012),nl=dot(n,uSun); vec3 col=alb*(uSunC*sh*max(nl,0.)+hemi(n)*ao)+pow(alb,vec3(.72))*vec3(1.15,1.1,.5)*uSunC*sh*max(-nl,0.)*.35; float gl=mix(.25,.7,vA.y); col+=uSunC*sh*ggx(n,V,uSun,mix(.7,.35,gl))*.6; o=vec4(done(col,vW),a); }`;
const SCENE_VS = `#version 300 es
precision highp float; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aM;
uniform mat4 uVP,uM; out vec3 vW,vN,vL; out float vM; void main(){ vec4 w=uM*vec4(aP,1.); vW=w.xyz; vL=aP; vN=mat3(uM)*aN; vM=aM; gl_Position=uVP*w; }`;
const SCENE_FS = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec3 vW,vN,vL; in float vM; out vec4 o; uniform sampler2D uField; uniform float uToday,uRot; uniform vec3 uPaint,uLoad; uniform vec4 uCar[2]; uniform sampler2DArray uLit; uniform vec2 uHeap; uniform float uDbgK;
${LIGHT}${N_GLSL}
vec2 fld(vec2 p){ return texture(uField,(p-vec2(-150.,-5.))/vec2(159.,11.)).rg; }
float roadD(vec2 p){ vec2 q=p-vec2(3.,0.)+1.7; return min(max(q.x,q.y),0.)+length(max(q,0.))-1.7; }
// ---- today's heaps, from the game: groundGlsl.ts leafCell and roadMaterial.ts leafPile (the leaf-litter scan stands in as a noise of its mean colour)
float leafCell(vec2 p,float dens,float px,float salt,inout vec3 c,inout vec2 g,inout float ao){ vec2 cq=p/.24,ci=floor(cq)+salt*37.,cf=(fract(cq)-.5)*.24; float h=h1(ci); if(h>=dens) return 0.;
  float a1=h1(ci+91.),h2=h1(ci+173.),h3=h1(ci+311.),an=a1*6.2832,ca=cos(an),sa=sin(an); vec2 q=vec2(ca*cf.x+sa*cf.y,ca*cf.y-sa*cf.x)-(vec2(h2,h3)-.5)*.04; float L=mix(.035,.075,h2),xl=clamp(q.x/L,-1.,1.),wl=L*mix(.3,.48,h3)*(1.-xl*xl)*(1.+.3*xl),d=max(abs(q.y)-wl,abs(q.x)-L);
  float a=1.-smoothstep(-.5*px,.5*px+.002,d); ao=max(ao,1.-smoothstep(0.,.01+px,d)); if(a<=0.) return 0.; float k=h/dens;
  vec3 col=k<.42?vec3(.36,.25,.1):k<.72?vec3(.2,.12,.06):k<.86?vec3(.33,.11,.05):k<.95?vec3(.11,.08,.045):vec3(.16,.18,.07); col*=(.78+.44*h3)*(1.-.3*(1.-smoothstep(0.,max(.0025,px),abs(q.y)))*step(abs(q.x),.9*L));
  float cu=clamp(q.y/max(wl,1e-4),-1.,1.)*(.25+.5*h2); c=mix(c,col,a); g=mix(g,vec2(-sa,ca)*cu,a); return a; }
void over(vec2 q,float d,float px,float s,float sh,inout vec3 pc,inout vec2 pg,inout float cov){ vec3 t=vec3(0); vec2 tg=vec2(0); float ao=0.; float a=leafCell(q,d,px,s,t,tg,ao); ao*=.45; pc*=1.-ao; pg*=1.-ao; cov=cov*(1.-ao)+ao; pc=pc*(1.-a)+t*sh; pg=pg*(1.-a)+tg; cov=cov*(1.-a)+a; }
void main(){ int m=int(vM+.25); vec3 n=normalize(vN),V=normalize(uEye-vW); if(dot(n,V)<0.) n=-n; vec3 c=vec3(.5); float r=.9; vec2 p=vW.xz; float ao=1.; vec3 em=vec3(0); float spec=1.;
  float px=max(length(dFdx(vW)),length(dFdy(vW))); float nr=1.-smoothstep(.004,.02,px);
  if(m<=2||m==5){ float d=roadD(p); vec2 bump=vec2(0); float w=uWet;
    if(m==0){ float a=vn(p*260.),b=vn(p*95.); float big=fb(p*.5); float ag=mix(.5,a*.6+b*.4,nr); c=mix(vec3(.034,.034,.036),vec3(.115,.11,.102),smoothstep(.35,.9,ag)*.7+.2*big);
      c*=.85+.3*vn(p*2.3+4.); bump=vec2(vn(p*210.)-vn(p*210.+vec2(.8,0)),vn(p*210.)-vn(p*210.+vec2(0,.8)))*.55*nr;
      if(p.y<-3.45&&p.x<.75) c=mix(vec3(.22,.12,.07),vec3(.30,.18,.105),big)*(.8+.4*ag); float lane=exp(-pow((abs(p.y-1.85)-.72)/.28,2.))*step(0.,d); c*=1.-.16*lane; c*=1.-.28*exp(-pow((p.y-1.85)/.2,2.))*fb(p*vec2(.6,3.));
      float dash=step(fract(p.x/4.),.45)*(1.-smoothstep(.045,.055,abs(p.y-3.75))); c=mix(c,vec3(.62,.6,.54),dash*smoothstep(.3,.55,fb(p*9.))*.85);
      float du=exp(-max(d,0.)/.55)*smoothstep(.2,.75,fb(p*1.7+11.)); c=mix(c,vec3(.235,.145,.085)*(.75+.5*ag),du*.8); r=.93; }
    else if(m==1){ vec2 q=p/vec2(.2,.1); float row=floor(q.y); q.x+=.5*mod(row,2.); vec2 id=floor(q),f=fract(q); vec2 e=min(f,1.-f)*vec2(.2,.1); float j=min(e.x,e.y); float h=mix(h1(id),.5,smoothstep(.02,.06,px)); c=mix(vec3(.205,.185,.168),vec3(.29,.245,.21),h)*(.8+.4*mix(.5,vn(p*150.),nr))*(.82+.36*fb(p*.9)); if(h>.8) c*=vec3(1.05,.82,.72);
      float gr=1.-smoothstep(.0025,.0055+px,j); gr*=1.-smoothstep(.008,.03,px); c=mix(c,vec3(.12,.08,.05),gr*.85); bump=(step(e.x,e.y)>.5?vec2(sign(f.x-.5),0):vec2(0,sign(f.y-.5)))*(1.-smoothstep(.003,.009,j))*.5*nr; bump+=vec2(vn(p*120.)-.5,vn(p*120.+9.)-.5)*.16*nr; c=mix(c,vec3(.36,.23,.14),.35*smoothstep(.45,.8,fb(p*1.1+3.))); }
    else if(m==2){ float s=p.x<1.3?p.x:(p.y<-1.7?1.3+1.7*1.5708-(p.y+1.7):1.3+1.7*(1.5708-atan(p.y+1.7,p.x-1.3))); float bl=s/.9; float k=floor(bl); float f=abs(fract(bl)-.5); c=vec3(.40,.385,.35)*(.75+.5*fb(vec2(s,vW.y*2.+p.y)*9.)); float paint=smoothstep(.36,.52,fb(vec2(s*5.,vW.y*14.+p.y*9.))+.1); c=mix(c,mod(k,2.)<.5?vec3(.028):vec3(.46,.45,.42),paint*.82); c*=1.-.75*smoothstep(.492,.497,f);
      float low=1.-smoothstep(0.,.11,vW.y); c=mix(c,vec3(.17,.115,.075),low*.62*step(n.y,.6)); r=.82; bump=vec2(vn(p*90.+vW.y*80.)-.5)*.12*nr; }
    else { c=mix(vec3(.30,.155,.085),vec3(.43,.255,.15),fb(p*7.))*(.7+.6*mix(.5,vn(p*130.),nr)); bump=vec2(vn(p*60.)-vn(p*60.+vec2(1,0)),vn(p*60.)-vn(p*60.+vec2(0,1)))*.5; }
    if(uToday<.5){ vec2 f=fld(p); float h=f.x+f.y; if(d<0.&&d>-.14&&n.y>.5) h=0.; float e=.07; vec2 f1=fld(p+vec2(e,0))+fld(p-vec2(e,0))+fld(p+vec2(0,e))+fld(p-vec2(0,e)); float hs=(f1.x+f1.y)*.25; if(n.y>.5||m==2){ float up=m==2&&n.y<.5?vW.y:0.; ao*=1.-.62*smoothstep(.0,.035,max(h,hs)-up*.6);
        float st=smoothstep(.0,.05,f1.y*.25+fb(p*8.)*.03-.012)*uRot; c=mix(c,c*vec3(.34,.27,.20),st*.85); w=max(w,st*.6);
        float far=smoothstep(uHeap.x*.62,uHeap.x*.95,length(vW-uEye)); if(far>0.&&n.y>.5){ float cv=(1.-exp(-(f.x+f1.x*.25)*.5/.011))*far; vec3 mc=textureLod(uLit,vec3(.5,.5,2),10.).rgb; mc=mix(mc,dot(mc,vec3(.3,.6,.1))*vec3(1.22,.97,.72),TOP_S)*TOP_B*(.8+.4*fb(p*3.)); if(uDbgK>.5) mc=vec3(.03,.07,.70); c=mix(c,mc,cv*.92); ao=mix(ao,1.,cv*.7); w*=1.-cv; } } }
    else if(m<2||m==5){ float patch_=smoothstep(.28,.62,fb(p*.55+vec2(3,8))); float dens=0.; if(d>0.) dens=exp(-pow(d/(.2+.45*vn(p*.8)),1.3))*(.35+.8*patch_); else if(p.y<-1.6) dens=exp(-pow((p.y+2.3)/.32,2.))*.8*step(p.x,.9); dens=min(dens,.95);
      if(dens>.01){ float hn=vn(p*1.9)*.6+vn(p*5.3)*.4; float H=.07*smoothstep(.1,.45,dens)*smoothstep(.15,.6,hn),deep=smoothstep(0.,.025,H); vec2 par=V.xz/max(V.y,.3); vec3 lm=vec3(.16,.1,.05); float ml=fb(p*60.)*1.3-.65; vec3 mc=lm*(1.+ml); float me=H+ml*.01,mm=clamp((me-.008)/max(.0004,1.5*fwidth(H)),0.,1.); float cov=.3*smoothstep(0.,.008,H)*(1.-mm); vec3 pc=mc*1.25*mix(.72,1.05,smoothstep(.008,.05,H))*mm; cov=cov*(1.-mm)+mm; vec2 pg=vec2(0); vec2 qa=p+par*H; float da=mix(dens,.95,smoothstep(.004,.015,H)); float sa=mix(1.,.9,deep);
        over(qa,da,px,11.,sa,pc,pg,cov); over(qa+vec2(.12,.07),da,px,23.,sa,pc,pg,cov); if(deep>0.){ vec2 qb=p+par*(H+.015); over(qb+vec2(.05,.17),.8*deep,px,31.,1.1,pc,pg,cov); over(qb+vec2(.17,.02),.8*deep,px,43.,1.1,pc,pg,cov); }
        c=c*(1.-cov)+pc; bump=bump*(1.-cov)+pg*.6; } }
    n=normalize(n+vec3(-bump.x,0,-bump.y)*(n.y>.5?1.:.4)); c*=mix(1.,.45,w); r=mix(r,.18,w*smoothstep(.35,.7,fb(p*1.3+2.)+w*.25)); spec=mix(.35,.85,w);
    for(int i=0;i<2;i++){ vec4 k=uCar[i]; if(k.z>0.){ vec2 q=max(abs(p-k.xy)-k.zw*.8,0.); ao*=1.-.8*exp(-dot(q,q)*9.)*step(vW.y,.2); } } ao*=mix(.62,1.,smoothstep(0.,.5,abs(m==1?(p.x<.9&&p.y>-2.6?-(p.y+2.3):1.):1.))); }
  else if(m==3){ vec2 q=abs(n.z)>.5?vW.xy:vW.zy; float y=vW.y-.14; c=vec3(.50,.43,.315)*(.82+.36*fb(q*1.3)); c=mix(c,vec3(.33,.31,.275),smoothstep(.62,.74,fb(q*vec2(3.,2.)+5.))*.5); float sp=smoothstep(.62,0.,y+.4*(fb(q*vec2(4.,1.4))-.5)); c=mix(c,vec3(.27,.125,.062),sp*.8); float run=smoothstep(.55,.9,vn(vec2(q.x*7.,q.y*.5)))*smoothstep(.6,1.95,y); c*=1.-.5*run; n=normalize(n+(vn(q*70.)-.5)*.10*nr+(vn(q*9.)-.5)*.05); ao*=.5+.5*smoothstep(0.,.45,y); float bl=abs(fract(q.y/.22+.1)-.5); c*=1.-.07*smoothstep(.47,.5,bl); }
  else if(m==4){ c=vec3(.42,.40,.365)*(.65+.6*fb(vW.xz*5.+vW.y*3.)); c=mix(c,vec3(.09,.095,.08),smoothstep(.5,.75,fb(vW.xz*2.3+9.))*.65); }
  else if(m==6){ float a=atan(vL.z+1.08,vL.x+.85); vec2 q=vec2(a*3.,vL.y*2.2); float f=vn(vec2(q.x*3.4+vn(q*2.)*1.4,q.y*1.4)); float f2=vn(vec2(q.x*9.,q.y*4.)); c=mix(vec3(.035,.027,.021),vec3(.165,.135,.105),smoothstep(.25,.7,f*.7+f2*.3)); n=normalize(n+vec3(f-.5,0,f2-.5)*.55); c=mix(c,vec3(.33,.2,.12),smoothstep(.6,.1,vW.y)*.5); }
  else if(m==7){ c=vec3(.40,.39,.365)*(.75+.5*fb(vW.xy*4.)); }
  else if(m==8){ float rb=fract(vW.x*6.); c=vec3(.075,.17,.19)*(.8+.4*fb(vW.xy*3.)); n=normalize(n+vec3((smoothstep(.0,.12,rb)-smoothstep(.12,.24,rb))*.8,0,0)); c=mix(c,vec3(.27,.12,.06),smoothstep(.58,.75,fb(vW.xy*vec2(5.,2.)))*.8); c=mix(c,vec3(.33,.18,.1),smoothstep(.6,.14,vW.y)*.6); r=.55; }
  else { // a vehicle
    float dirt=smoothstep(.75,.2,vL.y)*(.4+.6*fb(vL.xy*5.)); if(m==20){ c=uPaint; r=.28; } else if(m==21){ c=vec3(.015,.02,.022); r=.07; spec=2.4; } else if(m==22){ c=vec3(.022); r=.95; } else if(m==23){ c=vec3(.10); r=.5; } else if(m==24){ c=uPaint.r>.4&&uPaint.b>.4?vec3(.72,.27,.015):uPaint; r=.3; } else if(m==25){ c=vec3(.9); r=.1; em=vec3(.5,.48,.4); } else if(m==26){ c=vec3(.4,.02,.02); em=vec3(.22,.01,.01); r=.2; } else { c=uLoad*(.6+.8*fb(vL.xz*9.+vL.y*6.)); r=.95; } if(m==20||m==24||m==21) c=mix(c,vec3(.36,.22,.13),dirt*.55); r=mix(r,.9,dirt*.6); ao*=mix(.55,1.,smoothstep(.0,.8,vL.y)); }
  float sh=shadow(vW+n*.012,.0007),nl=max(dot(n,uSun),0.); vec3 col=c*(uSunC*sh*nl+hemi(n)*ao); col+=uSunC*sh*ggx(n,V,uSun,max(r,.06))*spec; vec3 R=reflect(-V,n); float fr=.04+.96*pow(1.-max(dot(n,V),0.),5.); col+=mix(uGndC,uSkyC*1.3,smoothstep(-.1,.35,R.y))*fr*pow(1.-r,1.6)*spec*ao; o=vec4(done(col+em,vW),1.); }`;
const CORE_VS = `#version 300 es
precision highp float; layout(location=0) in vec2 aP; layout(location=1) in float aX; uniform mat4 uVP; uniform sampler2D uField; uniform vec3 uEye,uLeft; uniform float uTileN; out vec3 vW; out float vK;
float roadD(vec2 p){ vec2 q=p-vec2(3.,0.)+1.7; return min(max(q.x,q.y),0.)+length(max(q,0.))-1.7; }
void main(){ vec2 p=vec2(aX+aP.x*3.,-3.6+aP.y*6.2); vec2 f=texture(uField,(p-vec2(-150.,-5.))/vec2(159.,11.)).rg; float g=roadD(p)<-.13?.14:0.;
  // as single leaves thin out with distance, the sheet rises through them to the top of the heap
  float d=length(vec3(p.x,g,p.y)-uEye); vK=1.-uLeft.y*(1.-smoothstep(uLeft.x*.4,uLeft.x,d)); vW=vec3(p.x,g+f.g+f.r*vK*.92-.003,p.y); gl_Position=uVP*vec4(vW,1.); }`;
const CORE_FS = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec3 vW; in float vK; out vec4 o; uniform sampler2D uField; uniform sampler2DArray uLit; uniform float uRot; uniform vec2 uHeap; uniform vec4 uDbg;
${LIGHT}${N_GLSL}${HEAP_GLSL}
// the litter tile, turned and shifted cell by cell so its repeat is never seen
vec4 tile(vec2 p,float l){ vec2 q=p*1.15; vec2 sk=vec2(q.x-q.y*.57735,q.y*1.1547); vec2 b=floor(sk),f=fract(sk); vec3 w; vec2 a1,a2,a3; if(f.x+f.y<1.){ a1=b; a2=b+vec2(1,0); a3=b+vec2(0,1); w=vec3(1.-f.x-f.y,f.x,f.y); } else { a1=b+1.; a2=b+vec2(0,1); a3=b+vec2(1,0); w=vec3(f.x+f.y-1.,1.-f.x,1.-f.y); }
  w=pow(w,vec3(9.)); w/=w.x+w.y+w.z; vec2 dx=dFdx(p)*.5,dy=dFdy(p)*.5; vec4 s=vec4(0); vec2 A[3]=vec2[3](a1,a2,a3); for(int i=0;i<3;i++){ float an=h1(A[i])*6.2832; mat2 R=mat2(cos(an),sin(an),-sin(an),cos(an)); float wi=i==0?w.x:i==1?w.y:w.z; if(wi>.02) s+=wi*textureGrad(uLit,vec3(R*p*.5+vec2(h1(A[i]+9.),h1(A[i]+31.)),l),R*dx,R*dy); } return s; }
float roadD(vec2 p){ vec2 q=p-vec2(3.,0.)+1.7; return min(max(q.x,q.y),0.)+length(max(q,0.))-1.7; }
void main(){ vec2 p=vW.xz,uv=(p-vec2(-150.,-5.))/vec2(159.,11.); vec2 f=texture(uField,uv).rg; float rd=roadD(p); if(rd<.001&&rd>-.2) discard; float dist=length(vW-uEye); if(h1(gl_FragCoord.xy)<smoothstep(uHeap.x*.7,uHeap.x*.97,dist)) discard;
  float px=max(length(dFdx(vW)),length(dFdy(vW))); vec4 t=vec4(0); float m=0.,k=vK;
  // its top is the loose leaves where they are no longer drawn singly: whole ones, as many as lie there
  if(k>.02){ vec4 tt=tile(p,2.); float cv=(1.-exp(-f.r/.0095))*k; float e=.03+smoothstep(.008,.05,px)*.45; m=smoothstep(-e,e,tt.a-1.+cv)*step(.002,cv); if(m<.5&&px>.02) m=step(h1(gl_FragCoord.yx+3.),m); t=tt; }
  float cm=f.g+.01<.016?0.:1.; if(m<.98){ vec4 c2=uRot>.99?tile(p,1.):uRot<.01?tile(p,0.):mix(tile(p,0.),tile(p,1.),uRot); cm=step(.016,f.g+c2.a*.014); if(m<.02&&cm<.5) discard; if(cm<.5){ if(m<.5) discard; m=1.; } t=mix(c2,t,m); } 
  float rot=uRot*(1.-m); float e=.06+px*1.5; vec2 fa=texture(uField,uv+vec2(e/159.,0)).rg-texture(uField,uv-vec2(e/159.,0)).rg,fb_=texture(uField,uv+vec2(0,e/11.)).rg-texture(uField,uv-vec2(0,e/11.)).rg; float hx=fa.g+fa.r*k,hz=fb_.g+fb_.r*k; vec3 dp1=dFdx(vW),dp2=dFdy(vW); float hd=t.a*mix(.005,.011,m)*(1.-smoothstep(.003,.014,px)); vec3 n=normalize(vec3(-hx/(2.*e),1.,-hz/(2.*e))); vec3 r1=cross(dp2,n),r2=cross(n,dp1); float det=dot(dp1,r1); vec3 g=sign(det)*(dFdx(hd)*r1+dFdy(hd)*r2); n=normalize(abs(det)*n-g*.8);
  vec3 V=normalize(uEye-vW); vec3 c=t.rgb; c=mix(heapCore(c,uRot),heapTop(c)*SPECK(p,px),m); float w=max(uWet,rot*(.55+.35*fb(p*3.))); 
  if(rot>.01){ float fn=smoothstep(.6,.8,fb(p*5.+40.))*pow(1.-abs(2.*vn(p*46.+vn(p*90.)*1.3)-1.),7.); c=mix(c,vec3(.42,.39,.32),fn*.5*rot); c*=mix(vec3(1),vec3(.80,.74,.68),rot*.5); }
  c=mix(c,uDbg.rgb,uDbg.a); c*=mix(1.,.78,w); float ao=(.45+.55*t.a)*(1.-.45*smoothstep(0.,.04,f.x)*(1.-k)); float sh=shadow(vW+n*.006,.0009); float r=mix(.92,.34,w*smoothstep(.2,.7,t.a)); vec3 col=c*(uSunC*sh*max(dot(n,uSun),0.)+hemi(n)*ao); col+=uSunC*sh*ggx(n,V,uSun,r)*(.2+.35*w); col+=uSkyC*pow(1.-max(dot(n,V),0.),5.)*.22*w*ao; o=vec4(done(col,vW),1.); }`;
const SKY_VS = `#version 300 es
precision highp float; out vec2 v; void main(){ v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(v,.99999,1.); }`;
const SKY_FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform mat4 uInv; uniform vec3 uTop;
${LIGHT}${N_GLSL}
void main(){ vec4 q=uInv*vec4(v,1.,1.); vec3 d=normalize(q.xyz/q.w-uEye); float a=atan(d.x,-d.z); float y=d.y; vec3 c=mix(uFog,uTop,smoothstep(0.,.55,y)); float sd=max(dot(d,uSun),0.); c+=uSunC*(pow(sd,900.)*3.+pow(sd,9.)*.05); float cl=fb(vec2(a*2.2,y*7.)); c=mix(c,uSkyC*1.5+uSunC*.06,smoothstep(.55,.85,cl)*.4*smoothstep(.02,.3,y));
  float t1=.02+.10*fb(vec2(a*6.,1.))+.022*vn(vec2(a*46.,3.))+.008*vn(vec2(a*160.,5.)); float k=smoothstep(t1+.006,t1-.006,y); vec3 tr=mix(vec3(.05,.085,.035),vec3(.12,.16,.06),fb(vec2(a*34.,y*60.)))*(uSkyC*.8+uSunC*.35); c=mix(c,mix(tr,uFog,.12+min(uHaze*45.,.6)),k); o=vec4(done(c,uEye),1.); }`;
const DLEAF_FS = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec2 vUV; flat in float vL; uniform sampler2DArray uCol; out vec4 o; void main(){ if(texture(uCol,vec3(vUV,vL)).a<.45) discard; o=vec4(1); }`;
const D_FS = `#version 300 es
precision highp float; out vec4 o; void main(){ o=vec4(1); }`;
const LINE_VS = `#version 300 es
precision highp float; layout(location=0) in vec4 a; uniform mat4 uVP; out float s; void main(){ s=a.w; gl_Position=uVP*vec4(a.xyz,1.); }`;
const LINE_FS = `#version 300 es
precision highp float; in float s; out vec4 o; void main(){ vec3 c=mix(vec3(.55,.85,1.),mix(vec3(1.,.85,.2),vec3(1.,.2,.1),smoothstep(4.,9.,s)),smoothstep(1.2,4.,s)); o=vec4(c,clamp(.2+s*.2,0.,.95)); }`;

// ---- matrices
const M = { mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(f, as, n, z) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); },
  ortho(r, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]); },
  look(e, t) { const z = nrm(sub(e, t)), x = nrm(crs([0, 1, 0], z)), y = crs(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]); },
  inv(m) { const a = [...m], o = new Float32Array(16); const inv = [...Array(16)].map((_, i) => i % 5 ? 0 : 1); for (let c = 0; c < 4; c++) { let p = c; for (let r = c; r < 4; r++) if (Math.abs(a[c * 4 + r]) > Math.abs(a[c * 4 + p])) p = r; for (let k = 0; k < 4; k++) { [a[k * 4 + c], a[k * 4 + p]] = [a[k * 4 + p], a[k * 4 + c]]; [inv[k * 4 + c], inv[k * 4 + p]] = [inv[k * 4 + p], inv[k * 4 + c]]; } const d = a[c * 4 + c]; for (let k = 0; k < 4; k++) { a[k * 4 + c] /= d; inv[k * 4 + c] /= d; } for (let r = 0; r < 4; r++) if (r !== c) { const f = a[c * 4 + r]; for (let k = 0; k < 4; k++) { a[k * 4 + r] -= f * a[k * 4 + c]; inv[k * 4 + r] -= f * inv[k * 4 + c]; } } } o.set(inv); return o; } };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

const LIGHTS = {
  late: { name: 'Late sun', sun: [-.78, .40, .42], c: [4.2, 2.95, 1.7], sky: [.40, .50, .70], gnd: [.19, .14, .10], top: [.22, .40, .72], fog: [.86, .78, .66], haze: .0036, exp: .80 },
  noon: { name: 'Midday', sun: [-.32, .88, .34], c: [4.9, 4.6, 4.0], sky: [.55, .68, .90], gnd: [.27, .22, .17], top: [.17, .38, .80], fog: [.78, .86, .94], haze: .0024, exp: .52 },
  harm: { name: 'Harmattan', sun: [-.6, .56, .5], c: [2.0, 1.62, 1.12], sky: [.86, .78, .65], gnd: [.36, .28, .20], top: [.74, .68, .58], fog: [.92, .82, .68], haze: .0105, exp: .80 },
  rain: { name: 'After rain', sun: [-.7, .5, .45], c: [2.1, 1.95, 1.75], sky: [.60, .68, .78], gnd: [.20, .19, .18], top: [.44, .52, .62], fog: [.72, .77, .82], haze: .0055, exp: .84 } };
const PAINTS = [[.52, .52, .50], [.50, .51, .50], [.07, .17, .40], [.30, .03, .04]];

export function makeView(canvas, W, mem, small) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('This browser has no WebGL2, which the street needs.');
  const SZ = 2048; const prog = (v, f, name) => { const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + gl.getShaderInfoLog(o)); return o; }; const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, v)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const P = { leaf: prog(LEAF_VS, LEAF_FS, 'leaf'), lfar: prog(LEAF_VS, LEAF_FAR_FS, 'lfar'), scene: prog(SCENE_VS, SCENE_FS, 'scene'), core: prog(CORE_VS, CORE_FS, 'core'), sky: prog(SKY_VS, SKY_FS, 'sky'), dleaf: prog(LEAF_VS, DLEAF_FS, 'dleaf'), dscene: prog(SCENE_VS, D_FS, 'dscene'), dcore: prog(CORE_VS, D_FS, 'dcore'), line: prog(LINE_VS, LINE_FS, 'line') };
  const f32 = (p, n) => new Float32Array(mem.buffer, p, n), u8 = (p, n) => new Uint8Array(mem.buffer, p, n);
  const buf = (d, t = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, use); return b; };
  // a leaf's sheet at each rung: 64, 12 and 2 triangles
  const sheet = (cu, cv) => { const v = [], ix = []; for (let j = 0; j <= cv; j++) for (let i = 0; i <= cu; i++) v.push(i / cu * 2 - 1, j / cv); for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) { const a = j * (cu + 1) + i; ix.push(a, a + cu + 1, a + 1, a + 1, a + cu + 1, a + cu + 2); } return { v: buf(new Float32Array(v)), i: buf(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER), n: ix.length }; };
  const SH = [sheet(4, 8), sheet(2, 3), sheet(1, 1)];
  const inst = (b, q) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, q.v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, q.i); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(1 + i); gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(1 + i, 1); } gl.bindVertexArray(null); return { a, n: q.n }; };
  let CAP = 14000; const iB = [0, 1, 2].map(() => buf(CAP * 64, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW)), cB = [0, 1].map(() => buf(4));
  // drawn at its rung; its shadow a rung lower
  const iA = iB.map((b, r) => inst(b, SH[r])), iS = iB.map((b, r) => inst(b, SH[Math.min(r + 1, 2)])), cA = [inst(cB[0], SH[1]), inst(cB[1], SH[2])]; const nI = [0, 0, 0], nC = [0, 0], nT = [0, 0, 0];
  const mesh = (k) => { const n = W.mesh(k); const b = buf(f32(W.mesh_ptr(), n * 7).slice()); const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24); gl.bindVertexArray(null); return { a, n }; };
  const street = mesh(0), cars = [1, 2, 3, 4].map(mesh);
  // the heap's sheet, a 3 m tile at three finenesses
  const tB = [0, 1, 2].map(() => buf(64 * 4, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW)), tile = [[48, 100], [20, 36], [10, 18]].map(([gx, gz], r) => { const v = [], ix = []; for (let j = 0; j <= gz; j++) for (let i = 0; i <= gx; i++) v.push(i / gx, j / gz); for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const a = j * (gx + 1) + i; ix.push(a, a + gx + 1, a + 1, a + 1, a + gx + 1, a + gx + 2); } const a = gl.createVertexArray(); gl.bindVertexArray(a); buf(new Float32Array(v)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buf(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER); gl.bindBuffer(gl.ARRAY_BUFFER, tB[r]); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1); gl.bindVertexArray(null); return { a, n: ix.length }; });
  const lineB = buf(4, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW), lineA = gl.createVertexArray(); gl.bindVertexArray(lineA); gl.bindBuffer(gl.ARRAY_BUFFER, lineB); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); const empty = gl.createVertexArray();
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  const arr = (w, h, n, p, srgb, rep) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); const lv = Math.floor(Math.log2(Math.max(w, h))) + 1; gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h, n); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, w, h, n, gl.RGBA, gl.UNSIGNED_BYTE, u8(p, w * h * 4 * n)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const r = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, r); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, r); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
  const T = { col: arr(128, 256, 80, W.atlas_col(), true), nrm: arr(128, 256, 80, W.atlas_nrm(), false), lit: null, field: gl.createTexture(), sh: gl.createTexture() };
  gl.bindTexture(gl.TEXTURE_2D, T.field); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, 3180, 220); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindTexture(gl.TEXTURE_2D, T.sh); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SZ, SZ); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.sh, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const V = { light: 'late', today: false, wind: false, rot: 1, wet: 0, green: .1, windA: 1.6, windD: [-.8, .5], cam: { az: .30, el: .40, d: 5.1, t: [-.45, .22, -.35] }, scale: 1, crownOn: true, dbg: false, crowns: 2600 };
  const I = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  V.eye = () => { const c = V.cam; return [c.t[0] + Math.sin(c.az) * Math.cos(c.el) * c.d, Math.max(.12, c.t[1] + Math.sin(c.el) * c.d), c.t[2] + Math.cos(c.az) * Math.cos(c.el) * c.d]; };
  V.litter = () => { if (T.lit) gl.deleteTexture(T.lit); T.lit = arr(1024, 1024, 3, W.litter_ptr(), true, true); };
  let cx0 = 1e9; V.crown = (n) => { V.crowns = n ?? V.crowns; cx0 = V.cam.t[0]; for (const i of [0, 1]) { nC[i] = W.crown(V.crowns, i ? Math.round(V.crowns * .22) : 0, cx0); gl.bindBuffer(gl.ARRAY_BUFFER, cB[i]); gl.bufferData(gl.ARRAY_BUFFER, f32(W.crown_ptr(), nC[i] * 16), gl.STATIC_DRAW); } };
  /** choose and send what this view needs: leaves a rung, heap tiles, the stretches of heap that changed */
  V.upload = () => { const e = V.eye(), fov = canvas.width / canvas.height > 1.2 ? .74 : .92; if (Math.abs(V.cam.t[0] - cx0) > 9) V.crown(); const q = new Float32Array(mem.buffer, W.eye_ptr(), 20); q.set(V.vp()); q.set(e, 16); q[19] = canvas.height / V.scale / Math.min(devicePixelRatio || 1, 2) * Math.min(devicePixelRatio || 1, 2) / (2 * Math.tan(fov / 2)); W.pack();
    if (W.inst_n(0) > CAP) { CAP = W.inst_n(0) + 4000; for (const b of iB) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, CAP * 64, gl.DYNAMIC_DRAW); } }
    for (let r = 0; r < 3; r++) { nI[r] = Math.min(W.inst_n(r), CAP); if (nI[r]) { gl.bindBuffer(gl.ARRAY_BUFFER, iB[r]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f32(W.inst_ptr(r), nI[r] * 16)); } nT[r] = Math.min(W.tiles_n(r), 64); if (nT[r]) { gl.bindBuffer(gl.ARRAY_BUFFER, tB[r]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, f32(W.tiles_ptr(r), nT[r])); } if (V.bare) nI[r] = 0; }
    gl.bindTexture(gl.TEXTURE_2D, T.field); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 3180); for (let i = 0, k; i < 120 && (k = W.field()) >= 0; i++) gl.texSubImage2D(gl.TEXTURE_2D, 0, k * 30, 0, 30, 220, gl.RG, gl.FLOAT, f32(W.field_ptr() + k * 240, (3180 * 219 + 30) * 2)); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
    V.stat = { n: [...nI], t: [...nT], tris: nI[0] * 64 + nI[1] * 12 + nI[2] * 2 + nT[0] * 9600 + nT[1] * 1440 + nT[2] * 360, reach: W.reach() }; };
  const bind = (u, unit, tex, tgt) => { if (u == null) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(tgt, tex); gl.uniform1i(u, unit); };
  const carM = (i) => { const x = W.car_get(i, 1), z = W.car_get(i, 2), d = W.car_get(i, 3); const b = Math.sin(V.time * 31 + i) * .004 * Math.min(W.car_get(i, 5) / 10, 1); return new Float32Array([d, 0, 0, 0, 0, 1, 0, 0, 0, 0, d, 0, x, b, z, 1]); };
  const leaves = (n, a) => { if (!n) return; gl.bindVertexArray(a.a); gl.drawElementsInstanced(gl.TRIANGLES, a.n, gl.UNSIGNED_SHORT, 0, n); };
  const heaps = (u, lo) => { gl.uniform3f(u.uLeft, W.reach(), W.share(), 0); for (let r = 0; r < lo; r++) leaves(nT[r], tile[r]); };
  const DB = [[.85, .02, .03], [.95, .20, .005], [.85, .62, .01], [.02, .38, .07], [.01, .34, .42], [.03, .07, .70]]; const dbg = (u, i) => gl.uniform4f(u.uDbg, ...DB[i], V.dbg ? .93 : 0);
  V.size = () => { const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, small ? 2 : 2) * V.scale; const w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } };
  V.vp = () => { const e = V.eye(), as = canvas.width / canvas.height; const fov = as > 1.2 ? .74 : .92; return M.mul(M.persp(fov, as, .06, 260), M.look(e, V.cam.t)); };
  V.draw = (time) => {
    V.time = time; const L = LIGHTS[V.light], sun = nrm(L.sun), eye = V.eye(), vp = V.vp(); const snap = (v) => Math.round(v / .05) * .05, ctr = [snap(V.cam.t[0] + .0), .6, -.2]; const sm = M.mul(M.ortho(6.4, 1, 34), M.look([ctr[0] + sun[0] * 17, ctr[1] + sun[1] * 17, ctr[2] + sun[2] * 17], ctr));
    const on = [0, 1, 2, 3].filter((i) => W.car_get(i, 0) > 0 && true);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, SZ, SZ); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    let p = P.dscene; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, sm); gl.uniformMatrix4fv(p.u.uM, false, I); gl.bindVertexArray(street.a); gl.drawArrays(gl.TRIANGLES, 0, street.n); for (const i of on) { const k = cars[W.car_get(i, 4)]; gl.uniformMatrix4fv(p.u.uM, false, carM(i)); gl.bindVertexArray(k.a); gl.drawArrays(gl.TRIANGLES, 0, k.n); }
    p = P.dleaf; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, sm); gl.uniform1f(p.u.uTime, time); gl.uniform1f(p.u.uWindA, V.windA); gl.uniform2fv(p.u.uWindD, V.windD); bind(p.u.uCol, 0, T.col, gl.TEXTURE_2D_ARRAY); if (!V.today) { gl.uniform1f(p.u.uFlat, 0); leaves(nI[0], iS[0]); gl.uniform1f(p.u.uFlat, 1); leaves(nI[1], iS[1]); } if (V.crownOn) { gl.uniform1f(p.u.uFlat, 0); leaves(nC[0], cA[0]); gl.uniform1f(p.u.uFlat, 1); leaves(nC[1], cA[1]); }
    if (!V.today) { p = P.dcore; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, sm); gl.uniform3fv(p.u.uEye, eye); bind(p.u.uField, 1, T.field, gl.TEXTURE_2D); heaps(p.u, 2); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.8, .75, .65, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const use = (q) => { p = q; gl.useProgram(q.p); const u = q.u; gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3fv(u.uSun, sun); gl.uniform3fv(u.uSunC, L.c); gl.uniform3fv(u.uSkyC, L.sky); gl.uniform3fv(u.uGndC, L.gnd); gl.uniform3fv(u.uFog, L.fog); gl.uniform3fv(u.uEye, eye); gl.uniform1f(u.uExp, L.exp); gl.uniform1f(u.uHaze, L.haze); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uWet, V.wet); gl.uniformMatrix4fv(u.uShM, false, sm); bind(u.uSh, 2, T.sh, gl.TEXTURE_2D); bind(u.uField, 1, T.field, gl.TEXTURE_2D); gl.uniform1f(u.uRot, V.rot); };
    use(P.scene); bind(p.u.uLit, 0, T.lit, gl.TEXTURE_2D_ARRAY); gl.uniform2f(p.u.uHeap, V.heap, 0); gl.uniform1f(p.u.uDbgK, V.dbg ? 1 : 0); gl.uniform1f(p.u.uToday, V.today ? 1 : 0); gl.uniformMatrix4fv(p.u.uM, false, I); const cr = new Float32Array(8); on.sort((a, b) => Math.abs(W.car_get(a, 1) - eye[0]) - Math.abs(W.car_get(b, 1) - eye[0])).slice(0, 2).forEach((i, k) => { const s = [[2.2, .87], [2.6, .93], [3.8, 1.17], [1, .2]][W.car_get(i, 4)]; cr.set([W.car_get(i, 1), W.car_get(i, 2), ...s], k * 4); }); gl.uniform4fv(p.u.uCar, cr); gl.bindVertexArray(street.a); gl.drawArrays(gl.TRIANGLES, 0, street.n);
    for (const i of on) { const kd = W.car_get(i, 4), k = cars[kd]; gl.uniformMatrix4fv(p.u.uM, false, carM(i)); gl.uniform3fv(p.u.uPaint, PAINTS[kd]); gl.uniform3fv(p.u.uLoad, kd === 2 ? [.42, .27, .16] : kd === 3 ? [.12, .30, .42] : [.33, .28, .20]); gl.bindVertexArray(k.a); gl.drawArrays(gl.TRIANGLES, 0, k.n); }
    if (!V.today && T.lit) { use(P.core); bind(p.u.uLit, 0, T.lit, gl.TEXTURE_2D_ARRAY); gl.uniform2f(p.u.uHeap, V.heap, 0); gl.uniform3f(p.u.uLeft, W.reach(), W.share(), 0); for (let r = 0; r < 3; r++) { dbg(p.u, r ? 4 : 3); leaves(nT[r], tile[r]); } }
    const wind = () => { gl.uniform1f(p.u.uWindA, V.windA); gl.uniform2fv(p.u.uWindD, V.windD); bind(p.u.uCol, 0, T.col, gl.TEXTURE_2D_ARRAY); bind(p.u.uNrm, 3, T.nrm, gl.TEXTURE_2D_ARRAY); gl.uniform4f(p.u.uDbg, 0, 0, 0, 0); }, crownIn = V.crownOn && !(eye[1] > 2.3 && V.cam.el > .7);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); use(P.leaf); wind(); gl.uniform1f(p.u.uFlat, 0); if (crownIn) leaves(nC[0], cA[0]); if (!V.today) for (const r of [0, 1]) { dbg(p.u, r); leaves(nI[r], iA[r]); }
    use(P.lfar); wind(); gl.uniform1f(p.u.uFlat, 1); if (crownIn) leaves(nC[1], cA[1]); if (!V.today) { dbg(p.u, 2); leaves(nI[2], iA[2]); } gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    use(P.sky); gl.uniformMatrix4fv(p.u.uInv, false, M.inv(vp)); gl.uniform3fv(p.u.uTop, L.top); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
    if (V.wind) { const n = W.lines(); gl.useProgram(P.line.p); gl.uniformMatrix4fv(P.line.u.uVP, false, vp); gl.bindBuffer(gl.ARRAY_BUFFER, lineB); gl.bufferData(gl.ARRAY_BUFFER, f32(W.lines_ptr(), n * 4), gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(lineA); gl.drawArrays(gl.LINES, 0, n); gl.depthMask(true); gl.disable(gl.BLEND); }
    gl.bindVertexArray(null);
  };
  /** the street point under the screen's point (the page's pixels) */
  V.hit = (cx, cy) => { const r = canvas.getBoundingClientRect(), iv = M.inv(V.vp()), x = (cx - r.left) / r.width * 2 - 1, y = 1 - (cy - r.top) / r.height * 2; const at = (z) => { const v = [0, 1, 2, 3].map((k) => iv[k] * x + iv[4 + k] * y + iv[8 + k] * z + iv[12 + k]); return v.slice(0, 3).map((q) => q / v[3]); }; const a = at(-1), b = at(1), t = (.08 - a[1]) / (b[1] - a[1]); return t > 0 && t < 1 ? [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t] : null; };
  V.heap = 80; V.gl = gl; return V;
}
export { LIGHTS };
