// Предметы и дома: лучи по объёмным формам, вид строго спереди. Свет тёплый, слева сверху.
uniform float ZOOM;   // половина высоты кадра в единицах сцены
uniform float WIN;    // 1 — рисуем только маску окон
#define AIR 0
#define WOOD 1
#define IRON 2
#define RUST 3
#define BRASS 4
#define GLASS 5
#define FLAME 6
#define BRICK 7
#define PLANK 8
#define ROOF 9
#define STONE 10
#define PANE 11
#define DARK 12
#define SKIN 13
#define CLOTH 14
#define HAIR 15
#define SHIRT 16
#define YELLOW 17
#define RED 18
#define DIAL 19

float n3(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=fract(p);f=f*f*(3.-2.*f);
  #define W3(a,b,c) r1(ivec3(i.x+a,i.y+b,i.z*131+c*131))
  return mix(mix(mix(W3(0,0,0),W3(1,0,0),f.x),mix(W3(0,1,0),W3(1,1,0),f.x),f.y),mix(mix(W3(0,0,1),W3(1,0,1),f.x),mix(W3(0,1,1),W3(1,1,1),f.x),f.y),f.z);}
float f3(vec3 p,int o){float a=.5,v=0.,w=0.;for(int i=0;i<o;i++){v+=a*n3(p);w+=a;a*=.5;p=p*2.03+7.1;}return v/w;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cyl(vec3 p,float r,float h){vec2 d=abs(vec2(length(p.xz),p.y))-vec2(r,h);return min(max(d.x,d.y),0.)+length(max(d,0.));}
float cylz(vec3 p,float r,float h){return cyl(p.xzy,r,h);}
float cylx(vec3 p,float r,float h){return cyl(p.yxz,r,h);}
float tor(vec3 p,float R0,float r){return length(vec2(length(p.xy)-R0,p.z))-r;}
float seg(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r;}
// Брус от a до b в плоскости картинки: полуширина w, полутолщина t.
float bar(vec3 p,vec2 a,vec2 b,float z,float w,float t){vec2 d=b-a;float l=length(d);d/=l;vec2 q=p.xy-(a+b)*.5;return box(vec3(dot(q,d),q.y*d.x-q.x*d.y,p.z-z),vec3(l*.5,w,t),.012);}
vec2 near(vec2 a,vec2 b){return a.x<b.x?a:b;}
#define ADD(d,m) h=near(h,vec2(d,float(m)))
float rep(float x,float s){return x-s*floor(x/s+.5);}
float repn(float x,float s,float n){return x-s*clamp(floor(x/s+.5),-n,n);}

vec2 lantern(vec3 p){vec2 h=vec2(9.,0.);
  ADD(tor(p-vec3(0,.86,0),.10,.022),IRON);ADD(seg(p,vec3(0,.76,0),vec3(0,.66,0),.024),IRON);
  ADD(abs(length(vec2(p.x/.44,(p.y-.10)/.60))-1.)*.40-.006+max(0.,abs(p.z)-.02),IRON);
  ADD(cyl(p-vec3(0,.60,0),.10,.05)-.015,BRASS);ADD(cyl(p-vec3(0,.50,0),mix(.26,.12,clamp((p.y-.44)/.12,0.,1.)),.06)-.02,BRASS);
  ADD(cyl(p-vec3(0,.40,0),.27,.022)-.012,BRASS);
  float g=length(vec2(length(p.xz),(p.y-.05)*.72))-.245;ADD(max(g,abs(p.y-.05)-.31),GLASS);
  float a=atan(p.z,p.x);float c=rep(a+.4,1.5708);ADD(length(vec2((length(p.xz)-.27),c*.27))-.016+max(0.,abs(p.y-.05)-.33),BRASS);
  ADD(cyl(p-vec3(0,-.30,0),.25,.03)-.015,BRASS);ADD(cyl(p-vec3(0,-.42,0),.29,.085)-.03,IRON);ADD(cyl(p-vec3(0,-.54,0),.32,.02)-.015,BRASS);
  ADD(cylz(p-vec3(.0,-.42,.30),.045,.05)-.01,BRASS);
  return h;}
vec2 support(vec3 p){vec2 h=vec2(9.,0.);
  float w=.012*sin(p.y*7.)+.02*(n3(vec3(p.y*3.,p.x*2.,1.))-.5);
  ADD((cyl(p-vec3(-.80+w,-.14,0),.115,.86)-.01)*.8,WOOD);ADD((cyl(p-vec3(.80-w,-.14,0),.12,.86)-.01)*.8,WOOD);
  vec3 q=p-vec3(0,.80+.012*sin(p.x*4.),.02);ADD((cylx(q,.13,1.0)-.01)*.8,WOOD);
  ADD(bar(p,vec2(-.74,.36),vec2(-.42,.70),.02,.05,.05),WOOD);ADD(bar(p,vec2(.74,.36),vec2(.42,.70),.02,.05,.05),WOOD);
  for(float s=-1.;s<2.;s+=2.){vec3 c=p-vec3(.80*s,.64,.0);ADD(box(c,vec3(.135,.045,.135),.01),IRON);ADD(box(c-vec3(0,.16,.0),vec3(.045,.17,.15),.01),IRON);
    ADD(length(c-vec3(-.08,0,.14))-.022,IRON);ADD(length(c-vec3(.08,0,.14))-.022,IRON);ADD(length(c-vec3(0,.26,.15))-.022,IRON);}
  return h;}
vec2 cart(vec3 p){vec2 h=vec2(9.,0.);
  float k=mix(.70,.90,clamp((p.y+.38)/.86,0.,1.));vec3 q=p-vec3(0,.10,0);
  float o=box(vec3(q.x/k*.9,q.y,q.z/k*.9),vec3(.90,.46,.55),.03)*.8,i=box(vec3(q.x/k*.9,q.y-.2,q.z/k*.9),vec3(.83,.5,.48),.02)*.8;
  ADD(max(o,-i),RUST);
  ADD(box(p-vec3(0,.57,.50),vec3(.95,.055,.05),.015),WOOD);ADD(box(vec3(abs(p.x)-.90,p.y-.57,p.z),vec3(.05,.055,.55),.015),WOOD);
  for(float x=-1.;x<=1.;x+=1.){float a=x*.60*k/.9;ADD(box(vec3(p.x-a,p.y-.08,p.z-.585*k),vec3(.052,.45,.03),.01),IRON);}
  ADD(box(vec3(p.x,p.y+.33,p.z-.44),vec3(.70,.05,.05),.01),IRON);
  vec3 r=p-vec3(0,.0,0);r.x=repn(r.x,.30,2.);ADD(length(vec3(r.x,p.y-.42,p.z-.60*k-.0))-.028,IRON);ADD(length(vec3(r.x,p.y+.22,p.z-.60*k))-.026,IRON);
  ADD(box(p-vec3(0,-.48,0),vec3(.80,.055,.30),.02),IRON);
  for(float s=-1.;s<2.;s+=2.){vec3 c=p-vec3(.50*s,-.66,.34);float R0=length(c.xy);
    ADD(max(abs(R0-.215)-.035,abs(c.z)-.06),IRON);ADD(max(R0-.285,abs(c.z+.06)-.015),IRON);ADD(cylz(c,.07,.09)-.01,BRASS);
    float a=atan(c.y,c.x);a=rep(a,PI/3.);ADD(max(abs(R0*sin(a))-.02,max(R0-.20,abs(c.z)-.025)),IRON);}
  return h;}
vec2 mould(vec3 p){vec2 h=vec2(9.,0.);
  float o=box(p-vec3(0,-.08,0),vec3(1.38,.28,.6),.05),i=box(p-vec3(0,.12,.0),vec3(1.16,.30,.48),.06);ADD(max(o,-i),IRON);
  ADD(box(p-vec3(0,.21,.58),vec3(1.44,.06,.06),.02),RUST);ADD(box(p-vec3(0,-.33,.55),vec3(1.44,.06,.08),.02),RUST);
  vec3 r=p;r.x=repn(p.x,.46,3.);ADD(box(vec3(r.x,p.y+.06,p.z-.62),vec3(.045,.26,.03),.01),RUST);ADD(length(vec3(r.x,p.y-.21,p.z-.66))-.032,IRON);ADD(length(vec3(r.x,p.y+.33,p.z-.66))-.032,IRON);
  for(float s=-1.;s<2.;s+=2.){ADD(tor(p-vec3(1.40*s,-.02,.1),.11,.03),IRON);ADD(box(p-vec3(1.05*s,-.44,.2),vec3(.14,.08,.3),.02),IRON);}
  return h;}
vec2 spout(vec3 p){vec2 h=vec2(9.,0.);
  // Летка: чугунная плита с дырой и короткий жёлоб.
  float a=max(box(p-vec3(0,.25,0),vec3(.62,.62,.10),.05),-cylz(p-vec3(0,.30,.0),.30,.5));ADD(a,IRON);
  ADD(max(abs(length(p.xy-vec2(0,.30))-.36)-.055,abs(p.z-.12)-.05)-.01,RUST);
  float t=atan(p.y-.30,p.x);t=rep(t,PI/5.);float R0=length(p.xy-vec2(0,.30));ADD(length(vec3(R0*cos(t)-.52,R0*sin(t),p.z-.10))-.04,IRON);
  ADD(max(cylz(p-vec3(0,.30,-.12),.31,.05),0.),DARK);
  float c=max(max(box(p-vec3(0,-.10,.45),vec3(.34,.20,.45),.03),-(cylz(p-vec3(0,.10,.5),.24,1.))),p.y-.02);ADD(c,IRON);
  ADD(box(p-vec3(0,-.27,.92),vec3(.40,.045,.05),.015),RUST);
  return h;}
vec2 lift(vec3 p){vec2 h=vec2(9.,0.);vec3 q=vec3(abs(p.x),p.yz);
  ADD(box(q-vec3(.60,-.08,.45),vec3(.055,1.12,.05),.012),IRON);ADD(box(q-vec3(.60,-.08,-.45),vec3(.05,1.12,.05),.012),IRON);
  for(float y=-1.2;y<1.2;y+=1.12){ADD(box(p-vec3(0,y+.02,.46),vec3(.66,.055,.05),.012),RUST);}
  ADD(box(p-vec3(0,-1.10,0),vec3(.62,.045,.48),.01),PLANK);ADD(box(p-vec3(0,1.10,0),vec3(.68,.05,.52),.02),RUST);
  ADD(seg(q,vec3(.55,1.14,0),vec3(.05,1.42,0),.03),IRON);ADD(tor(p-vec3(0,1.52,0),.085,.028),IRON);
  vec2 m=vec2(rep(p.x+p.y,.14),rep(p.x-p.y,.14));ADD(max(min(length(vec2(m.x,p.z+.42)),length(vec2(m.y,p.z+.42)))-.012,box(p-vec3(0,0,-.42),vec3(.6,1.1,.03),0.)),IRON);
  ADD(seg(q,vec3(.60,.0,.46),vec3(.02,-.55,.46),.022),IRON);ADD(seg(q,vec3(.60,.0,.46),vec3(.02,.55,.46),.022),IRON);
  return h;}
vec2 beam(vec3 p){vec2 h=vec2(9.,0.);ADD(box(p-vec3(0,.02*(n3(vec3(p.x*2.,3.,1.))-.5),0),vec3(4.1,.22,.2),.03)*.9,WOOD);
  for(float x=-3.2;x<3.5;x+=3.2){ADD(box(p-vec3(x,0,0),vec3(.09,.25,.23),.01),IRON);ADD(length(p-vec3(x,.12,.24))-.035,IRON);ADD(length(p-vec3(x,-.12,.24))-.035,IRON);}return h;}
vec2 rails(vec3 p){vec2 h=vec2(9.,0.);
  ADD(box(p-vec3(0,.10,.3),vec3(9.,.045,.07),.02),IRON);ADD(box(p-vec3(0,.02,.3),vec3(9.,.10,.02),.005),IRON);ADD(box(p-vec3(0,-.09,.3),vec3(9.,.025,.09),.01),RUST);
  float x=rep(p.x,1.);ADD(box(vec3(x,p.y+.21,p.z-.1),vec3(.26,.11,.5),.03),WOOD);ADD(box(vec3(abs(x)-.13,p.y+.09,p.z-.42),vec3(.035,.05,.04),.01),IRON);return h;}
vec2 chain(vec3 p){vec2 h=vec2(9.,0.);vec3 q=p;q.y=rep(p.y,.5);float a=max(abs(q.y)-.13,0.);ADD(length(vec2(length(vec2(q.x,a))-.115,q.z))-.036,IRON);
  q.y=rep(p.y+.25,.5);a=max(abs(q.y)-.13,0.);ADD(length(vec2(length(vec2(q.z,a))-.115,q.x))-.036,IRON);return h;}
float brace(vec3 p,float x0,float y0,float x1,float y1,float w){return bar(p,vec2(x0,y0),vec2(x1,y1),0.,w,w);}
vec2 headframe(vec3 p){vec2 h=vec2(9.,0.);
  for(float s=-1.;s<2.;s+=2.){vec3 q=p;q.z-=.0;
    ADD(bar(p-vec3(0,0,.25),vec2(.62*s,-1.55),vec2(.34*s,.95),0.,.055,.055),WOOD);ADD(bar(p-vec3(0,0,-.25),vec2(.56*s,-1.55),vec2(.30*s,.95),0.,.05,.05),WOOD);
    ADD(bar(p-vec3(0,0,.27),vec2(-.60*s,-1.45),vec2(.50*s,-.65),0.,.030,.03),WOOD);ADD(bar(p-vec3(0,0,.27),vec2(-.50*s,-.65),vec2(.42*s,.15),0.,.028,.03),WOOD);ADD(bar(p-vec3(0,0,.27),vec2(-.42*s,.15),vec2(.35*s,.85),0.,.026,.03),WOOD);
    ADD(bar(p,vec2(.40*s,.98),vec2(.40*s,1.62),0.,.035,.05),WOOD);}
  float y=p.y<-.25?-.65:p.y<.5?.15:.85;ADD(box(p-vec3(0,y,.28),vec3(mix(.56,.36,(y+.9)/1.75),.040,.04),.01),WOOD);ADD(box(p-vec3(0,-1.42,.28),vec3(.64,.04,.04),.01),WOOD);
  ADD(box(p-vec3(0,.96,0),vec3(.62,.035,.42),.01),PLANK);ADD(box(p-vec3(0,1.18,.38),vec3(.62,.012,.012),.0),IRON);
  float x=repn(p.x,.2,3.);ADD(box(vec3(x,p.y-1.08,p.z-.38),vec3(.012,.11,.012),0.),IRON);
  vec3 c=p-vec3(0,1.36,.1);float R0=length(c.xy);ADD(max(abs(R0-.33)-.032,abs(c.z)-.045)-.005,IRON);float a=rep(atan(c.y,c.x),PI/5.);ADD(max(abs(R0*sin(a))-.014,max(R0-.33,abs(c.z)-.02)),IRON);ADD(cylz(c,.06,.10),RUST);
  ADD(box(p-vec3(0,1.66,0),vec3(.52,.03,.36),.01),WOOD);vec3 r=p-vec3(0,1.74,0);r.x=abs(r.x);r.xy=rot(-.32)*r.xy;ADD(box(r-vec3(.28,.06,0),vec3(.34,.022,.42),.005),ROOF);
  ADD(box(p-vec3(0,-1.12,-.02),vec3(.36,.42,.22),.01),PLANK);ADD(box(p-vec3(0,-1.22,.20),vec3(.18,.32,.02),.0),DARK);ADD(box(p-vec3(0,-.68,.02),vec3(.42,.03,.28),.01),ROOF);
  ADD(seg(p,vec3(-.03,1.0,.1),vec3(-.03,-.7,.1),.010),DARK);ADD(box(p-vec3(0,-1.60,0),vec3(.80,.07,.42),.02),STONE);
  return h;}
float pane(vec3 p,vec2 c,vec2 b,float z,inout vec2 h){vec3 q=p-vec3(c,z);float f=max(box(q,vec3(b+.028,.022),.006),-box(q,vec3(b,.05),0.));ADD(f,WOOD);
  ADD(box(q,vec3(.010,b.y,.012),0.),WOOD);ADD(box(q,vec3(b.x,.010,.012),0.),WOOD);ADD(box(q+vec3(0,0,.014),vec3(b,.004),0.),PANE);return 0.;}
vec2 smelter(vec3 p){vec2 h=vec2(9.,0.);
  ADD(box(p-vec3(-.10,-.52,0),vec3(.86,.42,.45),.01),BRICK);
  ADD(box(p-vec3(.72,-.64,.05),vec3(.26,.30,.42),.01),BRICK);
  vec3 r=p-vec3(-.10,-.06,0);r.x=abs(r.x);r.xy=rot(-.42)*r.xy;ADD(box(r-vec3(.36,.37,0),vec3(.58,.022,.52),.006),ROOF);
  float g=max(p.y+.10-.42*(1.-abs(p.x+.10)/.94),box(p-vec3(-.10,.08,0),vec3(.84,.22,.44),0.));ADD(g*.8,BRICK);
  r=p-vec3(.76,-.31,.05);r.xy=rot(.16)*r.xy;ADD(box(r,vec3(.32,.02,.46),.005),ROOF);
  for(float s=0.;s<2.;s++){vec3 c=p-vec3(-.44+s*.52,.52-s*.10,-.15);float t=.115-.03*clamp((c.y+.5),0.,1.);ADD((length(c.xz)-t)*.9+max(0.,abs(c.y)-.48),BRICK);ADD(cyl(c-vec3(0,.47,0),t+.02,.03)-.006,IRON);ADD(cyl(c-vec3(0,.10,0),t+.016,.012),IRON);ADD(cyl(c-vec3(0,-.15,0),t+.022,.012),IRON);}
  ADD(box(p-vec3(-.12,-.62,.46),vec3(.24,.30,.02),.01),RUST);vec3 q=p-vec3(-.12,-.62,.49);q.y=repn(q.y,.2,1.);ADD(box(q,vec3(.25,.018,.014),.004),IRON);q.x=repn(q.x,.09,2.);ADD(length(q)-.017,IRON);
  ADD(box(p-vec3(-.12,-.28,.46),vec3(.30,.035,.05),.01),STONE);
  for(float s=0.;s<2.;s++){pane(p,vec2(-.70+s*1.16-.0,-.48),vec2(.085,.12),.46,h);ADD(box(p-vec3(-.70+s*1.16,-.33,.46),vec3(.13,.022,.03),.005),STONE);}
  pane(p,vec2(-.10,.06),vec2(.08,.07),.45,h);pane(p,vec2(.76,-.60),vec2(.075,.09),.48,h);
  ADD(box(p-vec3(-.02,-.93,.02),vec3(1.02,.05,.52),.01),STONE);
  return h;}
vec2 house(vec3 p){vec2 h=vec2(9.,0.);
  ADD(box(p-vec3(0,-.42,0),vec3(.68,.44,.42),.01),PLANK);
  float g=max(p.y-.02-.46*(1.-abs(p.x)/.74),box(p-vec3(0,.22,0),vec3(.68,.26,.41),0.));ADD(g*.8,PLANK);
  vec3 r=p-vec3(0,.46,0);r.x=abs(r.x);r.xy=rot(-.56)*r.xy;ADD(box(r-vec3(.44,.0,0),vec3(.47,.024,.52),.006),ROOF);
  ADD(box(p-vec3(.38,.50,-.1),vec3(.095,.36,.10),.02),STONE);ADD(box(p-vec3(.38,.86,-.1),vec3(.12,.03,.125),.01),STONE);
  ADD(box(p-vec3(-.36,-.50,.43),vec3(.135,.30,.02),.005),WOOD);ADD(length(p-vec3(-.27,-.52,.46))-.02,BRASS);
  pane(p,vec2(.10,-.38),vec2(.095,.125),.43,h);pane(p,vec2(.44,-.38),vec2(.095,.125),.43,h);pane(p,vec2(0.,.12),vec2(.085,.10),.42,h);
  r=p-vec3(-.36,-.10,.60);r.yz=rot(-.35)*r.yz;ADD(box(r,vec3(.31,.018,.22),.005),ROOF);
  for(float s=-1.;s<2.;s+=2.)ADD(box(p-vec3(-.36+.27*s,-.50,.74),vec3(.026,.38,.026),.005),WOOD);
  ADD(box(p-vec3(-.36,-.84,.58),vec3(.33,.035,.22),.01),PLANK);ADD(cyl(p-vec3(-.12,-.24,.74),.030,.045)-.006,FLAME);ADD(cyl(p-vec3(-.12,-.18,.74),.040,.012),IRON);
  ADD(box(p-vec3(0,-.90,.05),vec3(.78,.045,.60),.01),STONE);
  return h;}
vec2 man(vec3 p){vec2 h=vec2(9.,0.);
  // Бригадир: каска с лампой, борода, подтяжки, правая рука поднята.
  for(float s=-1.;s<2.;s+=2.){ADD(seg(p,vec3(.16*s,-.55,0),vec3(.19*s,-1.18,.0),.135),CLOTH);ADD(box(p-vec3(.21*s,-1.36,.06),vec3(.13,.10,.20),.07),DARK);ADD(seg(p,vec3(.13*s,.32,.24),vec3(.16*s,-.35,.27),.030),DARK);}
  vec3 q=p-vec3(0,-.02,0);ADD(length(q/vec3(.40,.50,.28))*.28-.28,SHIRT);ADD(length((p-vec3(0,-.42,0))/vec3(.37,.26,.28))*.26-.26,CLOTH);ADD(max(abs(p.y+.33)-.045,length((p.xz)/vec2(.40,.31))*.31-.31),DARK);ADD(box(p-vec3(0,-.33,.30),vec3(.06,.05,.02),.01),BRASS);
  ADD(seg(p,vec3(-.36,.26,0),vec3(-.52,-.10,.06),.105),SHIRT);ADD(seg(p,vec3(-.52,-.12,.06),vec3(-.46,-.36,.14),.085),SKIN);ADD(length(p-vec3(-.45,-.44,.16))-.115,WOOD);
  ADD(seg(p,vec3(.36,.26,0),vec3(.62,.20,.08),.105),SHIRT);ADD(seg(p,vec3(.62,.22,.08),vec3(.68,.56,.12),.085),SKIN);ADD(length((p-vec3(.69,.70,.13))/vec3(1.,1.15,.8))-.115,WOOD);for(float i=0.;i<4.;i++)ADD(seg(p,vec3(.62+i*.045,.76,.13),vec3(.595+i*.065,.90-.015*abs(i-1.5),.13),.027),WOOD);
  vec3 c=p-vec3(0,.70,.02);ADD(length(c/vec3(.215,.25,.215))*.215-.215,SKIN);ADD(length((c-vec3(0,-.02,.225))/vec3(.05,.06,.06))*.05-.05,SKIN);
  float b=length((c-vec3(0,-.19,.05))/vec3(.225,.23,.215))*.215-.215;b=max(b,c.y+.055-.05*smoothstep(.0,.2,abs(c.x)));ADD(b-.012*n3(c*40.),HAIR);ADD(seg(vec3(abs(c.x),c.yz),vec3(.02,-.075,.235),vec3(.11,-.095,.19),.030),HAIR);
  ADD(length(vec3(abs(c.x)-.080,c.y-.045,c.z-.195))-.024,DARK);ADD(seg(vec3(abs(c.x),c.yz),vec3(.045,.10,.205),vec3(.12,.09,.18),.018),HAIR);
  float k=max(length(c-vec3(0,.10,0))-.265,-(c.y-.12));ADD(k,YELLOW);ADD(max(length((c-vec3(0,.12,.05)).xz/vec2(1.,1.18))-.315,abs(c.y-.12)-.016)-.006,YELLOW);ADD(max(abs(c.x)-.03,length(c-vec3(0,.10,0))-.283)+max(0.,.12-c.y),YELLOW);
  ADD(cylz(c-vec3(0,.225,.255),.070,.045)-.008,BRASS);ADD(cylz(c-vec3(0,.225,.300),.050,.012),FLAME);
  return h;}
vec2 hatch(vec3 p){vec2 h=vec2(9.,0.);ADD(cylz(p,.80,.08)-.02,YELLOW);ADD(max(abs(length(p.xy)-.86)-.10,abs(p.z)-.14)-.012,IRON);
  float R0=length(p.xy),a=rep(atan(p.y,p.x),PI/6.);ADD(length(vec3(R0*cos(a)-.86,R0*sin(a),p.z-.16))-.045,RUST);ADD(tor(p-vec3(0,0,.24),.32,.045),RUST);a=rep(atan(p.y,p.x),PI/2.);ADD(max(abs(R0*sin(a))-.03,max(R0-.32,abs(p.z-.22)-.03)),RUST);ADD(cylz(p,.09,.28)-.01,IRON);return h;}

// Устройства. Единица — 12 клеток: рама люка и разделителя ложится точно на клетки участка.
vec2 gate(vec3 p,bool open){vec2 h=vec2(9.,0.);vec3 q=vec3(abs(p.x),p.yz);
  ADD(box(q-vec3(.61,0,0),vec3(.10,.72,.30),.02),IRON);ADD(box(q-vec3(.62,0,.27),vec3(.055,.74,.07),.015),RUST);
  for(float s=-1.;s<2.;s+=2.)ADD(box(q-vec3(.76,.60*s,.10),vec3(.24,.075,.20),.02),IRON);
  ADD(box(q-vec3(.84,0,-.05),vec3(.16,.60,.10),.02),RUST);
  for(float y=-.4;y<.5;y+=.4)ADD(length(q-vec3(.62,y,.35))-.040,IRON);ADD(length(q-vec3(.90,.60,.31))-.034,BRASS);ADD(length(q-vec3(.90,-.60,.31))-.034,BRASS);
  if(open){ADD(box(q-vec3(.445,-.30,.05),vec3(.055,.36,.24),.015),RED);ADD(box(q-vec3(.40,-.30,.18),vec3(.02,.28,.05),.01),IRON);}
  else{ADD(box(q-vec3(.255,0,.05),vec3(.245,.115,.26),.02),RED);ADD(box(q-vec3(.25,.0,.31),vec3(.21,.035,.02),.01),IRON);for(float x=.10;x<.5;x+=.15)ADD(length(q-vec3(x,.0,.34))-.030,BRASS);}
  ADD(cylx(q-vec3(.50,0,.05),.075,.05)-.01,BRASS);
  // Маховик справа, сигнальный фонарь слева: красный, пока закрыто.
  vec3 w=p-vec3(.84,.05,.16);ADD(tor(w,.125,.026),BRASS);ADD(cylz(w,.035,.05)-.01,IRON);ADD(seg(w,vec3(-.11,0,0),vec3(.11,0,0),.016),BRASS);ADD(seg(w,vec3(0,-.11,0),vec3(0,.11,0),.016),BRASS);
  vec3 l=p-vec3(-.84,.05,.16);ADD(cylz(l,.12,.04)-.015,BRASS);ADD(length(l-vec3(0,0,.06))-.088,open?GLASS:FLAME);
  return h;}
vec2 splitter(vec3 p){vec2 h=vec2(9.,0.);vec3 q=vec3(abs(p.x),p.yz);
  ADD(box(q-vec3(.915,0,0),vec3(.085,.835,.30),.02),IRON);ADD(box(q-vec3(.92,.78,.05),vec3(.08,.055,.34),.015),RUST);ADD(box(q-vec3(.92,-.78,.05),vec3(.08,.055,.34),.015),RUST);
  for(float y=-.5;y<.6;y+=.25)ADD(length(q-vec3(.92,y,.31))-.030,BRASS);
  ADD(box(p-vec3(0,-.44,0),vec3(.075,.39,.28),.02),IRON);ADD(box(p-vec3(0,-.76,.05),vec3(.10,.05,.32),.015),RUST);
  ADD(bar(p,vec2(.03,.05),vec2(.77,.79),.05,.068,.26),RED);ADD(bar(p,vec2(.14,.16),vec2(.68,.70),.32,.022,.02),IRON);
  ADD(cylz(p-vec3(0,.02,.10),.105,.24)-.015,BRASS);ADD(cylz(p-vec3(0,.02,.36),.045,.03)-.01,IRON);
  return h;}
vec2 girder(vec3 p){vec2 h=vec2(9.,0.);
  ADD(box(p-vec3(0,.19,0),vec3(4.05,.045,.24),.01),RUST);ADD(box(p-vec3(0,-.19,0),vec3(4.05,.045,.24),.01),RUST);ADD(box(p,vec3(4.03,.19,.05),.01),IRON);
  float x=repn(p.x,.62,6.);ADD(box(vec3(x,p.y,p.z-.10),vec3(.035,.17,.10),.01),IRON);ADD(length(vec3(abs(x)-.15,p.y-.19,p.z-.25))-.030,IRON);ADD(length(vec3(abs(x)-.15,p.y+.19,p.z-.25))-.030,IRON);return h;}
vec2 dynamite(vec3 p){vec2 h=vec2(9.,0.);
  for(float i=-1.;i<2.;i++){vec3 q=p-vec3(.40*i,-.28+.02*i,-.12);ADD(cyl(q,.19,.62)-.015,RED);ADD(cyl(q-vec3(0,.62,0),.13,.03)-.01,CLOTH+30);}
  for(float s=-1.;s<2.;s+=2.){vec3 q=p-vec3(.21*s,-.30-.02*s,.20);ADD(cyl(q,.19,.62)-.015,RED);ADD(cyl(q-vec3(0,.62,0),.13,.03)-.01,CLOTH+30);}
  for(float y=-.62;y<.2;y+=.52){for(float i=-1.;i<2.;i++)ADD(cyl(p-vec3(.40*i,y,-.12),.215,.05)-.01,DARK);for(float s=-1.;s<2.;s+=2.)ADD(cyl(p-vec3(.21*s,y,.20),.215,.05)-.01,DARK);ADD(box(p-vec3(0,y,.36),vec3(.07,.09,.05),.01),BRASS);}
  // Запал с фитилём.
  ADD(cyl(p-vec3(-.02,.40,.10),.055,.10)-.01,BRASS);
  vec3 a=vec3(-.02,.50,.10);for(float i=1.;i<7.;i++){float t=i/6.;vec3 b=vec3(-.02+.34*t*t+.05*sin(t*9.),.50+.44*t-.10*t*t,.10);ADD(seg(p,a,b,.030),CLOTH+30);a=b;}
  return h;}
vec2 detonator(vec3 p){vec2 h=vec2(9.,0.);
  ADD(box(p-vec3(0,-.42,0),vec3(.62,.50,.42),.03),PLANK);for(float s=-1.;s<2.;s+=2.)ADD(box(p-vec3(0,-.42+.40*s,0),vec3(.65,.055,.45),.015),RUST);
  ADD(box(p-vec3(0,.10,0),vec3(.20,.05,.2),.02),IRON);ADD(cyl(p-vec3(0,.42,0),.045,.40),IRON);ADD(cylx(p-vec3(0,.86,0),.075,.46)-.02,WOOD);
  for(float s=-1.;s<2.;s+=2.){ADD(cylz(p-vec3(.32*s,-.42,.44),.07,.05)-.01,BRASS);}ADD(box(p-vec3(0,-.42,.43),vec3(.15,.12,.02),.01),BRASS);
  return h;}
vec2 chute(vec3 p){vec2 h=vec2(9.,0.);p.xy=rot(-.62)*p.xy;
  ADD(box(p-vec3(0,-.16,0),vec3(1.05,.045,.34),.01),IRON);ADD(box(p-vec3(0,.0,.33),vec3(1.05,.18,.03),.01),RUST);ADD(box(p-vec3(0,.0,-.33),vec3(1.05,.18,.03),.01),RUST);
  for(float x=-.8;x<.9;x+=.4)ADD(length(p-vec3(x,.09,.37))-.030,BRASS);for(float s=-1.;s<2.;s+=2.)ADD(box(p-vec3(.98*s,0,.02),vec3(.05,.21,.38),.01),IRON);
  return h;}

float wedge(vec3 p,vec3 b,float k){float t=clamp((p.y/b.y+1.)*.5,0.,1.);float s=mix(1.,k,t);return box(vec3(p.x/s,p.y,p.z/s),b,.04)*.8;}
// Слитки: стекло стопкой, железо, медь, сталь, золото, мешок угля.
vec2 ingot(vec3 p,int kind){vec2 h=vec2(9.,0.);
  if(kind==0){for(float i=-2.;i<3.;i++)ADD(box(p-vec3(.03*sin(i*4.),i*.125-.08,.0),vec3(.92,.045,.4),.02),PANE);ADD(box(p-vec3(0,-.42,0),vec3(1.,.05,.45),.02),PLANK);return h;}
  if(kind==5){vec3 q=p-vec3(0,-.08,0);float r=length(q/vec3(.62,.44,.44))*.44-.44+.03*sin(q.x*17.)*smoothstep(.0,.4,q.y);ADD(max(r,-q.y-.36),CLOTH+30);for(float i=0.;i<9.;i++)ADD(length((p-vec3(-.36+.09*i,.30+.06*sin(i*2.7),.06*cos(i*3.)))/vec3(1.,.8,1.))-.115,DARK);return h;}
  float d=wedge(p,vec3(1.,.36,.46),.80);d=max(d,-box(p-vec3(0,.40,0),vec3(.56,.07,.18),.03));ADD(d,20+kind);return h;}
// Панель: пластины с латунным кантом и заклёпками. b — полуразмер, r — скругление.
float slab(vec3 p,vec2 b,float r,float t){vec2 q=abs(p.xy)-b+r;float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;vec2 w=vec2(d,abs(p.z)-t);return min(max(w.x,w.y),0.)+length(max(w,0.))-.012;}
vec2 plate(vec3 p,vec2 b,float r,float rim,int m,float nails){vec2 h=vec2(9.,0.);
  ADD(slab(p,b-rim,max(.01,r-rim),.05)+.004*f3(p*9.,3),m);
  ADD(max(slab(p-vec3(0,0,.035),b,r,.06),-slab(p-vec3(0,0,.05),b-rim,max(.01,r-rim),.3)),BRASS);
  vec2 q=abs(p.xy)-(b-rim-.085);if(nails>.5)ADD(length(vec3(q,p.z-.06)/vec3(1,1,.7))-.036,IRON);
  if(nails>1.5)ADD(length(vec3(repn(p.x,.33,floor((b.x-.3)/.33)),q.y,p.z-.06)/vec3(1,1,.7))-.030,IRON);
  if(nails>2.5)ADD(length(vec3(q.x,repn(p.y,.33,floor((b.y-.3)/.33)),p.z-.06)/vec3(1,1,.7))-.030,IRON);return h;}
vec2 ui(vec3 p,int k){vec2 h=vec2(9.,0.);
  if(k==0)return plate(p,vec2(1.18,.40),.13,.050,IRON,1.);if(k==1)return plate(p,vec2(1.18,.40),.13,.050,RED,1.);
  if(k==2)return plate(p,vec2(.90,.90),.90,.070,IRON,0.);if(k==3)return plate(p,vec2(.94,.94),.12,.050,IRON,3.);if(k==4)return plate(p,vec2(1.55,.32),.10,.035,IRON,2.);
  ADD(max(slab(p,vec2(1.86,.17),.17,.06),-slab(p-vec3(0,0,.10),vec2(1.76,.115),.115,.09)),IRON);ADD(slab(p+vec3(0,0,.05),vec2(1.78,.13),.12,.02),DARK);
  for(float s=-1.;s<2.;s+=2.){ADD(slab(p-vec3(1.80*s,0,.03),vec2(.13,.21),.05,.09),BRASS);ADD(length(p-vec3(1.80*s,.12,.13))-.024,IRON);ADD(length(p-vec3(1.80*s,-.12,.13))-.024,IRON);}
  return h;}
float rock(vec3 p,float r,float s){return (length(p)-r+.16*r*(f3(p*2.6/r+s,3)-.5)*2.)*.6;}
vec2 icon(vec3 p,int k){vec2 h=vec2(9.,0.);
  if(k==0){vec3 q=p;q.xy=rot(.72)*q.xy;ADD(box(q-vec3(0,-.14,0),vec3(.075,.86,.06),.04),WOOD);
    float a=atan(q.x,q.y+.62);float w=mix(.13,.02,smoothstep(.1,.68,abs(a)));ADD(max(box(vec3(length(q.xy+vec2(0,.62))-1.30,0.,q.z),vec3(w,1.,w*.8),.02),abs(a)-.70)*.7,RUST);ADD(box(q-vec3(0,.68,0),vec3(.14,.17,.12),.03),IRON);return h;}
  if(k==1){ADD(rock(p-vec3(-.34,.42,0),.40,1.),STONE);ADD(rock(p-vec3(.40,.10,.1),.44,5.),STONE);ADD(rock(p-vec3(-.28,-.46,.1),.46,9.),STONE);ADD(rock(p-vec3(.50,-.66,0),.22,3.),STONE);ADD(rock(p-vec3(.36,.74,0),.17,7.),STONE);return h;}
  if(k==2){float o=max(slab(p-vec3(0,-.20,0),vec2(.62,.66),.5,.3),-p.y-.84);ADD(rock(p-vec3(0,-.10,-.30),1.02,4.)+.02,STONE);h.x=max(h.x,-slab(p-vec3(0,-.30,.4),vec2(.50,.62),.12,.9));h.x=max(h.x,-p.y-.84);
    ADD(box(p-vec3(0,-.30,-.42),vec3(.6,.6,.02),.01),DARK);ADD(bar(p,vec2(-.52,-.84),vec2(-.46,.32),.50,.085,.09),WOOD);ADD(bar(p,vec2(.52,-.84),vec2(.46,.32),.50,.085,.09),WOOD);ADD(bar(p,vec2(-.70,.36),vec2(.70,.36),.52,.10,.11),WOOD);
    ADD(bar(p,vec2(-.26,-.86),vec2(-.13,-.36),.44,.035,.04),RUST);ADD(bar(p,vec2(.26,-.86),vec2(.13,-.36),.44,.035,.04),RUST);for(float i=0.;i<4.;i++)ADD(box(p-vec3(0,-.80+.13*i,.40),vec3(.36-.05*i,.026,.05),.01),PLANK);return h;}
  if(k==3){ADD(cylz(p,.92,.08)-.03,24);h.x=max(h.x,-(cylz(p-vec3(0,0,.12),.74,.05)-.01));vec3 q=p-vec3(0,0,.05);q.xy=rot(.72)*q.xy;ADD(box(q-vec3(0,-.08,0),vec3(.055,.50,.05),.02),24);float a=atan(q.x,q.y+.45);ADD(max(box(vec3(length(q.xy+vec2(0,.45))-.84,0.,q.z),vec3(mix(.075,.02,smoothstep(.1,.6,abs(a))),1.,.06),.02),abs(a)-.62)*.7,24);return h;}
  if(k==4){ADD(cylz(p,.86,.12)-.03,BRASS);h.x=max(h.x,-(cylz(p-vec3(0,0,.16),.70,.10)));ADD(cylz(p-vec3(0,0,.03),.71,.03),DIAL);ADD(bar(p,vec2(0,0),vec2(.34,-.40),.10,.032,.02),RED);ADD(cylz(p-vec3(0,0,.10),.075,.05)-.01,BRASS);
    for(float i=0.;i<9.;i++){float a=2.36+i*.589;vec2 d=vec2(cos(a),sin(a));ADD(bar(p,d*.55,d*.66,.075,.017,.012),DARK);}return h;}
  ADD(box(p-vec3(0,-.30,0),vec3(.62,.50,.18),.08),IRON);ADD(max(abs(length((p.xy-vec2(0,.20))*vec2(1.,.8))-.42)-.075+max(0.,abs(p.z)-.05),.18-p.y),RUST);ADD(cylz(p-vec3(0,-.24,.18),.13,.03)-.01,BRASS);ADD(cylz(p-vec3(0,-.22,.20),.05,.04),DARK);ADD(box(p-vec3(0,-.36,.21),vec3(.028,.12,.03),.005),DARK);return h;}
// Дома города. Стоят на низком фундаменте, основание на строке −.95.
#define WHITE 55
#define COPPER 56
#define STRIPE 57
float gable(vec3 p,float w,float y,float t,float d){return max(p.y-y-t*(1.-abs(p.x)/w),box(p-vec3(0,y+t*.4,0),vec3(w,t*.6+.05,d),0.))*.75;}
float pitch(vec3 p,float w,float y,float t,float d){vec3 r=p-vec3(0,y+t,0);r.x=abs(r.x);float a=atan(t,w);r.xy=rot(-a)*r.xy;return box(r-vec3(length(vec2(w,t))*.5+.03,.01,0),vec3(length(vec2(w,t))*.5+.05,.024,d),.006);}
float base(vec3 p,float w,float d){return box(p-vec3(0,-.93,.03),vec3(w,.05,d),.01);}
float stack(vec3 p,float r,float hh){return (length(p.xz)-r*(1.-.22*clamp(p.y/hh,-1.,1.)))*.9+max(0.,abs(p.y)-hh);}
vec2 town(vec3 p,int k){vec2 h=vec2(9.,0.);
  if(k==0){ // столовая: длинный кирпичный дом с навесом на столбах, скамья, кухонная труба
    ADD(box(p-vec3(0,-.48,0),vec3(.94,.42,.42),.01),BRICK);ADD(gable(p,.96,-.06,.34,.41),PLANK);ADD(pitch(p,1.0,-.06,.36,.50),ROOF);ADD(stack(p-vec3(.58,.42,-.12),.10,.40),BRICK);ADD(cyl(p-vec3(.58,.83,-.12),.095,.03)-.006,IRON);
    vec3 r=p-vec3(-.12,-.16,.66);r.yz=rot(-.30)*r.yz;ADD(box(r,vec3(.80,.018,.26),.005),ROOF);for(float i=-1.5;i<2.;i++)ADD(box(p-vec3(-.12+i*.50,-.55,.82),vec3(.024,.36,.024),.005),WOOD);
    ADD(box(p-vec3(-.12,-.88,.64),vec3(.82,.03,.26),.01),PLANK);ADD(box(p-vec3(-.58,-.55,.43),vec3(.12,.30,.02),.005),WOOD);ADD(box(p-vec3(.30,-.70,.70),vec3(.24,.018,.06),.005),WOOD);ADD(box(vec3(abs(p.x-.30)-.19,p.y+.78,p.z-.70),vec3(.018,.08,.05),.003),WOOD);
    pane(p,vec2(-.24,-.46),vec2(.10,.12),.43,h);pane(p,vec2(.12,-.46),vec2(.10,.12),.43,h);pane(p,vec2(.46,-.46),vec2(.10,.12),.43,h);pane(p,vec2(.80,-.46),vec2(.075,.12),.43,h);pane(p,vec2(0.,.10),vec2(.09,.075),.42,h);ADD(base(p,1.02,.92),STONE);return h;}
  if(k==1){ // мастерская: дощатый сарай, большие ворота, у стены колесо
    ADD(box(p-vec3(0,-.42,0),vec3(.86,.48,.44),.01),PLANK);ADD(gable(p,.88,.06,.42,.43),PLANK);ADD(pitch(p,.92,.06,.44,.54),ROOF);
    for(float s=-1.;s<2.;s+=2.){vec3 q=p-vec3(-.14+.19*s,-.54,.46);ADD(box(q,vec3(.18,.35,.022),.005),WOOD);ADD(box(q-vec3(0,.22,.02),vec3(.17,.028,.012),.003),IRON);ADD(box(q-vec3(0,-.22,.02),vec3(.17,.028,.012),.003),IRON);ADD(bar(q,vec2(-.14*s,-.20),vec2(.14*s,.20),.025,.024,.010),WOOD);}
    ADD(box(p-vec3(-.14,-.14,.48),vec3(.46,.022,.03),.005),IRON);vec3 c=p-vec3(.66,-.68,.56);c.yz=rot(-.16)*c.yz;float R0=length(c.xy);ADD(max(abs(R0-.19)-.026,abs(c.z)-.03),RUST);float a=rep(atan(c.y,c.x),PI/3.);ADD(max(abs(R0*sin(a))-.014,max(R0-.19,abs(c.z)-.015)),RUST);ADD(cylz(c,.04,.05),IRON);
    ADD(cyl(p-vec3(-.74,-.74,.58),.09,.13)-.012,WOOD);ADD(cyl(p-vec3(-.74,-.68,.58),.102,.012),IRON);ADD(cyl(p-vec3(-.74,-.80,.58),.102,.012),IRON);ADD(stack(p-vec3(-.52,.62,-.15),.055,.26),IRON);
    pane(p,vec2(-.66,-.34),vec2(.085,.11),.45,h);pane(p,vec2(.44,-.34),vec2(.085,.11),.45,h);pane(p,vec2(.68,-.34),vec2(.075,.11),.45,h);pane(p,vec2(0.,.18),vec2(.13,.08),.44,h);ADD(base(p,.96,.74),STONE);return h;}
  if(k==2){ // лавка: ложный фасад, полосатый навес, бочки
    ADD(box(p-vec3(0,-.36,-.05),vec3(.70,.54,.42),.01),PLANK);ADD(box(p-vec3(0,.02,.40),vec3(.76,.62,.03),.01),PLANK);ADD(box(p-vec3(0,.66,.41),vec3(.82,.045,.06),.01),WOOD);ADD(box(p-vec3(0,.36,.45),vec3(.54,.13,.02),.01),WOOD);ADD(box(p-vec3(0,.36,.462),vec3(.49,.09,.014),.004),STRIPE+20);
    vec3 r=p-vec3(0,-.10,.62);r.yz=rot(-.48)*r.yz;ADD(box(r,vec3(.74,.014,.25),.004),STRIPE);for(float s=-1.;s<2.;s+=2.)ADD(box(p-vec3(.70*s,-.55,.80),vec3(.022,.36,.022),.004),WOOD);
    ADD(box(p-vec3(0,-.55,.45),vec3(.12,.33,.02),.005),WOOD);pane(p,vec2(-.42,-.48),vec2(.20,.17),.44,h);pane(p,vec2(.42,-.48),vec2(.20,.17),.44,h);
    ADD(cyl(p-vec3(-.90,-.74,.40),.10,.14)-.012,WOOD);ADD(cyl(p-vec3(-.90,-.66,.40),.115,.012),IRON);ADD(cyl(p-vec3(-.90,-.82,.40),.115,.012),IRON);ADD(box(p-vec3(.92,-.78,.42),vec3(.12,.11,.12),.01),PLANK);ADD(box(p-vec3(.90,-.58,.42),vec3(.09,.08,.10),.01),PLANK);ADD(base(p,1.04,.88),STONE);return h;}
  if(k==3){ // вокзал: кирпич, часы, платформа под навесом
    ADD(box(p-vec3(-.10,-.44,0),vec3(.62,.46,.40),.01),BRICK);vec3 g=p+vec3(.10,0,0);ADD(gable(g,.64,.02,.36,.39),BRICK);ADD(pitch(g,.68,.02,.38,.48),ROOF);ADD(cylz(p-vec3(-.10,.14,.42),.135,.03)-.012,BRASS);ADD(cylz(p-vec3(-.10,.14,.455),.115,.01),DIAL);ADD(bar(p,vec2(-.10,.14),vec2(-.10,.22),.47,.010,.006),DARK);ADD(bar(p,vec2(-.10,.14),vec2(-.04,.12),.47,.010,.006),DARK);
    vec3 r=p-vec3(.0,-.12,.60);r.yz=rot(-.14)*r.yz;ADD(box(r,vec3(1.04,.020,.30),.005),ROOF);for(float i=-1.5;i<2.;i++){ADD(box(p-vec3(i*.62,-.53,.80),vec3(.026,.38,.026),.005),IRON);ADD(bar(p,vec2(i*.62-.12,-.18),vec2(i*.62,-.32),.80,.014,.012),IRON);}
    ADD(box(p-vec3(0,-.88,.55),vec3(1.06,.05,.40),.01),STONE);ADD(box(p-vec3(-.10,-.55,.41),vec3(.11,.29,.02),.005),WOOD);pane(p,vec2(-.46,-.46),vec2(.11,.14),.41,h);pane(p,vec2(.26,-.46),vec2(.11,.14),.41,h);ADD(box(p-vec3(.78,-.74,.30),vec3(.16,.10,.12),.01),PLANK);return h;}
  if(k==4){ // кузница: камень, открытый горн, наковальня
    ADD(box(p-vec3(0,-.46,-.05),vec3(.78,.44,.40),.03)+.012*f3(p*8.,3),STONE);h.x=max(h.x,-box(p-vec3(-.12,-.56,.30),vec3(.36,.36,.34),.08));ADD(box(p-vec3(-.12,-.56,-.02),vec3(.34,.34,.02),0.),DARK);ADD(gable(p,.80,-.04,.36,.38),STONE);ADD(pitch(p,.84,-.04,.38,.48),ROOF);
    ADD(stack(p-vec3(.52,.46,-.10),.16,.46),STONE);ADD(box(p-vec3(.52,.93,-.10),vec3(.15,.035,.15),.01),IRON);ADD(box(p-vec3(-.12,-.76,.10),vec3(.22,.12,.10),.02),STONE);ADD((length((p-vec3(-.12,-.62,.12))/vec3(.15,.07,.08))-1.)*.05,FLAME);
    ADD(cyl(p-vec3(-.12,-.80,.52),.09,.09),WOOD);ADD(box(p-vec3(-.12,-.64,.52),vec3(.15,.045,.06),.015),IRON);ADD(box(p-vec3(-.12,-.71,.52),vec3(.07,.035,.045),.01),IRON);pane(p,vec2(.52,-.46),vec2(.11,.12),.36,h);pane(p,vec2(-.62,-.46),vec2(.075,.11),.36,h);ADD(base(p,.94,.70),STONE);return h;}
  if(k==5){ // водонапорная башня
    for(float s=-1.;s<2.;s+=2.){ADD(bar(p-vec3(0,0,.24),vec2(.50*s,-.92),vec2(.34*s,.12),0.,.035,.035),IRON);ADD(bar(p+vec3(0,0,.24),vec2(.46*s,-.92),vec2(.32*s,.12),0.,.03,.03),IRON);ADD(bar(p-vec3(0,0,.25),vec2(-.47*s,-.74),vec2(.42*s,-.32),0.,.014,.014),IRON);ADD(bar(p-vec3(0,0,.25),vec2(-.41*s,-.30),vec2(.36*s,.08),0.,.014,.014),IRON);}
    ADD(box(p-vec3(0,-.31,.24),vec3(.42,.022,.022),.004),IRON);ADD(cyl(p-vec3(0,.14,0),.52,.022),PLANK);ADD(cyl(p-vec3(0,.48,0),.45,.32)-.01,PLANK);for(float i=0.;i<4.;i++)ADD(cyl(p-vec3(0,.23+.17*i,0),.466,.014),IRON);
    float c=length(p.xz)-.54*clamp((1.12-p.y)/.30,0.,1.);ADD(max(c,abs(p.y-.96)-.15)*.6,ROOF);ADD(cyl(p-vec3(0,-.30,0),.045,.44),IRON);ADD(box(p-vec3(0,-.72,.05),vec3(.24,.20,.20),.01),PLANK);ADD(box(p-vec3(0,-.50,.05),vec3(.29,.025,.26),.005),ROOF);pane(p,vec2(0.,-.70),vec2(.075,.075),.26,h);
    for(float s=-1.;s<2.;s+=2.)ADD(box(p-vec3(.34+.045*s,-.18,.40),vec3(.010,.72,.010),0.),RUST);ADD(box(vec3(p.x-.34,rep(p.y,.11),p.z-.40),vec3(.05,.009,.009),0.)+max(0.,abs(p.y+.18)-.70),RUST);ADD(base(p,.62,.46),STONE);return h;}
  if(k==6){ // банк: камень, колонны, фронтон, железная дверь
    ADD(box(p-vec3(0,-.36,-.05),vec3(.72,.54,.40),.01),STONE);ADD(box(p-vec3(0,.20,.02),vec3(.80,.05,.52),.01),STONE);ADD(gable(p,.78,.24,.28,.46),STONE);ADD(pitch(p,.82,.24,.30,.50),STONE);ADD(cylz(p-vec3(0,.34,.47),.085,.02),BRASS);
    for(float s=-1.;s<2.;s+=2.){ADD(cyl(p-vec3(.36*s,-.34,.46),.075-.012*p.y,.46),STONE);ADD(box(p-vec3(.36*s,.12,.46),vec3(.11,.035,.11),.01),STONE);ADD(box(p-vec3(.36*s,-.80,.46),vec3(.11,.035,.11),.01),STONE);}
    ADD(box(p-vec3(0,-.52,.36),vec3(.16,.32,.03),.01),IRON);vec2 q=abs(p.xy-vec2(0,-.52))-vec2(.11,.24);ADD(length(vec3(q,p.z-.40))-.022,BRASS);ADD(tor(p-vec3(0,-.52,.40),.05,.012),BRASS);pane(p,vec2(-.56,-.36),vec2(.075,.16),.36,h);pane(p,vec2(.56,-.36),vec2(.075,.16),.36,h);
    for(float i=0.;i<3.;i++)ADD(box(p-vec3(0,-.93+.035*i,.60-.07*i),vec3(.80-.08*i,.025,.20),.005),STONE);return h;}
  if(k==7){ // школа: белёные доски, башенка с колоколом, широкие ступени
    ADD(box(p-vec3(0,-.46,0),vec3(.84,.44,.42),.01),WHITE);ADD(gable(p,.86,-.02,.36,.41),WHITE);ADD(pitch(p,.90,-.02,.38,.50),ROOF);ADD(box(p-vec3(0,.46,.12),vec3(.16,.22,.16),.01),WHITE);h.x=max(h.x,-box(p-vec3(0,.54,.12),vec3(.10,.11,.3),.03));ADD(box(vec3(abs(p.x)-.14,p.y-.54,abs(p.z-.12)-.14),vec3(.02,.13,.02),0.),WHITE);
    ADD((length((p-vec3(0,.53,.12))/vec3(.07,.075,.07))-1.)*.06,BRASS);float c=max(abs(p.x),abs(p.z-.12))-.23*clamp((1.00-p.y)/.32,0.,1.);ADD(max(c,abs(p.y-.84)-.16)*.6,ROOF);ADD(box(p-vec3(0,-.56,.43),vec3(.13,.32,.02),.005),WOOD);
    pane(p,vec2(-.62,-.42),vec2(.085,.15),.43,h);pane(p,vec2(-.34,-.42),vec2(.085,.15),.43,h);pane(p,vec2(.34,-.42),vec2(.085,.15),.43,h);pane(p,vec2(.62,-.42),vec2(.085,.15),.43,h);pane(p,vec2(0.,.08),vec2(.10,.08),.42,h);for(float i=0.;i<3.;i++)ADD(box(p-vec3(0,-.92+.04*i,.66-.08*i),vec3(.32-.03*i,.025,.18),.005),STONE);ADD(base(p,.92,.50),STONE);return h;}
  if(k==8){ // музей: тёмный кирпич, арочные окна, медная крыша
    ADD(box(p-vec3(0,-.36,0),vec3(.84,.54,.42),.01),BRICK);ADD(box(p-vec3(0,.21,.02),vec3(.90,.045,.48),.01),STONE);vec3 r=p-vec3(0,.42,0);float d=box(r,vec3(.84-.32*clamp((p.y-.24)/.38,0.,1.),.19,.42),.01)*.75;ADD(d,COPPER);ADD(box(p-vec3(0,.63,0),vec3(.50,.022,.20),.005),COPPER);
    ADD(box(p-vec3(0,.02,.44),vec3(.26,.30,.06),.01),BRICK);ADD(gable(p-vec3(0,0,.44),.30,.32,.16,.08),STONE);ADD(box(p-vec3(0,-.58,.50),vec3(.13,.32,.02),.005),WOOD);ADD(max(length(p.xy-vec2(0,-.26))-.13,abs(p.z-.50)-.02),WOOD);
    for(float s=-1.;s<2.;s+=2.)for(float i=0.;i<2.;i++){vec2 c=vec2((.40+.27*i)*s,-.38);pane(p,c,vec2(.08,.20),.43,h);ADD(max(abs(length(p.xy-c-vec2(0,.20))-.105)-.022,max(abs(p.z-.45)-.02,c.y+.20-p.y)),STONE);}
    pane(p,vec2(0.,.08),vec2(.10,.10),.51,h);for(float i=0.;i<4.;i++)ADD(box(p-vec3(0,-.93+.035*i,.74-.07*i),vec3(.40-.03*i,.022,.18),.005),STONE);ADD(base(p,.92,.50),STONE);return h;}
  if(k==9){ // электростанция: цех, три трубы, баки
    ADD(box(p-vec3(-.12,-.52,0),vec3(.78,.40,.42),.01),BRICK);vec3 g=vec3(rep(p.x+.12,.52),p.yz);if(abs(p.x+.12)<.80)ADD(gable(g,.27,-.13,.16,.40),BRICK);if(abs(p.x+.12)<.86)ADD(pitch(g,.27,-.13,.17,.46),ROOF);
    for(float i=0.;i<3.;i++){vec3 c=p-vec3(-.62+.42*i,.36,-.22);ADD(stack(c,.095,.66),BRICK);ADD(cyl(c-vec3(0,.65,0),.085,.03)-.006,IRON);ADD(cyl(c-vec3(0,.30,0),.092,.012),IRON);ADD(cyl(c-vec3(0,.0,0),.10,.012),IRON);}
    ADD(cyl(p-vec3(.84,-.62,.10),.17,.28)-.01,IRON);ADD((length((p-vec3(.84,-.34,.10))/vec3(.18,.09,.18))-1.)*.09,IRON);ADD(cylx(p-vec3(.66,-.36,.32),.035,.22),RUST);ADD(cyl(p-vec3(.48,-.52,.44),.035,.18),RUST);
    ADD(box(p-vec3(-.12,-.62,.43),vec3(.17,.28,.02),.005),RUST);for(float i=0.;i<4.;i++)if(i!=1.5)pane(p,vec2(-.76+.21*i+step(1.5,i)*.44,-.46),vec2(.065,.17),.43,h);ADD(base(p-vec3(.05,0,0),1.06,.52),STONE);return h;}
  // Большой копёр: стальные фермы, два колеса, машинное здание.
  for(float s=-1.;s<2.;s+=2.){for(float z=-1.;z<2.;z+=2.)ADD(bar(p-vec3(0,0,.24*z),vec2(.56*s,-1.52),vec2(.24*s,1.02),0.,.045,.04),IRON);
    for(float i=0.;i<5.;i++){float a=mix(.54,.25,i/5.),b=mix(.54,.25,(i+1.)/5.),y=-1.46+.49*i;ADD(bar(p-vec3(0,0,.26),vec2(-a*s,y),vec2(b*s,y+.49),0.,.018,.016),IRON);}}
  float lev=floor((p.y+1.46)/.49+.5);lev=clamp(lev,0.,5.);ADD(box(p-vec3(0,-1.46+.49*lev,.26),vec3(mix(.55,.25,lev/5.),.026,.026),.004),IRON);
  ADD(box(p-vec3(0,1.03,0),vec3(.62,.03,.40),.01),IRON);ADD(box(p-vec3(0,1.17,.38),vec3(.62,.010,.010),0.),IRON);{float x=repn(p.x,.155,4.);ADD(box(vec3(x,p.y-1.10,p.z-.38),vec3(.010,.08,.010),0.),IRON);}
  for(float s=-1.;s<2.;s+=2.){vec3 c=p-vec3(.28*s,1.34,.10*s);float R0=length(c.xy);ADD(max(abs(R0-.27)-.028,abs(c.z)-.04)-.004,RUST);float a=rep(atan(c.y,c.x),PI/5.);ADD(max(abs(R0*sin(a))-.012,max(R0-.27,abs(c.z)-.016)),RUST);ADD(cylz(c,.05,.09),IRON);ADD(length(p-vec3(.58*s,1.09,.36))-.045,FLAME);ADD(length(p-vec3(.47*s,-.50,.30))-.035,FLAME);}
  ADD(bar(p,vec2(-.55,1.02),vec2(0.,1.74),-.10,.024,.03),IRON);ADD(bar(p,vec2(.55,1.02),vec2(0.,1.74),-.10,.024,.03),IRON);ADD(box(p-vec3(0,-1.20,.10),vec3(.40,.30,.30),.01),BRICK);ADD(box(p-vec3(0,-.88,.10),vec3(.45,.028,.36),.006),ROOF);ADD(box(p-vec3(0,-1.28,.41),vec3(.10,.22,.02),.005),RUST);
  pane(p,vec2(-.26,-1.16),vec2(.07,.10),.41,h);pane(p,vec2(.26,-1.16),vec2(.07,.10),.41,h);ADD(box(p-vec3(0,-1.52,.05),vec3(.72,.05,.46),.01),STONE);
  return h;}
// Мелочи города: фонарь, бочки, брёвна, забор, акация, тополь.
#define LEAF 58
// Паровозик с открытым вагоном, едет влево.
vec2 wheel(vec3 c,float R0,vec2 h){float r=length(c.xy);ADD(max(abs(r-R0+.035)-.035,abs(c.z)-.05),IRON);ADD(max(r-R0-.03,abs(c.z+.06)-.015),IRON);ADD(cylz(c,.055,.07)-.01,BRASS);
  float a=rep(atan(c.y,c.x),PI/4.);ADD(max(abs(r*sin(a))-.016,max(r-R0+.02,abs(c.z)-.02)),RUST);return h;}
vec2 train(vec3 p){vec2 h=vec2(9.,0.);
  ADD(cyl((p-vec3(-1.25,.05,0)).yxz,.36,.80)-.02,IRON);ADD(cyl((p-vec3(-2.08,.05,0)).yxz,.30,.03)-.015,RUST);
  for(float i=0.;i<4.;i++)ADD(cyl((p-vec3(-1.92+.42*i,.05,0)).yxz,.388,.012)-.008,BRASS);
  ADD((cyl(p-vec3(-1.80,.58,0),.09+.07*smoothstep(.55,.86,p.y),.27))*.8,IRON);ADD(cyl(p-vec3(-1.80,.84,0),.165,.02)-.01,BRASS);
  ADD(length(p-vec3(-1.28,.40,0))-.18,BRASS);ADD(cyl(p-vec3(-.82,.48,0),.05,.12)-.01,BRASS);
  ADD(box(p-vec3(-2.10,.46,.0),vec3(.07,.09,.09),.015),IRON);ADD(length(p-vec3(-2.17,.46,.03))-.065,FLAME);
  float o=box(p-vec3(-.12,.18,0),vec3(.36,.56,.46),.02);ADD(max(o,-box(p-vec3(-.12,.40,.45),vec3(.20,.19,.25),.03)),RUST);ADD(box(p-vec3(-.12,.40,.24),vec3(.22,.21,.01),0.),FLAME);
  ADD(box(p-vec3(-.12,.40,.44),vec3(.012,.19,.012),0.),IRON);ADD(box(p-vec3(-.10,.79,0),vec3(.47,.035,.55),.02),IRON);
  ADD(box(p-vec3(-1.02,-.42,0),vec3(1.16,.07,.34),.02),IRON);ADD(box(p-vec3(-1.02,-.33,.36),vec3(1.10,.015,.12),.005),BRASS);
  vec3 q=p-vec3(-2.22,-.66,0);q.xy=rot(-.5)*q.xy;ADD(box(q,vec3(.05,.20,.34),.02),RUST);
  h=wheel(p-vec3(-1.18,-.66,.42),.27,h);h=wheel(p-vec3(-.56,-.66,.42),.27,h);h=wheel(p-vec3(.04,-.66,.42),.27,h);h=wheel(p-vec3(-1.78,-.76,.40),.17,h);
  ADD(box(p-vec3(-.56,-.74,.51),vec3(.66,.025,.02),.008),BRASS);ADD(cyl((p-vec3(-1.72,-.48,.44)).yxz,.11,.17)-.02,IRON);
  ADD(box(p-vec3(.36,-.46,0),vec3(.16,.035,.08),.01),IRON);
  vec3 w=p-vec3(1.34,-.10,0);ADD(max(box(w,vec3(.92,.32,.46),.02),-box(w-vec3(0,.12,0),vec3(.86,.34,.40),.01)),PLANK);
  for(float i=-1.;i<2.;i++)ADD(box(w-vec3(i*.80,0,.47),vec3(.035,.33,.02),.006),IRON);ADD(box(w-vec3(0,.31,.46),vec3(.94,.03,.03),.01),IRON);
  ADD(box(p-vec3(1.34,-.48,0),vec3(.98,.06,.32),.02),IRON);h=wheel(p-vec3(.78,-.74,.42),.19,h);h=wheel(p-vec3(1.90,-.74,.42),.19,h);
  return h;}
vec2 prop(vec3 p,int k){vec2 h=vec2(9.,0.);
  if(k==0){ADD(cyl(p-vec3(0,-.20,0),.030,.74),IRON);ADD(cyl(p-vec3(0,-.90,0),.09,.05)-.02,IRON);ADD(cyl(p-vec3(0,.56,0),.05,.025)-.01,IRON);ADD(cyl(p-vec3(0,.72,0),mix(.08,.13,clamp((p.y-.60)/.24,0.,1.)),.12),FLAME);ADD(max(length(p.xz)-.19*clamp((1.02-p.y)/.16,0.,1.),abs(p.y-.93)-.08)*.6,IRON);ADD(box(vec3(abs(p.x)-.11,p.y-.72,p.z-.06),vec3(.010,.13,.010),0.),IRON);return h;}
  if(k==1){for(float i=0.;i<2.;i++){vec3 c=p-vec3(-.52+.50*i,-.50,.10-.2*i);float r=.24-.10*c.y*c.y;ADD((length(c.xz)-r)*.8+max(0.,abs(c.y)-.32),WOOD);ADD(cyl(c-vec3(0,.18,0),.243,.018),IRON);ADD(cyl(c+vec3(0,.18,0),.243,.018),IRON);}ADD(box(p-vec3(.52,-.58,.05),vec3(.27,.25,.25),.015),PLANK);ADD(box(p-vec3(.46,-.12,.0),vec3(.20,.18,.18),.015),PLANK);return h;}
  if(k==2){for(float r=0.;r<3.;r++)for(float i=0.;i<4.-r;i++){vec3 c=p-vec3((i-(3.-r)*.5)*.40,-.62+.34*r,0);ADD(cylz(c,.19,.42)-.008,WOOD);ADD(cylz(c-vec3(0,0,.42),.165,.012),PLANK);}return h;}
  if(k==3){for(float i=-3.;i<4.;i++)ADD(box(p-vec3(i*.30,-.10+.03*sin(i*4.),0),vec3(.10,.44,.022),.01),PLANK);ADD(box(p-vec3(0,.10,-.05),vec3(1.05,.045,.022),.005),WOOD);ADD(box(p-vec3(0,-.30,-.05),vec3(1.05,.045,.022),.005),WOOD);return h;}
  if(k==4){ADD(cyl(p-vec3(0,-.70,0),.06,.26),WOOD);float d=9.;for(float i=0.;i<9.;i++){float a=i*2.4;d=min(d,length(p-vec3(cos(a)*.38,.06+.24*sin(i*1.7),sin(a)*.25))-.34);}ADD((d+.16*(f3(p*6.,4)-.5)+.05*(f3(p*22.,2)-.5))*.6,LEAF);return h;}
  if(k==6)return train(p);
  ADD(cyl(p-vec3(0,-.90,0),.030,.10),WOOD);float w=.19*sqrt(max(0.,1.-pow(abs(p.y+.05)/1.0,2.4)))+.005;ADD((length(p.xz)-w+.10*(f3(p*vec3(9.,4.,9.),4)-.5)+.05*(f3(p*26.,2)-.5))*.55+max(0.,abs(p.y+.05)-.97),LEAF);return h;}
// Находки: вещи шахтёров, древности, окаменелости, самоцветы — по шесть.
#define BONE 51
#define AMBER 52
#define CLAY 53
#define GEM 54
// Гранёный столбик с острым концом: b — основание, a — наклон, r — толщина, l — длина.
float cry(vec3 p,vec3 b,float a,float r,float l){vec3 q=p-b;q.xy=rot(a)*q.xy;float u=max(abs(q.x)*.866+abs(q.z)*.5,abs(q.z));return max(max(u-r,-q.y),(u*1.15+q.y-l)*.66);}
float bed(vec3 p,float s){return max(box(p,vec3(.86,.80,.16),.12)+.16*(f3(p*2.3+s,3)-.5),-9.)*.7;}
vec2 find(vec3 p,int k){vec2 h=vec2(9.,0.);
  if(k==0){vec3 c=p+vec3(0,.16,0);ADD(cylz(c,.68,.12)-.04,BRASS);h.x=max(h.x,-cylz(c-vec3(0,0,.17),.58,.07));ADD(cylz(c-vec3(0,0,.08),.59,.02),DIAL);
    ADD(bar(c,vec2(0,0),vec2(-.22,.26),.13,.030,.015),DARK);ADD(bar(c,vec2(0,0),vec2(.10,-.42),.13,.022,.015),DARK);ADD(cylz(c-vec3(0,0,.12),.05,.04),BRASS);
    for(float i=0.;i<12.;i++){vec2 d=vec2(cos(i*.5236),sin(i*.5236));ADD(bar(c,d*.44,d*.53,.10,.018,.012),DARK);}
    ADD(cyl(p-vec3(0,.60,0),.09,.07)-.02,BRASS);ADD(tor(p-vec3(0,.80,0),.15,.035),BRASS);return h;}
  if(k==1){vec3 q=p;q.xy=rot(.34)*q.xy;h=lantern(q*1.0);if(int(h.y+.5)==GLASS)h=vec2(max(h.x,-(length(q-vec3(.10,.10,.22))-.22)),float(PANE));return h;}
  if(k==2){vec3 q=p+vec3(0,.12,0);float o=(length(q/vec3(.80,.74,.78))-1.)*.70;ADD(max(o,-q.y-.02),RUST);ADD(cyl(q-vec3(0,-.02,.06),.98,.018)-.022,RUST);ADD(max(abs(q.x)-.05,max(o-.05,-q.y))*.8,IRON);
    ADD(cylz(q-vec3(0,.28,.76),.20,.10)-.03,BRASS);ADD(cylz(q-vec3(0,.28,.86),.14,.04),PANE);ADD(box(q-vec3(0,.05,.80),vec3(.12,.08,.04),.02),IRON);return h;}
  if(k==3){vec3 q=p+vec3(.14,0,0);float o=cyl(q,.56,.66)-.03;ADD(max(o,-(cyl(q-vec3(0,.2,0),.50,.70))),21);ADD(tor(q-vec3(0,.66,0),0.,.0)+9.,21);
    ADD(cyl(q-vec3(0,.66,0),.585,.02)-.015,21);h.x=max(h.x,-cyl(q-vec3(0,.6,0),.50,.4));ADD(cyl(q-vec3(0,-.60,0),.585,.03)-.012,RUST);ADD(cyl(q-vec3(0,.30,0),.565,.012)-.012,RUST);
    ADD(max(length(vec2(length((q.xy-vec2(.60,.02))/vec2(.8,1.))-.34,q.z*.6))-.05,.52-q.x),21);return h;}
  if(k==4){vec3 q=p;q.xy=rot(-.55)*q.xy;ADD(tor(q-vec3(0,.62,0),.26,.075),RUST);ADD(cyl(q-vec3(0,-.24,0),.065,.60)-.02,RUST);ADD(cyl(q-vec3(0,.30,0),.11,.03)-.02,RUST);ADD(cyl(q-vec3(0,.20,0),.09,.02)-.015,RUST);
    ADD(box(q-vec3(.20,-.70,0),vec3(.17,.065,.05),.015),RUST);ADD(box(q-vec3(.16,-.48,0),vec3(.13,.055,.05),.015),RUST);ADD(box(q-vec3(.30,-.60,0),vec3(.05,.12,.05),.015),RUST);return h;}
  if(k==5){vec3 q=p+vec3(0,.28,0);ADD(box(q,vec3(.86,.38,.50),.03),WOOD);vec3 l=q-vec3(0,.40,0);ADD(max(cylx(l,.50,.86)-.01,-l.y),WOOD);
    float x=min(abs(abs(q.x)-.56),abs(abs(q.x)-.82));ADD(max(x-.06,min(box(q,vec3(.9,.40,.525),.02),max(cylx(l,.53,.9),-l.y))),IRON);ADD(max(abs(q.y-.38)-.045,box(q-vec3(0,.38,0),vec3(.89,.1,.54),.02)),IRON);
    ADD(box(q-vec3(0,.26,.54),vec3(.14,.17,.05),.03),BRASS);ADD(cylz(q-vec3(0,.28,.60),.035,.03),DARK);ADD(box(q-vec3(0,.21,.60),vec3(.014,.06,.03),.003),DARK);return h;}
  if(k==6){for(float i=0.;i<11.;i++)ADD(box(p-vec3(-.55+.11*i,-.48,0),vec3(.030,.42,.05),.02),24);ADD(box(p-vec3(0,.02,0),vec3(.64,.11,.08),.03),24);
    for(float i=0.;i<7.;i++)ADD(length(p-vec3(-.51+.17*i,.02,.08))-.045,24);ADD(box(p-vec3(0,.17,0),vec3(.62,.03,.06),.02),24);
    for(float s=-1.;s<2.;s+=2.){vec3 q=vec3(p.x*s-.30,p.y-.42,p.z);ADD((length(q/vec3(.26,.13,.10))-1.)*.10,24);ADD(seg(q,vec3(.20,.04,0),vec3(.27,.25,0),.055),24);ADD((length((q-vec3(.34,.30,0))/vec3(.12,.06,.06))-1.)*.06,24);
      ADD(seg(q,vec3(.18,-.05,.02),vec3(.22,-.24,.02),.03),24);ADD(seg(q,vec3(-.16,-.05,.02),vec3(-.20,-.24,.02),.03),24);ADD(seg(q,vec3(-.24,.05,0),vec3(-.27,-.12,0),.022),24);}return h;}
  if(k==7){vec3 c=p-vec3(0,.28,0);ADD(cylz(c,.60,.05)-.03,BRASS);h.x=max(h.x,-cylz(c-vec3(0,0,.10),.51,.05));ADD(tor(c-vec3(0,0,.05),.34,.022),BRASS);ADD(length(c/vec3(1,1,.6)-vec3(0,0,.06))-.10,BRASS);
    for(float i=0.;i<8.;i++){vec2 d=vec2(cos(i*.785),sin(i*.785));ADD(length(c-vec3(d*.43,.05))-.035,BRASS);}ADD(box(p-vec3(0,-.60,0),vec3(.085,.34,.05),.03),BRASS);ADD(cylz(p-vec3(0,-.92,0),.14,.05)-.02,BRASS);return h;}
  if(k==8){float y=p.y;float r=mix(.10,.52,smoothstep(-.98,-.10,y))*mix(1.,.33,smoothstep(.08,.48,y))+.12*smoothstep(.78,.92,y)-.02*smoothstep(.02,.0,abs(y+.02));
    ADD(max(length(p.xz)-r,abs(y)-.94)*.62,CLAY);h.x=max(h.x,-cyl(p-vec3(0,.9,0),.15,.2));for(float s=-1.;s<2.;s+=2.){vec3 q=vec3(p.x*s,p.yz);ADD(seg(q,vec3(.16,.72,0),vec3(.40,.66,0),.045),CLAY);ADD(seg(q,vec3(.40,.66,0),vec3(.42,.20,0),.045),CLAY);}return h;}
  if(k==9){vec3 q=p;q.x*=1.+.03*sin(p.y*5.);ADD(cylz(q,.80,.06)-.03+.02*f3(p*4.,2),23);h.x=max(h.x,-cylz(q-vec3(0,0,.12),.68,.05));ADD((length((q-vec3(.02,.06,.05))/vec3(.30,.38,.10))-1.)*.10,23);ADD((length((q-vec3(-.26,.0,.05))/vec3(.12,.08,.07))-1.)*.07,23);
    ADD((length((q-vec3(.10,-.40,.05))/vec3(.34,.18,.07))-1.)*.07,23);for(float i=0.;i<18.;i++){float a=i*.349;ADD(length(q-vec3(cos(a)*.60,sin(a)*.60,.07))-.028,23);}return h;}
  if(k==10){float w=p.y>.0?.40*(1.-p.y/.95):.40*(1.+p.y/.42);ADD(max((abs(p.x)-w)*.75+abs(p.z)*1.5,abs(p.z)-.16)*.6,BRASS);ADD(cyl(p-vec3(0,-.10,0),mix(.10,.03,clamp(p.y+.1,0.,1.)),.80)*.8,BRASS);ADD(cyl(p-vec3(0,-.66,0),.13,.24)-.015,BRASS);
    for(float s=-1.;s<2.;s+=2.)ADD(bar(p,vec2(.30*s,.02),vec2(.40*s,-.40),0.,.045,.04),BRASS);return h;}
  if(k==11){float d=box(p-vec3(0,-.28,0),vec3(.40-.06*p.y,.70,.24),.16);ADD((d+.03*(f3(p*5.,3)-.5))*.8,STONE);ADD((length((p-vec3(0,.62,0))/vec3(.30,.36,.28))-1.)*.27,STONE);ADD(cyl(p-vec3(0,.84,0),.27,.05)-.05,STONE);
    ADD(seg(p,vec3(-.38,.14,.10),vec3(-.34,-.34,.22),.085),STONE);ADD(seg(p,vec3(.38,.14,.10),vec3(.34,-.34,.22),.085),STONE);ADD(seg(p,vec3(-.32,-.36,.24),vec3(-.05,-.40,.28),.07),STONE);ADD(seg(p,vec3(.32,-.36,.24),vec3(.05,-.40,.28),.07),STONE);
    ADD(box(p-vec3(0,-.42,.30),vec3(.11,.13,.05),.03),STONE);ADD(box(p-vec3(0,.60,.28),vec3(.035,.10,.04),.02),STONE);for(float s=-1.;s<2.;s+=2.)h.x=max(h.x,-(length(p-vec3(.11*s,.68,.29))-.045));h.x=max(h.x,-box(p-vec3(0,.44,.30),vec3(.08,.018,.05),.0));return h;}
  if(k==12){vec3 q=p;q.xy=rot(.5)*q.xy;float r=length(q.xy),a=atan(q.y,q.x);float d=9.;for(float n=0.;n<4.;n++){float e=n+a/6.2832-.5;if(e<0.)continue;float R0=.70*pow(.46,e);d=min(d,(length(vec2(r-R0,q.z))-R0*.42+.030*R0*sin(a*30.)*step(.10,R0))*.7);}ADD(d,BONE);return h;}
  if(k==13){ADD(bed(p+vec3(0,0,.22),3.),STONE);float y=p.y;vec3 q=p;float w=.44*sqrt(max(.02,1.-y*y/.62));float lobe=.045*smoothstep(.12,.17,abs(q.x));float seg2=.030*abs(sin(y*21.))*step(y,.30);
    ADD((length(vec3(q.x/w*.44,max(abs(y)-.40,0.),q.z*1.9))-.42+lobe+seg2)*.45,BONE);ADD((length((q-vec3(0,.46,.02))/vec3(.50,.28,.20))-1.)*.18,BONE);for(float s=-1.;s<2.;s+=2.)ADD((length((q-vec3(.24*s,.48,.17))/vec3(.09,.12,.09))-1.)*.09,DARK);return h;}
  if(k==14){ADD(bed(p*vec3(.95,1.35,1.)+vec3(0,0,.12),7.)*.75,STONE);vec3 q=p-vec3(0,0,.06);ADD(seg(q,vec3(-.40,.0,0),vec3(.52,.02,0),.035),BONE);ADD((length((q-vec3(-.52,.01,0))/vec3(.20,.17,.08))-1.)*.08,BONE);h.x=max(h.x,-(length(q-vec3(-.56,.05,.09))-.05));
    for(float i=0.;i<9.;i++){float x=-.30+.085*i,l=.30-.022*i;ADD(seg(q,vec3(x,.01,0),vec3(x+.09,l,-.01),.018),BONE);ADD(seg(q,vec3(x,.01,0),vec3(x+.09,-l,-.01),.018),BONE);}
    ADD(bar(q,vec2(.52,.02),vec2(.74,.26),0.,.035,.03),BONE);ADD(bar(q,vec2(.52,.02),vec2(.74,-.22),0.,.035,.03),BONE);return h;}
  if(k==15){vec3 q=p;q.x+=.34*q.y*q.y-.16;float t=clamp((q.y+.86)/1.75,0.,1.);ADD((length(q.xz*vec2(1.,1.25))-mix(.36,.02,pow(t,1.25)))*.62+max(0.,abs(q.y)-.88),BONE);ADD(rock((p-vec3(-.02,-.70,0))*vec3(.9,1.25,1.),.42,4.),STONE);return h;}
  if(k==16){ADD(bed(p*vec3(1.2,.95,1.)+vec3(0,0,.12),12.)*.8,STONE);vec3 q=p-vec3(.0,0,.045);q.x+=.14*q.y*q.y;ADD(seg(q,vec3(0,-.74,0),vec3(0,.72,0),.024),DARK);
    for(float i=0.;i<13.;i++){float y=-.56+.10*i,l=.40*(1.-abs(y+.10)*.95);for(float s=-1.;s<2.;s+=2.)ADD((length((vec3(rot(-.55*s)*(q.xy-vec2(0,y)),q.z)-vec3(l*.5*s,0,0))/vec3(l*.52,.036,.03))-1.)*.03,DARK);}return h;}
  if(k==17){float d=(length((p-vec3(0,-.02,0))/vec3(.72,.80,.46))-1.)*.44+.05*(f3(p*2.2,2)-.5);ADD(d*.8,AMBER);return h;}
  float s=float(k-18);ADD(rock((p-vec3(0,-.52,-.05))*vec3(.82,1.25,1.),.62,s*3.),STONE);
  if(k==23){vec3 q=p-vec3(0,.16,.06);q.xy=rot(.16)*q.xy;vec3 a=abs(q);ADD((max(a.x*.90+a.z*.42,a.z*.90+a.x*.42)*.86+a.y*.62-.40)*.8,GEM);return h;}
  if(k==20){ADD(cry(p,vec3(-.06,-.46,.05),.05,.30,1.42),GEM);ADD(cry(p,vec3(.34,-.42,.10),-.42,.17,.82),GEM);ADD(cry(p,vec3(-.40,-.42,.10),.50,.14,.72),GEM);return h;}
  float w=.20+.05*mod(s,2.);ADD(cry(p,vec3(.0,-.46,.05),.06-.05*s,w,1.36),GEM);ADD(cry(p,vec3(.24,-.44,.12),-.46,w*.78,1.02),GEM);ADD(cry(p,vec3(-.26,-.44,.10),.48,w*.82,1.08),GEM);ADD(cry(p,vec3(.42,-.42,.0),-.95,w*.55,.74),GEM);ADD(cry(p,vec3(-.44,-.42,.02),.98,w*.55,.70),GEM);ADD(cry(p,vec3(.08,-.42,.28),-.10,w*.6,.72),GEM);
  return h;}
vec2 scene(vec3 p){if(K>=100)return find(p,K-100);if(K>=90)return prop(p,K-90);if(K>=70)return town(p,K-70);if(K==60)return girder(p);if(K>=40)return icon(p,K-40);if(K>=30)return ui(p,K-30);if(K>=20)return ingot(p,K-20);
  if(K==0)return lantern(p);if(K==1)return support(p);if(K==2)return cart(p);if(K==3)return mould(p);if(K==4)return spout(p);if(K==5)return lift(p);
  if(K==6)return beam(p);if(K==7)return rails(p);if(K==8)return chain(p);if(K==9)return headframe(p);if(K==10)return smelter(p);if(K==11)return house(p);if(K==12)return man(p);if(K==14)return gate(p,false);if(K==15)return gate(p,true);if(K==16)return splitter(p);if(K==17)return dynamite(p);if(K==18)return detonator(p);if(K==19)return chute(p);return hatch(p);}

struct Mat{vec3 c;float gloss,power,bump,glow;};
float height(vec3 p,int m){
  if(m==WOOD||m==PLANK){bool up=K==1||K==9?abs(p.y)<(K==1?.68:9.)&&(K!=1||abs(p.x)>.6):false;vec3 q=up?p.yxz:p;if(m==PLANK)q=p.yxz;return f3(q*vec3(3.,42.,42.),4)*.012+f3(q*vec3(1.2,9.,9.),3)*.016;}
  if(m==BRICK){vec2 b=vec2(p.x+p.z,p.y)*vec2(11.,24.);b.x+=.5*mod(floor(b.y),2.);vec2 f=abs(fract(b)-.5);float j=smoothstep(.5,.40,f.x)*smoothstep(.5,.34,f.y);return j*.012+f3(p*30.,3)*.010;}
  if(m==ROOF)return .010*sin(p.x*62.)+f3(p*20.,3)*.008;
  if(m==STONE)return f3(p*9.,4)*.05;if(m==CLOTH||m==SHIRT)return f3(p*vec3(7.,4.,7.),3)*.05;if(m==HAIR)return f3(p*vec3(38.,9.,38.),3)*.04;
  if(m==IRON&&K>=30&&K<40)return f3(p*9.,4)*.007+f3(p*60.,2)*.0016;
  if(m==IRON||m==RUST)return f3(p*16.,4)*.018+f3(p*60.,2)*.004;return f3(p*22.,2)*.003;}
Mat look(vec3 p,int m){
  float a=f3(p*6.,4),b=f3(p*28.,3);Mat r=Mat(vec3(.3),.1,12.,1.,0.);
  if(m==WOOD){bool up=(K==1&&abs(p.x)>.6&&p.y<.68)||K==9;vec3 q=up?p.yxz:p;float g=f3(q*vec3(2.5,34.,34.),4);r.c=mix(vec3(.060,.037,.022),vec3(.235,.150,.088),smoothstep(.25,.75,g))*(.65+.7*a);r.gloss=.10;}
  else if(m==PLANK){float s=floor(p.x*13.),e=abs(fract(p.x*13.)-.5);float g=f3(vec3(p.x*40.,p.y*3.+s*7.,s),4);r.c=mix(vec3(.075,.056,.042),vec3(.21,.160,.118),g)*(.7+.6*r1(ivec3(int(s),3,4)))*mix(.25,1.,smoothstep(.5,.44,e));}
  else if(m==IRON){float u=smoothstep(.52,.68,a*.7+b*.35);r.c=mix(vec3(.060,.058,.060),vec3(.105,.050,.027),u);r.gloss=mix(.55,.12,u);r.power=22.;if(K>=30&&K<40)r.c*=.42;}
  else if(m==RUST){float u=smoothstep(.40,.62,a*.7+b*.35);r.c=mix(vec3(.070,.052,.042),vec3(.155,.068,.034),u);r.gloss=mix(.40,.10,u);r.power=18.;}
  else if(m==BRASS){r.c=mix(vec3(.27,.17,.055),vec3(.09,.060,.030),smoothstep(.45,.7,a));r.gloss=.9;r.power=34.;}
  else if(m==GLASS){r.c=vec3(.55,.36,.14);r.gloss=1.;r.power=60.;}
  else if(m==FLAME){r.c=K==14?vec3(1.,.16,.05):vec3(1.,.72,.34);r.glow=K==14?.75:1.6;}
  else if(m==BRICK){vec2 k=vec2(p.x+p.z,p.y)*vec2(11.,24.);k.x+=.5*mod(floor(k.y),2.);float t=r1(ivec3(floor(k),9));vec2 f=abs(fract(k)-.5);float j=smoothstep(.5,.42,f.x)*smoothstep(.5,.36,f.y);r.c=mix(vec3(.080,.070,.063),mix(vec3(.115,.050,.035),vec3(.215,.100,.066),t),j)*(.55+.8*a);r.c*=mix(1.,.45,smoothstep(.1,.9,p.y));}
  else if(m==ROOF){r.c=mix(vec3(.080,.085,.092),vec3(.120,.066,.042),smoothstep(.45,.66,a));r.gloss=.25;}
  else if(m==STONE)r.c=mix(vec3(.13,.125,.12),vec3(.30,.285,.265),a)*(.7+.5*b);
  else if(m==PANE){r.c=vec3(.10,.16,.20);r.gloss=.6;}
  else if(m==DARK){r.c=vec3(.030,.024,.021);r.gloss=.15;}
  else if(m==SKIN)r.c=vec3(.46,.27,.18)*(.85+.25*a);
  else if(m==CLOTH)r.c=vec3(.085,.100,.145)*(.6+.8*b);
  else if(m==SHIRT){float k=smoothstep(.42,.5,abs(fract(p.x*9.)-.5))*.5+smoothstep(.42,.5,abs(fract(p.y*9.)-.5))*.5;r.c=mix(vec3(.22,.052,.038),vec3(.07,.030,.035),k)*(.7+.6*b);}
  else if(m==HAIR)r.c=vec3(.34,.32,.30)*(.6+.8*b);
  else if(m==YELLOW){float w=smoothstep(.52,.64,a*.65+b*.4);r.c=mix(vec3(.36,.225,.040),vec3(.10,.060,.036),w);r.gloss=.4;}
  else if(m==RED){float w=smoothstep(.56,.70,a*.65+b*.4);r.c=mix(vec3(.150,.017,.011),vec3(.045,.030,.026),w);r.gloss=.40;r.power=20.;}
  else if(m==DIAL)r.c=vec3(.62,.55,.42)*(.8+.3*a);
  else if(m==21){r.c=mix(vec3(.105,.100,.100),vec3(.17,.105,.070),smoothstep(.5,.7,a));r.gloss=.7;}
  else if(m==22){r.c=mix(vec3(.62,.26,.115),vec3(.30,.105,.05),smoothstep(.4,.75,a));r.gloss=1.;r.power=28.;}
  else if(m==23){r.c=vec3(.40,.42,.45)*(.8+.4*b);r.gloss=1.2;r.power=36.;}
  else if(m==24){r.c=mix(vec3(.82,.54,.11),vec3(.50,.28,.05),smoothstep(.4,.75,a));r.gloss=1.3;r.power=34.;}
  else if(m==WHITE){float e=abs(fract(p.y*15.)-.5);r.c=mix(vec3(.30,.28,.25),vec3(.46,.44,.40),f3(vec3(p.x*5.,p.y*40.,p.z*5.),4))*(.8+.35*a)*mix(.35,1.,smoothstep(.5,.42,e));}
  else if(m==COPPER){r.c=mix(vec3(.085,.20,.155),vec3(.13,.11,.065),smoothstep(.48,.7,a))*(.7+.5*b);r.gloss=.35;}
  else if(m==STRIPE){r.c=mix(vec3(.42,.38,.31),vec3(.28,.045,.03),step(.5,fract(p.x*5.2)))*(.75+.4*b);}
  else if(m==STRIPE+20)r.c=vec3(.26,.20,.12)*(.8+.4*a);
  else if(m==LEAF){r.c=mix(vec3(.018,.030,.012),vec3(.085,.110,.036),f3(p*18.,4))*(.6+.8*b);}
  else if(m==BONE){r.c=mix(vec3(.24,.165,.10),vec3(.62,.50,.35),a)*(.7+.5*b);r.gloss=.35;r.power=16.;}
  else if(m==CLAY){r.c=mix(vec3(.34,.145,.070),vec3(.52,.27,.15),a)*(.75+.4*b);float z=smoothstep(.03,.02,abs(p.y+.02))+smoothstep(.02,.012,abs(abs(p.y+.02)-.07));r.c=mix(r.c,vec3(.06,.035,.03),clamp(z,0.,1.)*.85);r.gloss=.2;}
  else if(m==AMBER){float d=length(p.xy/vec2(.72,.80));vec2 q=p.xy-vec2(.05,.02);float fly=min(length(q/vec2(.10,.17)),length((q-vec2(0,.21))/vec2(.08,.07)));for(float i=-1.;i<2.;i++)for(float s=-1.;s<2.;s+=2.)fly=min(fly,length(vec2(abs(q.y-.05-.07*i-abs(q.x)*.5*i)*30.,max(0.,abs(q.x-.13*s)-.12)*30.)));float wing=length((q-vec2(.13*sign(q.x),-.10))/vec2(.09,.20));
    r.c=mix(vec3(1.,.52,.10),vec3(.52,.17,.02),smoothstep(.2,1.,d))*(.7+.5*a);r.c=mix(r.c,vec3(.75,.42,.14),.6*smoothstep(1.,.8,wing));r.c=mix(r.c,vec3(.035,.018,.010),smoothstep(1.1,.8,fly));r.gloss=1.5;r.power=60.;r.glow=.35;}
  else if(m==GEM){vec3 g=K==118?vec3(.85,.03,.07):K==119?vec3(.04,.12,.85):K==120?vec3(.02,.60,.20):K==121?vec3(.42,.10,.75):K==122?vec3(.95,.52,.08):vec3(.34,.46,.60);r.c=g*(.45+.9*f3(p*vec3(5.,2.2,5.),3));r.gloss=2.2;r.power=46.;r.glow=.30+.5*smoothstep(-.5,.6,p.y);}
  else if(m==CLOTH+30)r.c=vec3(.23,.165,.100)*(.6+.8*b);
  return r;}
// Небо Донбасса: закат слева, облака, терриконы в дымке, степь, лесополосы и тополя.
// Террикон: конус с чуть скруглённой вершиной. Левый склон положе — по нему когда-то поднимали породу. x — вершина, y — её высота, z — крутизна.
float tip(vec2 q,vec3 c){float d=q.x-c.x;d=d<0.?d*.86:d*1.06;return c.y-(sqrt(d*d+.00022)-.0148)*c.z;}
vec3 spoil(vec3 col,vec2 q,vec3 c,float seed,float foot,float haze,vec3 mist){
  float rough=(f3(vec3(q*vec2(26.,26.),seed),4)-.5)*.013;float top=tip(q,c)+rough;if(q.y>top||q.y<foot-.05)return col;
  float down=c.y-q.y+.004;float a=(q.x-c.x)*c.z/down;a+=(f3(vec3(q*9.,seed+2.),4)-.5)*.22*smoothstep(0.,.12,down);
  // Промоины расходятся от вершины веером, книзу их больше. Поверх — зерно осыпи.
  float g=f3(vec3(a*2.6+seed,down*3.4,seed),5),g2=f3(vec3(a*8.+seed,down*9.,seed+4.),5),grit=f3(vec3(q*230.,seed),4);float cut=smoothstep(.34,.62,g*.6+g2*.4);
  float light=clamp(.43-.70*a+(g2-.5)*1.25+(cut-.5)*.45+(grit-.5)*.55,0.,1.)*exp(-q.x*.55);
  float burnt=smoothstep(.42,.60,f3(vec3(a*1.7+seed,down*7.,seed),5)*.6+f3(vec3(q*vec2(6.,9.)+seed,seed),5)*.4);
  vec3 shale=mix(vec3(.030,.028,.033),vec3(.105,.038,.022),burnt);
  vec3 lit=mix(vec3(.185,.125,.095),vec3(.40,.155,.075),burnt);
  vec3 r=mix(shale*(.55+.6*cut),lit*(.6+.5*cut),light*light*1.15)*(.80+.40*grit);
  // Внизу старые склоны зарастают.
  float green=smoothstep(.17,.02,q.y-foot+.10*(g2-.5))*smoothstep(.40,.56,f3(vec3(q*70.,seed),3)+.06);r=mix(r,vec3(.030,.034,.024)+vec3(.09,.05,.02)*light,green*.75);
  return mix(r,mist,clamp(haze+.40*smoothstep(.16,-.02,q.y-foot),0.,1.));}
vec3 heaven(vec2 q){
  float t=clamp((q.y-.50)/1.0,0.,1.);
  vec3 c=mix(vec3(.60,.27,.085),vec3(.30,.22,.18),smoothstep(0.,.20,t));c=mix(c,vec3(.070,.085,.125),smoothstep(.10,.55,t));c=mix(c,vec3(.018,.026,.052),smoothstep(.45,1.,t));
  float d=length((q-vec2(.12,.60))*vec2(1.,1.6));c+=vec3(1.,.48,.13)*(exp(-d*d*16.)*.75+exp(-d*2.4)*.16);
  float st=r1(ivec3(floor(q*420.),5));c+=vec3(.8,.85,1.)*step(.9985,st)*smoothstep(.45,.9,t)*.8;
  vec2 k=vec2(q.x*2.1+.3*q.y,q.y*6.2);float w=f3(vec3(k*.8,9.),3);k+=w*.7;float n=f3(vec3(k,1.),6),m=f3(vec3(k+vec2(-.16,-.24),1.),6);
  float cov=smoothstep(.50,.70,n)*smoothstep(.0,.12,t);float lit=clamp((n-m)*4.5+.30,0.,1.)*exp(-d*.85);
  c=mix(c,mix(vec3(.040,.045,.062),vec3(1.05,.47,.16),lit)*(1.-.55*t),cov*.88);
  vec3 mist=vec3(.34,.21,.13)*exp(-q.x*1.1)+vec3(.060,.075,.100);
  // Дальние отвалы почти растворились, ближние — тёмные и рыжие от перегоревшей породы.
  c=spoil(c,q,vec3(.47,.575,.62),2.,.40,.70,mist);c=spoil(c,q,vec3(.56,.625,.72),5.,.40,.62,mist);c=spoil(c,q,vec3(.985,.60,.66),8.,.40,.62,mist);
  c=spoil(c,q,vec3(.335,.655,.74),11.,.37,.42,mist);c=spoil(c,q,vec3(.055,.72,.74),14.,.36,.26,mist);
  c=spoil(c,q,vec3(.93,.71,.70),21.,.34,.24,mist);c=spoil(c,q,vec3(.66,.825,.80),17.,.31,.07,mist);
  // Степь и лесополосы: круглые кроны, над ними редкие тополя.
  for(int i=0;i<4;i++){float z=float(i);float g=.385-.070*z+.030*(n3(vec3(q.x*2.2+z*7.,z,3.))-.5);float s=.015+.009*z;float dark=0.;
    for(int j=-3;j<=3;j++){float id=floor(q.x/s)+float(j);ivec2 k2=ivec2(int(id)+400,i);float r=r1(ivec3(k2,7)),x=(id+.5+.8*(r1(ivec3(k2,8))-.5))*s;float leaf=.75+.5*n3(vec3(q*(620.-90.*z),z));
      float gap=step(.30,n3(vec3(id*s*7.+z*5.,z,1.)));
      float poplar=step(.84,r1(ivec3(k2,9)));vec2 half2=poplar>.5?vec2(.0052+.0024*z,.031+.0125*z)*(.8+.4*r):vec2(s*.80,s*(.62+.55*r));
      vec2 e=(q-vec2(x,g+half2.y*(poplar>.5?.92:.45)))/half2;if(poplar>.5)e.x*=1.+.55*max(e.y,0.);dark=max(dark,gap*smoothstep(1.06,.94,length(e)/leaf));}
    if(q.y<g)dark=1.;vec3 haze=mist*vec3(.46,.44,.47);vec3 grass=mix(vec3(.018,.015,.012),haze,.62-.18*z);
    float edge=smoothstep(.0,.02,g-q.y);grass*=mix(1.,.80+.5*f3(vec3(q*vec2(40.,190.),z),4),edge);c=mix(c,grass,dark);c=mix(c,haze,.24*smoothstep(g+.03,g-.05,q.y)*(1.-.22*z));}
  return c;}
void main(){
  if(K==50){vec2 q=(gl_FragCoord.xy+S)/R.x;O=vec4(sqrt(clamp(heaven(q)*1.15,0.,1.)),1.);return;}
  vec2 uv=((gl_FragCoord.xy+S)/R*2.-1.)*vec2(R.x/R.y,1.)*ZOOM;
  vec3 ro=vec3(uv,3.),rd=normalize(vec3(uv.x*.02,uv.y*.02-.10,-1.));if(K==3||K==2||K==4||(K>=20&&K<30))rd=normalize(vec3(uv.x*.03,-.26,-1.));ro-=rd*0.;ro.y+=K==3||K==2||K==4||(K>=20&&K<30)?.78:.30;
  float t=0.;vec2 h;bool hit=false;
  for(int i=0;i<220;i++){h=scene(ro+rd*t);if(h.x<.0008){hit=true;break;}t+=h.x*.75;if(t>7.)break;}
  if(!hit){O=vec4(0);return;}
  vec3 p=ro+rd*t;int m=int(h.y+.5);
  if(WIN>.5){O=vec4(vec3(m==PANE?1.:0.),1.);return;}
  vec2 e=vec2(.0012,0);vec3 n=normalize(vec3(scene(p+e.xyy).x-scene(p-e.xyy).x,scene(p+e.yxy).x-scene(p-e.yxy).x,scene(p+e.yyx).x-scene(p-e.yyx).x));
  Mat k=look(p,m);vec2 b=vec2(.004,0);float h0=height(p,m);
  vec3 g=vec3(height(p+b.xyy,m)-h0,height(p+b.yxy,m)-h0,height(p+b.yyx,m)-h0)/b.x;n=normalize(n-(g-n*dot(g,n))*.75);
  vec3 L=normalize(vec3(-.60,.78,.72)),V=-rd,H=normalize(L+V);
  float ao=0.;for(int i=1;i<6;i++){float d=.035*float(i*i)*.55;ao+=max(0.,d-scene(p+n*d).x)/d;}ao=exp(-ao*.55);
  float sh=1.,s=.02;for(int i=0;i<40;i++){float d=scene(p+n*.004+L*s).x;sh=min(sh,14.*d/s);s+=clamp(d,.012,.15);if(sh<.01||s>2.2)break;}sh=clamp(sh,0.,1.);
  float d=max(0.,dot(n,L))*sh;
  vec3 col=k.c*(vec3(.27,.29,.34)*ao*(.7+.4*n.y)+vec3(1.55,1.30,.98)*d+vec3(.20,.24,.32)*max(0.,dot(n,normalize(vec3(.8,.1,.4))))*ao);
  col+=vec3(1.,.86,.66)*k.gloss*(pow(max(0.,dot(n,H)),k.power)*sh*.8+.10*pow(1.-max(0.,dot(n,V)),3.)*ao);
  col+=k.c*k.glow;
  if(m==GLASS){vec2 q=p.xy-vec2(0.,-.04);float f=exp(-dot(q*vec2(7.5,4.2),q*vec2(7.5,4.2)));float w=exp(-dot(q*vec2(2.8,2.2),q*vec2(2.8,2.2)));col=col*.35+vec3(1.,.50,.12)*w*.85+vec3(1.,.86,.52)*f*1.5;}
  O=vec4(sqrt(clamp(col*1.25,0.,1.)),1.);
}
