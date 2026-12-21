// The fallen leaves' shaders: the parts the leaf playground (tools/leaves/view.js, playground/leaves.html) and the game
// (src/render/leaves.ts) both draw with: a leaf's curled shape, its colour leaf by leaf, the heap's colours. One copy:
// tools/leaves/build.mjs puts this file in the playground's page as it is, so it holds nothing but plain strings.
// the heap's top against single leaves at full detail, matched by eye and by measure (tools: lodcmp)
export const N_GLSL = `
#define TOP_S .42
#define TOP_B .93
#define SPECK(p,px) mix(1.,.45+1.1*vn(p*11.)*(.55+.9*vn(p*23.+5.)),smoothstep(.012,.03,px)*(1.-smoothstep(.07,.14,px)))
float h1(vec2 p){ uvec2 u=uvec2(ivec2(floor(p))+32768); uint h=(u.x*1664525u)^(u.y*22695477u+2654435769u); h^=h>>15; h*=2246822519u; h^=h>>13; h*=3266489917u; h^=h>>16; return float(h)/4294967296.; }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.53+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.17; }`;
/** a leaf's shape at (u -1..1 across, t 0..1 along), from its record: a1 its turn, a2 length, width, curl, seed, a3.z
 *  its flutter (a1..a3, uTime and uFlat the program's own). sh: the curled sheet; leafForm: with its normal and the way
 *  along it, or the two-triangle leaf's (uFlat) */
export const LEAF_SHAPE_GLSL = `
vec3 qr(vec4 q,vec3 v){ vec3 t=2.*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
vec3 sh(float u,float t){ float L=a2.x,W=a2.y,c=a2.z,s=a2.w; float dir=fract(s*7.3)<.68?1.:-1.; float z=t-.5;
  float cup=c*(.5+fract(s*13.7)*.8),arc=c*(.35+fract(s*31.1)*1.1);
  float a=u*cup*1.5; float rr=cup>.02?W*.5/(cup*1.5):0.; float x=cup>.02?rr*sin(a):u*W*.5; float y=cup>.02?rr*(1.-cos(a)):0.;
  float tw=(fract(s*53.)-.5)*2.4*c*z; float ct=cos(tw),st=sin(tw); vec2 xy=vec2(x*ct-y*st,x*st+y*ct);
  float b=z*arc*2.2; float R=arc>.02?L/(arc*2.2):0.; float zz=arc>.02?R*sin(b):z*L; float yy=arc>.02?R*(1.-cos(b)):0.;
  yy+=sin((t*9.+s*20.)+u*2.)*c*W*.07;
  float f=a3.z*(.55+.45*sin(uTime*(13.+s*17.)+s*40.))*t*t; yy+=f*L*.28;
  return vec3(xy.x,(xy.y+yy)*dir,zz); }
void leafForm(float u,float t,out vec3 p,out vec3 n,out vec3 pt){ if(uFlat>.5){ p=vec3(u*a2.y*.5*(1.-a2.z*.25),u*u*a2.z*a2.y*.3,(t-.5)*a2.x*(1.-a2.z*.15)); pt=vec3(0,0,1); n=normalize(vec3(-u*a2.z*.9,1.,(t-.5)*a2.z)); } else { p=sh(u,t); vec3 pu=sh(u+.06,t)-p; pt=sh(u,t+.04)-p; n=normalize(cross(pt,pu)); } }`;
/** a leaf's own colour by its seed, and its paler back */
export const LEAF_TINT_GLSL = `
vec3 leafTint(vec3 alb,float s){ alb*=.76+.5*s; alb=mix(alb,alb*vec3(1.08,.99,.86),fract(s*17.)*.6); alb=mix(alb,vec3(.26,.185,.12)*(dot(alb,vec3(.4,.5,.1))*1.6+.35),.16+.16*fract(s*71.)); return alb; }
vec3 leafBack(vec3 alb){ float l=dot(alb,vec3(.3,.6,.1)); return mix(vec3(l),alb,.72)*1.14; }`;
/** the heap's colours from the litter: its body (rot 0..1) and its loose top, matched to the single leaves */
export const HEAP_GLSL = `
vec3 heapCore(vec3 c,float rot){ float l=dot(c,vec3(.3,.6,.1)); return mix(mix(c,l*vec3(1.35,.98,.62),.45),mix(c,l*vec3(1.3,.95,.66),.7)*.8,rot); }
vec3 heapTop(vec3 c){ float l=dot(c,vec3(.3,.6,.1)); return mix(c,l*vec3(1.22,.97,.72),TOP_S)*TOP_B; }`;
