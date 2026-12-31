// The default backgrounds of a service's slides (welcome, prayer, the Lord's
// supper…): original scenes with light, depth and mist, each one a WebGL
// fragment shader drawn here at 1920x1080 in headless Chrome and saved as
// WebP, with a 480x270 thumbnail for the picker. They are calm where the text
// goes. The flat illustrations of the gallery are in culto-backgrounds.mjs.
//
// Run: node scripts/culto-scenes.mjs [id…]  (needs Google Chrome and ImageMagick)
// Out: public/img/culto/fondos/<id>.webp and public/img/culto/fondos/mini/<id>.webp
// The list the app reads, and which slide gets which, is
// app/utils/culto/backgrounds.ts: keep it in step.

import { execFile } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import process from "node:process"
import { promisify } from "node:util"
import { CHROME, CHROME_FLAGS } from "./lib/check-env.mjs"

const run = promisify(execFile)
const OUT = path.resolve("public/img/culto/fondos")
const W = 1920
const H = 1080

// What every scene shares: noise, stars, the tone curve, vignette and grain.
// AA: samples per side of a pixel; EXPO and POWR: the scene's light and contrast.
const COMMON = `#version 300 es
precision highp float; out vec4 O; uniform vec2 R; 
#define PI 3.14159265
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){return vec2(h2(p),h2(p+17.7));}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*n2(p);p=rot(.6)*p*2.03+3.1;a*=.5;}return s;}
float ridge(vec2 p){float a=.5,s=0.;for(int i=0;i<7;i++){s+=a*(1.-abs(2.*n2(p)-1.));p=rot(.5)*p*2.1+1.7;a*=.48;}return s;}
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
vec3 stars(vec2 p,float sc,float th){vec2 g=p*sc,i=floor(g),f=fract(g)-.5;float r=h2(i);if(r<th)return vec3(0);vec2 o=(h22(i+3.)-.5)*.7;float d=length(f-o);float m=pow((r-th)/(1.-th),3.);return mix(vec3(.7,.82,1.),vec3(1.,.86,.7),h2(i+9.))*(exp(-d*d*260.)*(.25+1.8*m)+m*.05/(d*14.+.3)*smoothstep(.5,.1,d));}
vec3 scene(vec2 p);
void main(){vec3 c=vec3(0);
 for(int a=0;a<AA;a++)for(int b=0;b<AA;b++){vec2 o=(vec2(a,b)+.5)/float(AA);vec2 p=(gl_FragCoord.xy-.5+o-.5*R)/R.y;vec3 z=max(scene(p),0.);z=pow(z*EXPO,vec3(POWR));c+=aces(z);}
 c/=float(AA*AA);c=pow(c,vec3(1./2.2));vec2 q=gl_FragCoord.xy/R-.5;c*=1.-.55*pow(length(q*vec2(1.05,1.15))*1.25,3.);
 c+=(h2(gl_FragCoord.xy)-.5)*.018;O=vec4(c,1);}
`;

// p: the centre is 0, 0; y goes from -0.5 (bottom) to 0.5.
const SCENES = {
  // A staff of light with its notes, rising from below: singing, with no instrument.
  "himnos-pentagrama": { light: 0.66, contrast: 1.3, code: `
float cy(float x){return -.345+.045*sin(x*2.4+.4)+.022*sin(x*5.1+2.2)+.20*pow(smoothstep(.0,1.05,x),1.6);}
float hw(float x){return mix(.020,.088,pow(smoothstep(-1.05,1.,x),1.25));}
float sb(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
vec2 at(float x,float l){return vec2(x,cy(x)+l*hw(x)*.5);}
float head(vec2 p,vec2 c,float g){vec2 q=rot(.42)*(p-c);return (length(q/vec2(.70,.46))-g)*.46;}
void one(vec2 p,float x,float l,float flag,inout float m,inout float gl){float g=hw(x)*.5;vec2 c=at(x,l),a=c+vec2(.60*g,.2*g),b=a+vec2(0.,3.3*g);float d=min(head(p,c,g),sb(p,a,b)-.06*g);gl=min(gl,d);
 if(flag>.5){vec2 q=(p-b)/g;if(q.y<.05&&q.y>-2.5){float t=-q.y/2.4;float mid=1.05*sin(clamp(t,0.,1.)*2.5)*(1.-.15*t);d=min(d,max((abs(q.x-mid*.95)-.30*(1.-t)*(1.-t)*smoothstep(-.06,.10,t)-.035)*g*.5,-q.x*g));}}m=min(m,d);}
void two(vec2 p,float x,float l,float x2,float l2,inout float m,inout float gl){float g=hw(x)*.5,h=hw(x2)*.5;vec2 c=at(x,l),e=at(x2,l2);vec2 a=c+vec2(.60*g,.2*g),b=e+vec2(.60*h,.2*h);vec2 a2=vec2(a.x,max(c.y+3.*g,e.y+2.4*h-.25*(b.x-a.x))),b2=vec2(b.x,e.y+3.1*h);
 float d=min(min(head(p,c,g),head(p,e,h)),min(sb(p,a,a2)-.06*g,sb(p,b,b2)-.06*h));vec2 w=vec2(0.,.22*g);d=min(d,max(max(abs(p.y-mix(a2.y,b2.y,(p.x-a.x)/(b.x-a.x))+.16*g)-.24*g,a.x-.06*g-p.x),p.x-b.x-.06*h));m=min(m,d);gl=min(gl,min(min(head(p,c,g),head(p,e,h)),sb(p,a2,b2)-.1*g));}
vec3 scene(vec2 p){vec2 s=vec2(.74,.56);float d=length((p-s)*vec2(.85,1.));
 vec3 c=mix(vec3(.075,.020,.165),vec3(.014,.010,.060),smoothstep(-.5,.42,p.y));c+=vec3(.26,.10,.66)*exp(-d*2.2)*.8+vec3(1.9,.66,.14)*exp(-d*4.8)*.85+vec3(2.2,1.0,.22)*exp(-d*d*34.)*.4;
 float a=atan(p.x-s.x,s.y-p.y);float ray=fbm(vec2(a*5.,2.))*fbm(vec2(a*15.,9.));c+=mix(vec3(.34,.20,.85),vec3(1.7,.80,.32),exp(-d*2.2))*ray*exp(-d*1.8)*.85;
 vec2 fp=p*vec2(1.3,2.6);float f=fbm(fp+fbm(p*2.+4.)*1.5);c*=.55+.85*f;
 float y=cy(p.x),w=hw(p.x),v=(p.y-y)/w;float near=smoothstep(-1.,.95,p.x);
 float shine=.22+.78*exp(-pow((p.x-.60)*1.45,2.))+.22*exp(-pow((p.x+.50)*3.2,2.));
 float veil=fbm(vec2(p.x*3.,v*.55+p.x*2.));c+=mix(vec3(.40,.12,.62),vec3(1.1,.40,.24),shine*.7)*exp(-v*v*.22)*veil*(.16+.36*near);
 float sl=(cy(p.x+.002)-cy(p.x-.002))/.004;float n=1./sqrt(1.+sl*sl);float soft=mix(.0026,.0007,smoothstep(-.95,-.1,p.x))+.0012*smoothstep(.72,.95,p.x);
 vec3 gold=mix(vec3(.62,.30,.62),vec3(1.75,.88,.30),clamp(shine*1.15,0.,1.));
 for(int i=-2;i<=2;i++){float e=abs(p.y-y-float(i)*w*.5)*n;float th=.0006+.0007*near;c+=gold*(smoothstep(th+soft,th-soft*.4,e)*.80+.13*exp(-e*190.)*(.3+near))*(.35+.75*shine);}
 float m=1e3,g=1e3;one(p,-.72,1.,0.,m,g);two(p,-.50,-1.,-.415,0.,m,g);one(p,-.20,1.,1.,m,g);one(p,.045,-1.,0.,m,g);two(p,.26,-2.,.405,0.,m,g);one(p,.655,0.,1.,m,g);
 c+=gold*(.30*exp(-max(g,0.)*46.)+.10*exp(-max(g,0.)*14.))*(.25+shine)*.85;
 vec3 body=gold*(.55+.55*shine)*(.72+.22*clamp(v,-2.,2.4));body+=vec3(1.5,1.05,.6)*smoothstep(-.0035,.0,m)*.35*shine;
 c=mix(c,body,smoothstep(soft,-soft,m));
 for(int i=0;i<90;i++){float k=float(i);float x=(h1(k)-.5)*1.9;float up=pow(h1(k+31.),2.);vec2 b=vec2(x+up*.10,cy(x)+.01+up*.70);float z=.0010+.0040*pow(h1(k+7.),4.);float l=length(p-b);c+=mix(vec3(1.7,.90,.38),vec3(.95,.55,1.2),h1(k+3.)*.8)*(smoothstep(z,z*.3,l)+.10*exp(-l*l/(z*z*16.)))*.62*(1.-up*.75)*(.25+.75*h1(k+17.))*(.45+.55*near);}
 for(int i=0;i<11;i++){float k=float(i)+90.;vec2 b=vec2(.42+.52*h1(k),.06+.42*h1(k+5.));float z=.014+.040*h1(k+2.);float l=length(p-b);c+=mix(vec3(.70,.25,.75),vec3(1.4,.62,.28),h1(k+8.))*smoothstep(z,z*.86,l)*(.35+.65*smoothstep(z*.5,z,l))*.085;}
 return c;}` },
  "bienvenida-montes": { light: 0.42, contrast: 1.3, code: `
vec3 scene(vec2 p){vec2 s=vec2(.42,-.03);float d=length((p-s)*vec2(1.,1.25));
 vec3 c=mix(vec3(1.1,.42,.16),vec3(.10,.10,.26),smoothstep(-.12,.42,p.y+.12*abs(p.x-s.x)));
 c=mix(c,vec3(.03,.035,.10),smoothstep(.15,.62,p.y));
 c+=vec3(1.4,.62,.2)*exp(-d*3.6)*.9+vec3(2.,1.5,.8)*exp(-d*d*260.)*2.;
 vec2 q=vec2(p.x*1.3,(p.y+.25)*4.2);float f=fbm(q*1.6+fbm(q*1.1+4.)*1.6);float f2=fbm(q*1.6+vec2(-.10,.16)+fbm(q*1.1+4.)*1.6);
 float cl=smoothstep(.45,.8,f)*smoothstep(-.02,.2,p.y);float ed=clamp((f-f2)*7.+.35,0.,1.);
 c=mix(c,mix(vec3(.09,.06,.15),vec3(1.7,.6,.28),ed*exp(-d*1.5)*1.5),cl*.8);
 float a=atan(p.y-s.y,p.x-s.x);float ray=fbm(vec2(a*5.,1.))*fbm(vec2(a*14.,7.));c+=vec3(1.2,.62,.26)*ray*exp(-d*2.2)*.85*smoothstep(-.05,.1,p.y);
 for(int i=0;i<7;i++){float k=float(i)/6.;float y=-.045-.40*pow(k,1.25)+(.13+.07*k)*(ridge(vec2(p.x*(1.9-.7*k)+k*23.7,k*9.))-.62)*1.5;
  float e=smoothstep(.0012,-.0012,p.y-y);vec3 far=vec3(.95,.42,.24)*(.35+.9*exp(-abs(p.x-s.x)*2.));vec3 m=mix(far,vec3(.012,.012,.035),pow(k,.55));
  float rim=exp(-(y-p.y)*(70.))*exp(-abs(p.x-s.x)*2.4);m+=vec3(1.,.45,.16)*rim*.35*(1.-k);
  float mist=smoothstep(.0,.13,y-p.y)*fbm(vec2(p.x*3.+k*5.,p.y*9.));m+=mix(vec3(.9,.42,.26),vec3(.16,.12,.26),k)*mist*(1.-k)*.55;c=mix(c,m,e);}
 return c;}` },
  "oracion-lago": { light: 0.75, contrast: 1.25, code: `
vec3 sky(vec2 p){vec3 c=mix(vec3(.05,.13,.22),vec3(.006,.012,.045),smoothstep(-.2,.45,p.y));
 vec2 q=rot(-.75)*(p-vec2(.28,.12));float b=exp(-q.y*q.y*26.);float f=fbm(q*4.+fbm(q*3.)*1.4),g=fbm(q*9.+7.);
 c+=b*(vec3(.30,.34,.62)*f*f*1.6+vec3(.75,.42,.5)*pow(f,3.)*1.6*exp(-q.y*q.y*90.));c*=1.-.75*exp(-pow(q.y+.03+.06*(f-.5),2.)*500.)*smoothstep(.35,.65,g);
 c+=stars(p,38.,.90)*1.3+stars(p+5.,85.,.86)*.8+stars(q*1.+9.,170.,.72)*b*1.0;
 c+=vec3(.9,.42,.15)*exp(-pow((p.y+.17)*7.,2.))*exp(-pow((p.x-.45)*1.7,2.))*.75;
 return c;}
float mt(float x,float k){return -.20+.05*k+(.17+.05*k)*(ridge(vec2(x*(1.5+k)+k*8.+2.,k*5.))-.62);}
vec3 land(vec2 p){vec3 c=sky(p);float y=mt(p.x,1.)+.01;c=mix(c,vec3(.035,.06,.11)+vec3(.12,.06,.03)*exp(-abs(p.x-.45)*3.),smoothstep(.0015,-.0015,p.y-y));
 y=mt(p.x,0.)-.012;c=mix(c,vec3(.008,.014,.03),smoothstep(.0015,-.0015,p.y-y));return c;}
vec3 scene(vec2 p){float w=-.235;if(p.y>w)return land(p);float d=w-p.y;vec2 r=vec2(p.x+(n2(vec2(p.x*8./(.2+d*3.),1./(d+.02)*1.8))-.5)*.05*smoothstep(0.,.2,d),w+d*1.25+(n2(vec2(p.x*22.,2.4/(d+.012)))-.5)*.035*smoothstep(0.,.1,d));
 vec3 c=land(r)*vec3(.62,.72,.85)*(.9-.8*smoothstep(0.,.3,d));c+=vec3(.25,.3,.45)*.1*exp(-d*90.);return c;}` },
  "cena-mesa": { light: 1.25, contrast: 1.25, code: `
float seg=0.;
float cup(vec3 p){float r=length(p.xz),y=p.y;
 float b=.36*sqrt(clamp(1.-pow((y-1.42)/.52,2.),0.,1.));b=y>1.42?.36+.03*(y-1.42):b;
 float o=max(abs(r-b)-.018,max(.92-y,y-1.72));o=max(o*.6,-1.);
 float bot=length(vec2(r,y-.93))-.075;float st=max(r-(.045+.03*pow(abs(y-.5)/.45,4.)),max(-y,y-.95));
 float kn=length(vec3(p.x,(y-.58)*1.5,p.z))-.115;float ft=max(r-(.31-.22*smoothstep(0.,.16,y)),max(-y,y-.17));
 return min(min(o,bot),min(min(st,kn),ft*.6))-.008;}
float wine(vec3 p){return max(length(p.xz)-.35,abs(p.y-1.55)-.01);}
float loaf(vec3 p){p-=vec3(-.98,.24,.55);p.xz=rot(.35)*p.xz;float n=n2(p.xz*9.)*.02+n2(p.xy*24.)*.008;float cut=0.;for(int i=-1;i<=1;i++){float x=p.x+p.z*.5-float(i)*.27;cut+=.045*exp(-x*x*700.)*smoothstep(.05,.25,p.y);}
 vec3 e=vec3(.62,.27,.34);float k=length(p/e);return (k-1.)*.25+cut-n*.6;}
vec2 map(vec3 p){vec2 m=vec2(p.y,1.);float d=cup(p);if(d<m.x)m=vec2(d,2.);d=wine(p);if(d<m.x)m=vec2(d,3.);d=loaf(p);if(d<m.x)m=vec2(d,4.);return m;}
vec3 nor(vec3 p){vec2 e=vec2(.0015,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float sh(vec3 o,vec3 d,float mx){float r=1.,t=.03;for(int i=0;i<50;i++){float h=map(o+d*t).x;r=min(r,9.*h/t);t+=clamp(h,.02,.15);if(r<.005||t>mx)break;}return clamp(r,0.,1.);}
vec3 bg(vec3 d){vec3 c=vec3(.028,.006,.009);float g=exp(-pow(length(vec2(d.x-.30,d.y-.06))*3.1,2.));c+=vec3(.50,.13,.045)*g;
 vec2 q=vec2(d.x,d.y)*7.;for(int k=0;k<3;k++){q=rot(.7)*q+3.1;vec2 i=floor(q),f=fract(q)-.5;float r=h2(i+float(k)*7.);if(r>.62){float s=.16+.2*h2(i+2.);float l=length(f-(h22(i)-.5)*.5);c+=vec3(1.,.42,.12)*smoothstep(s,s-.05,l)*(.35+.65*smoothstep(s-.12,s,l))*.13*(.15+g*1.6);}}
 return c;}
vec3 shade(vec3 ro,vec3 rd,int dep,out vec3 rp,out vec3 rn,out float refl){refl=0.;float t=0.;vec2 m;bool hit=false;for(int i=0;i<170;i++){m=map(ro+rd*t);if(m.x<.0008*t){hit=true;break;}t+=m.x*.8;if(t>14.)break;}
 if(!hit)return bg(rd);vec3 p=ro+rd*t,n=nor(p);rp=p;rn=n;vec3 L1=vec3(2.6,2.7,-1.5),L2=vec3(-2.6,2.2,-.9);
 vec3 al=vec3(.1);float sp=20.,ks=.2;
 if(m.y==1.){float pl=floor(p.z*1.6);float g=fbm(vec2(p.x*1.6+pl*7.,p.z*26.))*.7+fbm(vec2(p.x*7.,p.z*70.))*.3;al=mix(vec3(.10,.035,.014),vec3(.33,.14,.055),g);al*=smoothstep(0.,.025,abs(fract(p.z*1.6)-.0))*smoothstep(1.,.975,fract(p.z*1.6))*.9+.1;refl=.10+.12*g;ks=.25;}
 else if(m.y==2.){al=vec3(.30,.15,.045);refl=.75;sp=70.;ks=2.2;}
 else if(m.y==3.){al=vec3(.12,.004,.012);refl=.25;sp=90.;ks=1.;}
 else {float f=fbm(p.xz*7.+p.y*5.);float cr=smoothstep(.15,.5,p.y+.15*f);al=mix(vec3(.62,.36,.16),vec3(.42,.16,.045),cr);al=mix(al,vec3(.85,.66,.42),smoothstep(.55,.8,fbm(p.xz*13.+3.))*.6);ks=.12;}
 vec3 c=vec3(0);for(int k=0;k<2;k++){vec3 L=k==0?L1:L2;vec3 l=L-p;float d2=dot(l,l);l=normalize(l);float df=max(dot(n,l),0.);float s=df>0.?sh(p+n*.01,l,sqrt(d2)):0.;vec3 col=k==0?vec3(15.,7.2,2.7):vec3(2.7,1.1,.7);vec3 h=normalize(l-rd);c+=(al*df+vec3(1.,.8,.55)*ks*pow(max(dot(n,h),0.),sp))*col*s/d2;}
 float ao=clamp(map(p+n*.12).x/.12,0.,1.);c+=al*vec3(.13,.05,.04)*ao;float fr=pow(1.-max(dot(n,-rd),0.),4.);refl=clamp(refl+fr*.35,0.,1.);
 c=mix(c,bg(rd),smoothstep(4.5,10.,t));return c;}
vec3 scene(vec2 p){vec3 ro=vec3(-.75,1.55,5.3),ta=vec3(-.80,1.18,0.);vec3 f=normalize(ta-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);vec3 rd=normalize(p.x*r+p.y*u+1.95*f);
 ro.x-=.80;vec3 P,N;float k;vec3 c=shade(ro,rd,0,P,N,k);if(k>0.){vec3 a,b;float z;vec3 r2=reflect(rd,N);vec3 c2=shade(P+N*.012,r2,1,a,b,z);c=mix(c,c2*vec3(1.35,1.,.7)+vec3(.9,.45,.16)*pow(max(r2.x*.7+r2.y*.35,0.),6.)*.8,k*.75);}
 return c*1.25;}` },
  "ofrenda-trigal": { light: 0.46, contrast: 1.3, code: `
float ear(vec2 p,float s,float bl,out float lit){p/=s;lit=0.;float d=1e3;for(int i=0;i<9;i++){float y=float(i)*.105;for(int j=-1;j<=1;j+=2){vec2 q=p-vec2(float(j)*.062*(1.-.055*float(i)),y);q=rot(float(j)*.42)*q;float e=length(q/vec2(.05,.098))-1.;e*=.05;if(e<d){d=e;lit=.5+q.x*7.+q.y*2.;}}}
 vec2 q=p-vec2(0,.95);float e=(length(q/vec2(.045,.1))-1.)*.045;if(e<d){d=e;lit=.6;}
 float aw=1e3;for(int i=0;i<7;i++){float a=(float(i)-3.)*.13;vec2 z=rot(a)*(p-vec2(0,.35+.08*float(i%4)));aw=min(aw,max(abs(z.x)-.0045*(1.-z.y*.7),max(-z.y,z.y-1.05)));}
 if(aw<d){d=aw;lit=1.1;}return d*s;}
vec3 scene(vec2 p){vec2 s=vec2(.40,.06);float d=length(p-s);vec3 c=mix(vec3(1.25,.55,.13),vec3(.16,.075,.05),smoothstep(-.1,.5,p.y));c+=vec3(1.8,1.,.32)*exp(-d*3.4)+vec3(2.5,2.,1.2)*exp(-d*d*150.)*1.4;
 float cl=fbm(vec2(p.x*1.8,p.y*7.)+3.);c*=.72+.55*cl;
 float hy=-.09+.02*sin(p.x*3.+1.);c=mix(c,vec3(.45,.20,.05)+vec3(.8,.38,.08)*exp(-abs(p.x-s.x)*2.5),smoothstep(.03,-.03,p.y-hy));
 for(int L=0;L<9;L++){float k=float(L)/8.;float sc=mix(.05,.40,pow(k,1.7));float w=sc*mix(.34,.62,k);float bl=k<.62?mix(.0035,.0009,k/.62):mix(.0009,.02,(k-.62)/.38);
  float base=mix(-.12,-.60,pow(k,.8));float cx=floor(p.x/w);for(int i=-2;i<=2;i++){float id=cx+float(i);float r=h2(vec2(id,float(L)*7.+1.)),r2=h2(vec2(id+40.,float(L)*3.));if(k>.8&&abs((id+.5)*w+.25)<.5)continue;float x=(id+.5+(r-.5)*.8)*w;float ht=sc*(.35+.5*r2);float ln=(r-.35)*.32;vec2 q=p-vec2(x,base);float bend=ln*q.y*q.y/(sc*1.4);q.x-=bend;
   float stem=max(abs(q.x)-.011*sc,max(-q.y-1.,q.y-ht));vec2 e=rot(ln*1.1)*(q-vec2(0,ht));float li;float dd=min(stem,ear(e,sc,bl,li));if(dd==stem)li=.35;
   float m=smoothstep(bl,-bl,dd);float back=exp(-length(vec2(x,base+ht)-s)*1.7);vec3 col=mix(vec3(.75,.36,.07),vec3(.20,.085,.018),k)*(.45+.75*clamp(li,0.,1.3))+vec3(1.9,.95,.24)*back*(.25+.6*clamp(li,0.,1.2))*(1.-.45*k);col+=vec3(1.4,.7,.2)*smoothstep(-.012*sc,.0,dd)*back*.7;col*=smoothstep(-.62,-.05,p.y)*.8+.25;c=mix(c,col,m*mix(1.,.93,k));}
  c+=vec3(1.,.48,.11)*exp(-d*3.)*.035;}
 for(int i=0;i<46;i++){float f=float(i);vec2 b=vec2((h1(f)-.5)*1.9,(h1(f+50.)-.5)*.9-.02);float z=.003+.014*pow(h1(f+9.),3.);float l=length(p-b);c+=vec3(1.5,.85,.3)*smoothstep(z,z*.55,l)*.30*exp(-length(b-s)*1.6);}
 return c*.85;}` },
  "palabra-biblia": { light: 0.95, contrast: 1.1, code: `
float pg(float x){float a=abs(x);return .20*sqrt(clamp(a*2.6,0.,1.))*(1.-.62*a)+.03;}
vec2 map(vec3 p){vec2 m=vec2(p.y+.10,1.);vec3 q=p;float a=abs(q.x);float h=pg(q.x);float top=(q.y-h)*.62;float d=max(top,max(a-1.10,max(abs(q.z)-.80,-q.y)));if(d<m.x)m=vec2(d,2.);float cv=max(abs(q.y+.02)-.022,max(a-1.17,abs(q.z)-.86))-.008;if(cv<m.x)m=vec2(cv,3.);
 float rb=max(abs(q.x-.05)-.028,max(abs(q.y-(pg(q.x)+.004+max(0.,q.z-.8)*-.55))-.004,max(-.8-q.z,q.z-1.05)));if(rb<m.x)m=vec2(rb*.7,4.);return m;}
vec3 nor(vec3 p){vec2 e=vec2(.001,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float txt(vec2 q){float a=abs(q.x);float cx=(a-.13)/.43;float col=floor(cx);cx=fract(cx);if(col<0.||col>1.)return 0.;float ln=(q.y+.68)/.046;float r=floor(ln);if(r<0.||r>28.)return 0.;float f=fract(ln);float w=h2(vec2(floor(cx*13.+h1(r+col*31.+step(0.,q.x)*70.)*4.),r+col*50.));float in_=step(.05,cx)*step(cx,h2(vec2(r,col+step(0.,q.x)*9.))>.86?.55:.94);return in_*smoothstep(.2,.32,f)*smoothstep(.75,.6,f)*(.45+.55*w)*(.55+.45*step(.3,fract(cx*42.+w*5.)));}
vec3 scene(vec2 p){vec3 ro=vec3(-.05,1.75,3.9),ta=vec3(0.,.93,0.);vec3 f=normalize(ta-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);vec3 rd=normalize(p.x*r+p.y*u+1.75*f);
 float t=0.;vec2 m;bool hit=false;for(int i=0;i<200;i++){m=map(ro+rd*t);if(m.x<.0007*t){hit=true;break;}t+=m.x*.75;if(t>16.)break;}
 vec3 L=vec3(.0,3.4,-.5);vec3 c=vec3(.006,.012,.03);
 if(hit){vec3 P=ro+rd*t,n=nor(P);vec3 al;float ks=.05,sp=30.;if(m.y==1.){float g=fbm(vec2(P.x*1.3,P.z*22.))*.7+.3*fbm(P.xz*vec2(5.,60.));al=mix(vec3(.05,.026,.017),vec3(.17,.09,.05),g);ks=.35;sp=18.;}else if(m.y==2.){al=vec3(.60,.48,.32)*(.9+.1*fbm(P.xz*6.));if(P.y>pg(P.x)-.012&&n.y>.3){al=mix(al,vec3(.10,.065,.045),txt(P.xz)*.8);al*=1.-.65*exp(-abs(P.x)*22.);}else al=mix(vec3(.75,.50,.18),vec3(.45,.27,.09),step(.5,fract(P.y*70.)));}else if(m.y==3.){al=vec3(.07,.02,.012);ks=.5;}else{al=vec3(.45,.02,.03);ks=.3;}
  vec3 l=normalize(L-P);float d2=dot(L-P,L-P);float cone=smoothstep(.86,.985,dot(-l,normalize(vec3(0,-1,.12))));float s=1.;float tt=.02;for(int i=0;i<40;i++){float h=map(P+n*.006+l*tt).x;s=min(s,10.*h/tt);tt+=clamp(h,.01,.2);if(s<.01||tt>3.)break;}s=clamp(s,0.,1.);
  vec3 hh=normalize(l-rd);c=(al*max(dot(n,l),0.)+ks*pow(max(dot(n,hh),0.),sp))*vec3(17.,12.3,7.2)*cone*s/d2+al*vec3(.05,.085,.17)*(.5+.5*n.y);c=mix(c,vec3(.006,.012,.03),smoothstep(4.5,9.,t));}
 float vol=0.;for(int i=0;i<60;i++){float z=1.2+float(i)*.095;if(hit&&z>t)break;vec3 q=ro+rd*z;vec3 l=L-q;float cs=dot(normalize(-l),normalize(vec3(0,-1,.12)));float a=q.x/(L.y-q.y+.2)*2.;vol+=smoothstep(.90,.995,cs)*(.45+.9*fbm(vec2(a*3.5,2.))*fbm(q.xy*1.6+q.z))/(1.+dot(l,l)*.55);}
 c+=vec3(1.,.66,.32)*vol*.021;
 float bgd=exp(-pow(length(p-vec2(0.,.1))*1.7,2.));if(!hit||t>6.)c+=vec3(.02,.05,.13)*bgd;
 for(int i=0;i<70;i++){float k=float(i);vec2 b=vec2((h1(k)-.5)*.85,(h1(k+70.)-.42)*.9);float z=.0010+.0035*pow(h1(k+3.),4.);c+=vec3(1.3,.95,.55)*smoothstep(z,z*.3,length(p-b))*.55*h1(k+20.)*exp(-abs(b.x)*3.);}
 return c;}` },
  "anuncios-ondas": { light: 0.62, contrast: 1.15, code: `
vec3 scene(vec2 p){vec3 c=mix(vec3(.035,.018,.13),vec3(.012,.03,.12),p.x+.5);c+=vec3(.16,.03,.32)*exp(-length(p-vec2(-.8,.45))*2.2);
 for(int i=0;i<9;i++){float k=float(i)/8.;float x=p.x*1.15;float y=-.52+.62*smoothstep(-.35,1.,p.x)+.16*sin(x*2.3+k*1.5+.5)+.09*sin(x*4.1-k*2.2)-k*.17+.12;float th=.12+.05*sin(x*1.7+k*4.);float d=p.y-y;
  float m=smoothstep(th,th-.0022,d)*smoothstep(-.9,-.899,d);float v=max((th-d)/th,0.);float sl=.16*2.3*cos(x*2.3+k*1.5+.5)+.09*4.1*cos(x*4.1-k*2.2);
  vec3 a=mix(vec3(.10,.16,.95),vec3(.55,.10,.95),smoothstep(0.,.35,k+p.x*.25));a=mix(a,vec3(1.3,.18,.42),smoothstep(.35,.72,k+p.x*.22));a=mix(a,vec3(1.6,.60,.16),smoothstep(.78,1.15,k+p.x*.25));
  float li=.30+.55*smoothstep(-1.,1.,sl)+.9*exp(-v*7.)+.22*exp(-pow((v-.9)*3.,2.));vec3 col=a*li*(.30+.5*k);col+=vec3(1.,.8,1.)*exp(-v*70.)*.55;
  float shd=exp(-max(d-th,0.)*17.);c*=1.-.45*shd*(1.-m);c=mix(c,col,m);}
 float side=smoothstep(.35,-.5,p.x+.5*p.y*-1.);c*=mix(1.,.62,side);return c;}` },
  "despedida-mar": { light: 0.42, contrast: 1.3, code: `
float wv(vec2 p,int n){float a=.115,s=0.;float f=.75;for(int i=0;i<n;i++){vec2 d=vec2(cos(float(i)*2.4+.5),sin(float(i)*2.4+.5));float x=dot(p,d)*f+float(i)*1.7+n2(p*f*.7+float(i)*4.)*2.6;s+=a*pow(.5+.5*sin(x),2.);a*=.66;f*=1.62;}return s;}
vec3 sky(vec3 d){vec3 s=normalize(vec3(.28,.055,-1.));float m=max(dot(d,s),0.);float y=max(d.y,0.);vec3 c=mix(vec3(1.25,.40,.16),vec3(.30,.10,.26),smoothstep(0.,.19,y));c=mix(c,vec3(.035,.035,.13),smoothstep(.12,.5,y));c+=vec3(1.6,.72,.22)*pow(m,28.)*.8+vec3(3.,1.9,.9)*smoothstep(.99925,.9995,m)*1.6+vec3(1.4,.7,.25)*pow(m,300.);
 vec2 q=d.xz/(y+.10);q=vec2(d.x/(y+.16)*1.2,1./(y+.12)*.9);float w=fbm(q*1.2)*1.7;float f=fbm(q*vec2(1.,1.7)+w),g=fbm(q*vec2(1.,1.7)+w+vec2(.0,.13));float cl=smoothstep(.46,.78,f)*smoothstep(.015,.10,y);c=mix(c,mix(vec3(.12,.05,.14),vec3(1.9,.62,.30),clamp((f-g)*5.+.38,0.,1.)*(.35+.9*pow(m,5.))),cl*.82);return c;}
vec3 scene(vec2 p){vec3 ro=vec3(0,1.25,0);vec3 rd=normalize(vec3(p.x,p.y+.17,-1.35));if(rd.y>-.0005)return sky(rd);
 float t=(ro.y-.35)/-rd.y;for(int i=0;i<60;i++){vec3 q=ro+rd*t;float h=q.y-wv(q.xz,6);if(h<.0006*t)break;t+=h*.75;}vec3 q=ro+rd*t;float e=.0025*t+.001;int N=t<25.?11:8;float h=wv(q.xz,N);vec3 n=normalize(vec3(h-wv(q.xz+vec2(e,0),N),e,h-wv(q.xz+vec2(0,e),N)));n=normalize(mix(n,vec3(0,1,0),smoothstep(6.,70.,t)*.82));
 vec3 r=reflect(rd,n);r.y=abs(r.y);float fr=.03+.97*pow(1.-max(dot(n,-rd),0.),5.);vec3 c=mix(vec3(.012,.018,.045)+vec3(.10,.05,.06)*h*1.6,sky(r),clamp(fr*1.05,0.,.93));vec3 s=normalize(vec3(.28,.055,-1.));c+=vec3(2.4,1.15,.42)*pow(max(dot(r,s),0.),190.)*1.3;return mix(c,sky(vec3(rd.x,.004,rd.z)),smoothstep(40.,260.,t)*.6);}` },
  "general-hilos": { light: 0.8, contrast: 1.35, code: `
vec3 scene(vec2 p){vec3 c=mix(vec3(.012,.016,.06),vec3(.03,.035,.13),exp(-pow(length(p*vec2(.8,1.3)),2.)*2.));
 for(int g=0;g<2;g++){float G=float(g);for(int i=0;i<34;i++){float k=float(i)/33.;float x=p.x;float env=.035+.21*pow(abs(sin(x*1.25+.5+G*1.9)),1.4);float y=(g==0?-.27:.31)+.10*sin(x*1.9+.8+G*2.4)+.045*sin(x*3.7+G)+(k-.5)*env*2.*cos(x*1.5+k*1.7+G*1.2);
  float d=abs(p.y-y);float hot=.35+.65*pow(.5+.5*sin(x*2.3+k*5.+G*2.),2.);vec3 a=mix(vec3(1.5,.62,.16),vec3(1.7,1.15,.55),k);c+=a*hot*(g==0?1.:.55)*(smoothstep(.0016,.0002,d)*.50+.00042/(d+.0035));}}
 for(int i=0;i<120;i++){float k=float(i);float sg=step(.38,h1(k+4.4));float x=(h1(k)-.5)*1.9;vec2 b=vec2(x,mix(.31,-.27,sg)+(h1(k+31.)-.5)*.42);float z=.0012+.007*pow(h1(k+5.),5.);c+=vec3(1.5,.90,.36)*smoothstep(z,z*.2,length(p-b))*.6*h1(k+8.);}
 return c;}` },
  "anuncios-luces": { light: 0.55, contrast: 1.3, code: `
float cat(float x,float k){return .50-.055*k+.05*sin(k*9.)-(.15)*(1.-pow(abs(fract(x*.62+k*.37)-.5)*2.,2.));}
vec3 scene(vec2 p){vec3 c=mix(vec3(.10,.03,.10),vec3(.012,.02,.075),smoothstep(-.5,.15,p.y));c+=vec3(.40,.11,.06)*exp(-pow((p.y+.52)*4.6,2.));
 for(int i=0;i<75;i++){float k=float(i);vec2 b=vec2((h1(k)-.5)*2.,-.52+.24*pow(h1(k+11.),1.8));float z=.014+.04*h1(k+4.);float l=length(p-b);vec3 a=mix(vec3(1.3,.55,.14),mix(vec3(1.2,.16,.30),vec3(.12,.55,.75),step(.5,h1(k+77.))),step(.68,h1(k+33.)));c+=a*smoothstep(z,z-.004,l)*(.45+.55*smoothstep(z*.6,z,l))*.17;}
 for(int K=0;K<4;K++){float k=float(K);float y=cat(p.x,k);float bl=mix(.001,.004,k/3.);c=mix(c,vec3(.004),smoothstep(bl+.0014,.0004,abs(p.y-y))*.8);float w=.105+.02*k;float id=floor(p.x/w);for(int i=-2;i<=2;i++){float x=(id+float(i)+.5)*w;float yy=cat(x,k)-.027;vec2 q=p-vec2(x,yy);float l=length(q*vec2(1.12,.92));float R0=.0115+.003*k;float fl=.75+.5*h2(vec2(id+float(i),k));c+=vec3(1.5,.62,.17)*fl*(.0007/(l*l+.0011)+.03*exp(-l*19.));c+=vec3(2.4,1.7,.8)*fl*smoothstep(R0+bl*1.5,R0-bl*1.5,l)*.9;}}
 return c;}` },
  "oracion-velas": { light: 0.58, contrast: 1.25, code: `
vec3 fl(vec2 q,float s,float b){q/=s;vec3 c=vec3(0);float y=q.y;float w=.20*sqrt(clamp(y+.02,0.,1.))*pow(clamp(1.-y,0.,1.),.85)*1.55;float d=abs(q.x+.03*sin(y*4.))-w;float m=smoothstep(b,-b,d)*step(-.05,y)*smoothstep(1.02,.9,y);c+=mix(vec3(2.6,1.05,.22),vec3(3.2,2.4,1.3),smoothstep(.0,-.1,d))*m*(.35+.65*smoothstep(0.,.3,y));c+=vec3(.1,.18,.6)*m*exp(-max(y,0.)*12.);return c;}
vec3 scene(vec2 p){vec3 c=mix(vec3(.05,.022,.03),vec3(.008,.014,.045),smoothstep(-.3,.35,p.y));c+=vec3(.42,.15,.04)*exp(-pow((p.y+.50)*3.3,2.));
 for(int L=0;L<7;L++){float k=float(L)/6.;float s=mix(.026,.17,pow(k,1.4));float w=s*1.55;float by=mix(-.42,-.64,k);float bl=k<.6?mix(.35,.06,k/.6):mix(.06,.10,(k-.6)/.4);float id=floor(p.x/w);
  for(int i=-3;i<=3;i++){float I=id+float(i);float r=h2(vec2(I,float(L)+3.)),r2=h2(vec2(I+20.,float(L)));if(r2<.12)continue;vec2 b=vec2((I+.5+(r-.5)*.6)*w,by+s*1.1*(r2-.45));vec2 q=p-b;float cw=s*(.27+.08*r);
   float body=max(abs(q.x)-cw,q.y+s*.10);float m=smoothstep(bl*s*.35,-bl*s*.35,body);vec3 wx=mix(vec3(.95,.62,.34),vec3(1.05,.72,.42),r);float dn=max(-(q.y+s*.10)/s,0.);vec3 col=wx*(.05+1.15*exp(-dn*1.35))*(.55+.45*sqrt(max(1.-pow(q.x/cw,2.),0.)));col*=mix(.45,1.,k);c=mix(c,col,m);
   float top=length((q+vec2(0,s*.10))*vec2(1.,3.6))-cw;c=mix(c,vec3(1.7,.95,.42)*mix(.55,1.,k),smoothstep(bl*s*.3,-bl*s*.3,top));
   float gl=length((q-vec2(0,s*.4))/s);c+=vec3(1.3,.52,.13)*exp(-gl*1.75)*.20*mix(.6,1.,k);c+=fl(q-vec2(0.,-s*.05),s*.85,bl*.4)*mix(.55,1.,k);}
  }
 for(int i=0;i<40;i++){float k=float(i);vec2 b=vec2((h1(k)-.5)*1.9,-.15+.6*h1(k+9.));float z=.0012+.003*pow(h1(k+2.),3.);c+=vec3(1.4,.7,.22)*smoothstep(z,z*.2,length(p-b))*.5*exp(-(b.y+.15)*3.);}
 return c;}` },
  "anuncios-confeti": { light: 0.8, contrast: 1.25, code: `
vec3 scene(vec2 p){vec3 c=mix(vec3(.20,.03,.10),vec3(.05,.014,.10),smoothstep(-.6,.5,p.y+.35*p.x));c+=vec3(.55,.13,.14)*exp(-length(p-vec2(.75,-.40))*2.2)+vec3(.30,.04,.30)*exp(-length(p-vec2(-.85,.45))*2.4);
 float calm=smoothstep(.22,.62,length(p*vec2(.78,1.25)));
 for(int i=0;i<60;i++){float k=float(i);vec2 b=vec2((h1(k+.3)-.5)*2.,(h1(k+21.)-.5)*1.15);float z=.02+.075*pow(h1(k+4.),2.);float l=length(p-b);vec3 a=mix(vec3(1.4,.62,.22),vec3(1.2,.20,.42),h1(k+60.));c+=a*smoothstep(z,z-.005,l)*(.4+.6*smoothstep(z*.5,z,l))*.11*smoothstep(.2,.7,length(b*vec2(.78,1.25)));}
 for(int i=0;i<170;i++){float k=float(i);vec2 b=vec2((h1(k+100.)-.5)*1.95,(h1(k+140.)-.5)*1.1);float cc=smoothstep(.24,.62,length(b*vec2(.78,1.25)));if(h1(k+7.)>cc)continue;float dz=h1(k+170.);float s=mix(.007,.021,dz*dz);vec2 q=rot(h1(k+3.)*6.28)*(p-b);float ti=.25+.75*h1(k+15.);float ty=h1(k+44.);float bl=dz>.85?.005:.0009;float d;if(ty<.55)d=max(abs(q.x)-s*.55*ti,abs(q.y)-s);else if(ty<.75)d=length(q/vec2(ti,1.))*ti-s*.6*ti;else{q.x+=s*.55*sin(q.y/s*2.4);d=max(abs(q.x)-s*.17,abs(q.y)-s*2.1);}
  float h=h1(k+88.);vec3 a=h<.4?vec3(1.5,.78,.22):h<.6?vec3(1.4,.22,.38):h<.78?vec3(1.3,.95,.8):h<.9?vec3(.25,.62,.95):vec3(.62,.25,1.1);float li=.35+.9*h1(k+19.)+.7*smoothstep(.0,1.,q.y/s*.5+.5)*step(.5,h1(k+90.));c=mix(c,a*li*.75,smoothstep(bl,-bl,d)*(dz>.85?.75:1.));}
 return c;}` },
};

function page({ light, contrast, code }) {
  const fragment = COMMON.replaceAll("AA", "2").replace("EXPO", light.toFixed(3)).replace("POWR", contrast.toFixed(3)) + code
  return `<!doctype html><body style="margin:0;background:#f0f"><canvas id="c" width="${W}" height="${H}" style="display:block"></canvas><script>
const gl = c.getContext("webgl2", { preserveDrawingBuffer: true })
const program = gl.createProgram()
for (const [type, source] of [[gl.VERTEX_SHADER, "#version 300 es\\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}"], [gl.FRAGMENT_SHADER, ${JSON.stringify(fragment)}]]) {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  gl.attachShader(program, shader)
}
gl.linkProgram(program)
gl.useProgram(program)
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
gl.enableVertexAttribArray(0)
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
gl.uniform2f(gl.getUniformLocation(program, "R"), ${W}, ${H})
gl.enable(gl.SCISSOR_TEST)
// In tiles: a whole frame of the heavy ones is too long for one call.
for (let y = 0; y < ${H}; y += 60) {
  for (let x = 0; x < ${W}; x += 120) {
    gl.scissor(x, y, 120, 60)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.finish()
  }
}
</script>`
}

const only = process.argv.slice(2)
const work = mkdtempSync(path.join(tmpdir(), "acapela-escenas-"))
mkdirSync(path.join(OUT, "mini"), { recursive: true })
async function draw([id, scene]) {
  const html = path.join(work, `${id}.html`)
  const png = path.join(work, `${id}.png`)
  const full = path.join(OUT, `${id}.webp`)
  const mini = path.join(OUT, "mini", `${id}.webp`)
  writeFileSync(html, page(scene))
  await run(CHROME, ["--headless=new", ...CHROME_FLAGS, "--no-sandbox", `--user-data-dir=${path.join(work, id)}`, "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--hide-scrollbars", `--window-size=${W},${H}`, `--screenshot=${png}`, `file://${html}`], { timeout: 170000 })
  await run("magick", [png, "-quality", "80", "-define", "webp:method=6", full])
  await run("magick", [png, "-resize", "480x270", "-quality", "74", "-define", "webp:method=6", mini])
  const kb = n => `${Math.round(statSync(n).size / 1024)} KB`
  console.log(`${id.padEnd(24)} ${kb(full).padStart(7)}  mini ${kb(mini)}`)
}
// Three at a time: each one takes several cores.
const queue = Object.entries(SCENES).filter(([id]) => !only.length || only.includes(id))
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length)
    await draw(queue.shift())
}))
rmSync(work, { recursive: true, force: true })
