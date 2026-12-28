/**
 * Шейдеры шахты. Координаты — клетки мира, y вниз. Цвет считаем в линейном свете (текстура в квадрате), на экран — корень.
 * V — окно камеры: левый верхний угол и размер в клетках. N — размер поля в клетках, T — строка мира, с которой оно начинается.
 */

const HEAD = `
precision highp float;
uniform vec4 V;
uniform vec2 Z;
uniform vec2 N;
uniform float T;
uniform float time;
`;

const SPACE = `
uniform sampler2D field;
uniform sampler2D wide;
uniform sampler2D wallN;
// Справа от ствола участков уже нет, там сплошная порода: город шире шахты.
vec4 past(vec4 f,float x){return mix(f,vec4(1.,0.,0.,f.a),smoothstep(181.,183.,x));}
vec4 fieldAt(vec2 p){return past(texture2D(field,vec2(p.x,p.y-T)/N),p.x);}
vec4 wideAt(vec2 p){return past(texture2D(wide,vec2(p.x,p.y-T)/N),p.x);}
/** Общий для породы и материалов изгиб края: крупные сколы. */
vec2 bend(vec2 p){return (texture2D(wallN,p/23.,3.5).rg-.5)*4.4+(texture2D(wallN,p/61.+.37,3.).rg-.5)*3.;}
`;

const LIT = `
uniform sampler2D light;
uniform sampler2D aim;
uniform vec3 ambient;
uniform float normals;
struct Lit{vec3 e;vec3 d;float wall;};
Lit litAt(vec2 uv){
  vec4 a=texture2D(light,uv);vec2 d=texture2D(aim,uv).rg*2.-1.;
  Lit l;l.e=a.rgb*a.rgb*4.;l.wall=a.a;l.d=vec3(d,sqrt(max(.12,1.-dot(d,d))));return l;
}
/** Рассеянный свет и блик. */
vec3 shade(vec3 c,vec3 n,Lit l,vec3 e,float ao,float gloss,float power){
  vec3 d=normalize(l.d);
  float k=mix(.85,max(0.,dot(n,d)*1.12-.02),normals);
  float s=pow(max(0.,dot(n,normalize(d+vec3(0.,0.,1.)))),power)*gloss*normals;
  // Свет в лоб даёт не блик, а ровную засветку: гасим, иначе плоские стенки мутнеют.
  s*=smoothstep(.12,.62,length(l.d.xy));
  // Рассеянный свет шахты идёт сверху, поэтому и в темноте видны формы.
  vec3 amb=ambient*(.72+.5*max(0.,dot(n,vec3(-.25,-.62,.74))));
  return c*(amb*ao+e*k*1.55*mix(ao,1.,.55))+e*s*mix(ao,1.,.3);
}
`;

/** Клетки → сглаженное поле: R порода, G гранитные плиты и твёрдые пласты, B материал. Две точки на клетку. */
export const FIELD = `
precision highp float;
uniform sampler2D cells;
uniform vec2 N;
void main(){
  // Породу сглаживаем шире, чтобы на склонах не было лесенки из клеток, материал — уже, чтобы не терять тонкие струи.
  vec2 p=gl_FragCoord.xy*.5;vec2 s=vec2(0.);float m=0.;float w=0.;float u=0.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
    vec2 q=floor(p)+vec2(float(x),float(y))+.5;vec2 r=abs(q-p);
    vec2 d=max(vec2(0.),2.4-r);float k=d.x*d.y;vec2 e=max(vec2(0.),1.6-r);float t=e.x*e.y;
    float v=texture2D(cells,q/N).r*255.;
    s+=k*step(.5,v)*step(v,3.5)*vec2(1.,step(2.5,v));w+=k;m+=t*step(31.5,v);u+=t;
  }
  gl_FragColor=vec4(s/w,m/u,1.);
}`;

/** Широкое размытие поля: по нему темнеют углы и глубина. */
export const WIDE = `
precision highp float;
uniform sampler2D src;
uniform vec2 size;
uniform vec2 dir;
void main(){
  vec2 uv=gl_FragCoord.xy/size;vec4 s=vec4(0.);float w=0.;
  for(int i=-4;i<=4;i++){float k=exp(-float(i*i)/8.);s+=k*texture2D(src,uv+dir*float(i));w+=k;}
  gl_FragColor=s/w;
}`;

export const LIGHTS = 12;

/** Свет в малом разрешении. part 0 — цвет и доля для задней стены, part 1 — направление. */
export const LIGHT = `${HEAD}${SPACE}
uniform vec4 lamp[${LIGHTS}];
uniform vec4 tone[${LIGHTS}];
uniform vec3 beam;
uniform float part;
uniform float count;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 uv=gl_FragCoord.xy/Z;vec2 p=V.xy+vec2(uv.x,1.-uv.y)*V.zw;
  vec3 e=vec3(0.);vec3 b=vec3(0.);vec2 d=vec2(0.);float sum=0.;
  for(int i=0;i<${LIGHTS};i++){
    if(float(i)>=count)break;
    vec4 l=lamp[i];vec4 c=tone[i];vec2 to=l.xy-p;float r=length(to)/l.w;
    if(r>=1.)continue;
    float f=(1.-r*r);f=f*f/(1.+7.*r*r);
    // Фонарь светит вперёд, по ходу кирки, но и вокруг оставляет ореол.
    if(i==0){vec2 a=normalize(-to+1e-3);float cone=smoothstep(-.35,.95,dot(a,beam.xy));f*=mix(1.,.45+1.15*cone,beam.z*smoothstep(.06,.3,r));}
    // Тень на задней стене: луч к ней проходит плоскость разреза ближе к лампе.
    vec2 q=l.xy-to*l.z/(l.z+13.);
    float open=1.-smoothstep(.38,.72,fieldAt(q).r);
    open*=1.-.85*smoothstep(.62,.98,wideAt(mix(l.xy,p,.6)).r);
    vec3 g=c.rgb*f;
    // Лампы внутри пещеры на лицевую сторону породы почти не попадают.
    float face=mix(1.,mix(.28,1.,1.-smoothstep(.2,.7,wideAt(p).r)),c.a);
    e+=g*face;b+=g*open;
    float k=dot(g,vec3(.35,.5,.15));d+=normalize(vec3(to,l.z)).xy*k;sum+=k;
  }
  float n=(hash(gl_FragCoord.xy)-.5)/255.;
  if(part<.5)gl_FragColor=vec4(sqrt(min(e*.25,1.))+n,clamp(dot(b,vec3(1.))/max(1e-3,dot(e,vec3(1.)))*.5,0.,1.));
  else gl_FragColor=vec4(d/max(sum,1e-4)*.5+.5+n,0.,1.);
}`;

/** Порода, рваный край, боковые стенки хода и задняя стена. */
export const TERRAIN = `${HEAD}${SPACE}${LIT}
uniform sampler2D rockA;uniform sampler2D rockAN;
uniform sampler2D rockB;uniform sampler2D rockBN;
uniform sampler2D rockC;uniform sampler2D rockCN;
uniform sampler2D wall;
uniform vec2 sizeC;
/** Твёрдый камень: есть ли он в кадре и с какой строки он чёрный, а не серый. */
uniform vec2 hard;
/** 1 — глубже второй зоны: A теперь бурый камень, B — гранит. */
uniform float deep;
uniform vec2 sizeA;uniform vec2 sizeB;uniform vec2 sizeW;
/** Пласт бурого камня в глине: верхняя и нижняя строка. */
uniform vec2 layer;
/** Строка, где кончается порода и начинается небо. */
uniform float ground;
vec3 sq(vec3 c){return c*c;}
/** Насколько здесь брать сдвинутую копию текстуры: граница идёт по щелям, где рельеф ниже. */
float swap(float m,float a,float b){return smoothstep(.42,.58,m+(b-a)*.35);}
const vec2 MOVE=vec2(.37,.56);
void main(){
  vec2 uv=gl_FragCoord.xy/Z;vec2 p=V.xy+vec2(uv.x,1.-uv.y)*V.zw;
  float over=p.y-ground-(texture2D(wallN,vec2(p.x/61.,.31),3.).b-.5)*5.-(texture2D(wallN,vec2(p.x/13.,.73),2.).b-.5)*1.6;
  if(over<-1.){gl_FragColor=vec4(0.);return;}
  vec4 big=texture2D(wallN,p/vec2(310.,270.));
  vec4 big2=texture2D(wallN,p.yx/vec2(170.,210.)+.4);
  // Одинаковые камни через каждые 128 клеток заметны, поэтому пятнами кладём ту же текстуру со сдвигом.
  // Через один период волна меняет знак: на соседнем повторе всегда лежит другая копия.
  float wave=(big.b+big2.b)*5.;
  vec2 mm=.5+.5*sin(3.1416*vec2(p.x/sizeA.x+p.y/sizeA.y,p.x/sizeB.x+p.y/sizeB.y)+vec2(wave,wave+1.6));
  vec4 na=texture2D(rockAN,p/sizeA),nb=texture2D(rockBN,p/sizeB);
  float ma=0.,mb=0.;
  if(normals>.5){
    vec4 na2=texture2D(rockAN,p/sizeA+MOVE),nb2=texture2D(rockBN,p/sizeB+MOVE);
    ma=swap(mm.x,na.b,na2.b);mb=swap(mm.y,nb.b,nb2.b);na=mix(na,na2,ma);nb=mix(nb,nb2,mb);
  }
  // Породы переходят друг в друга языками: где выше рельеф, та и сверху.
  float z=clamp(min(p.y-layer.x,layer.y-p.y)/34.+.5+(big.b-.5)*1.5+(nb.b-na.b)*.55,0.,1.);z=smoothstep(.36,.64,z);
  vec4 nr=mix(na,nb,z);
  // Насколько порода вокруг — камень, а не глина.
  float stone=max(z,deep);
  vec2 w=bend(p);
  vec4 f=fieldAt(p+w);
  float edge=4.*f.r*(1.-f.r);
  // Плита гранита или твёрдый пласт: холодный камень с трещиной по границе. Киркой его не взять, это должно быть видно.
  float tough=0.;
  if(hard.x>.5){
    tough=smoothstep(.36,.60,f.g/max(.03,f.r)+(nr.b-.5)*.35);
    nr=mix(nr,texture2D(rockCN,p/sizeC),tough);
  }
  // Простой уровень обходится тем рельефом, что уже прочитан.
  float chip=nr.b;
  if(normals>.5)chip=mix(texture2D(rockAN,p/sizeA,2.6).b,texture2D(rockBN,p/sizeB,2.6).b,z);
  float s=f.r+(chip-.5)*.75*edge+(nr.b-.5)*.14*edge;
  Lit l=litAt(uv);
  vec3 ra=texture2D(rockA,p/sizeA).rgb,rb=texture2D(rockB,p/sizeB).rgb;
  if(normals>.5){ra=mix(ra,texture2D(rockA,p/sizeA+MOVE).rgb,ma);rb=mix(rb,texture2D(rockB,p/sizeB+MOVE).rgb,mb);}
  // Гранит светлый, а шахта на девятистах метрах должна оставаться тёмной.
  vec3 rock=sq(mix(ra,rb*mix(vec3(1.),vec3(.79,.77,.76),deep),z));
  // Крупные пятна сбивают повтор текстуры.
  float patches=.62+.42*big.b+.36*big2.b;
  rock*=patches*mix(vec3(1.05,.98,.92),vec3(.95,1.,1.04),big2.b);
  if(hard.x>.5){
    // В буром камне плита серая, а в граните твёрдый пласт почти чёрный и блестит: спутать их с породой нельзя.
    vec3 rc=sq(texture2D(rockC,p/sizeC).rgb)*mix(vec3(.86,.80,.74),vec3(.17,.18,.23),step(hard.y,p.y))*(.75+.5*big2.b);
    rock=mix(rock,rc,tough)*(1.-2.6*tough*(1.-tough));
  }
  vec4 gx=fieldAt(p+w+vec2(.8,0.))-fieldAt(p+w-vec2(.8,0.)),gy=fieldAt(p+w+vec2(0.,.8))-fieldAt(p+w-vec2(0.,.8));
  vec2 g=vec2(gx.r,gy.r);
  vec3 col;
  if(s>.5){
    vec2 t=(nr.rg*2.-1.)*.85;
    float rim=smoothstep(.98,.55,s);
    // Плита чуть выступает из породы: у неё скруглённая кромка.
    vec3 n=normalize(vec3(t*(1.+.5*tough)-g*rim*1.7-vec2(gx.g,gy.g)*1.5*hard.x*step(.9,f.r),.95));
    float fresh=smoothstep(.86,.54,s)*(.35+.9*nr.b);
    rock=mix(rock,rock*1.55+vec3(.035,.028,.022),fresh*.75);
    col=shade(rock,n,l,l.e,1.-.25*(1.-nr.b),.05+.10*nr.b*nr.b+.10*stone+.30*tough*nr.b,14.);
  }else{
    // Смотрим вглубь хода: камера в центре экрана, поэтому на краях видны боковые стенки.
    vec2 c=V.xy+V.zw*vec2(.5,.42);vec2 inward=(c-p)/vec2(90.,120.)*vec2(5.2,5.)+vec2(0.,-2.2);
    float hit=0.;vec2 q=p;
    for(int i=1;i<=6;i++){
      float k=float(i)/6.;vec2 o=p+w+inward*k;float v=fieldAt(o).r;v+=(chip-.5)*.7*4.*v*(1.-v);
      if(v>.5){hit=k-.08;q=o;break;}
    }
    float near=wideAt(p).r;
    if(hit>0.){
      vec2 g2=vec2(fieldAt(q+vec2(1.,0.)).r-fieldAt(q-vec2(1.,0.)).r,fieldAt(q+vec2(0.,1.)).r-fieldAt(q-vec2(0.,1.)).r);
      vec3 n=normalize(vec3(-normalize(g2+1e-4)+(nr.rg*2.-1.)*.9,.42));
      vec2 at=p*vec2(.8,1.)+inward*hit*3.;
      vec3 side=sq(deep>.5?mix(texture2D(rockA,at/sizeA+.21).rgb,texture2D(rockB,at/sizeB+.21).rgb,z):texture2D(rockB,at/sizeB+.21).rgb);side=mix(mix(side,rock,.55),side,stone)*mix(1.25,.5,hit);
      col=shade(side,n,l,l.e*mix(.95,.3+l.wall,hit),mix(.95,.42,hit),.10,12.);
    }else{
      vec2 b=p+inward*1.5;vec4 nw=texture2D(wallN,b/sizeW);
      vec3 back=sq(texture2D(wall,b/sizeW).rgb)*mix(vec3(.62,.50,.42),vec3(.52,.50,.50),stone)*mix(vec3(1.),vec3(.82,.95,1.12),z*deep)*(.7+.6*big2.b);
      vec3 n=normalize(vec3((nw.rg*2.-1.)*1.05,.9));
      float ao=mix(1.,.16,smoothstep(.12,.86,near+f.r*.35));
      col=shade(back,n,l,l.e*l.wall*2.*mix(ao,1.,.35),ao*.62,.08,18.);
    }
    // Тень верхнего края внутрь хода.
    float roof=fieldAt(p+w-vec2(.5,2.6)).r;
    col*=1.-.55*smoothstep(.25,.95,roof)*(1.-hit*.5);
  }
  // Кромка земли: дёрн, а по верху закатный отсвет.
  float turf=smoothstep(5.,1.5,over+(nr.b-.5)*5.);
  col=mix(col,col*vec3(.55,.62,.42)+vec3(.004,.007,.002),turf*.8);
  col+=vec3(.16,.085,.040)*smoothstep(1.1,.1,over)*(.4+nr.b);
  float lid=smoothstep(-.2,.2,over);
  gl_FragColor=vec4(sqrt(clamp(col,0.,1.))*lid,lid);
}`;

const QUAD = `
attribute vec2 a;
uniform vec4 V;
varying vec2 p;
void main(){p=a;vec2 c=(a-V.xy)/V.zw*2.-1.;gl_Position=vec4(c.x,-c.y,0.,1.);}`;
export const BLOCK_VERTEX = QUAD;

/** Раскалённый кусок: сам багровый, в щелях и по краям горит. */
const GLOWING = `
vec3 ember(float t){
  vec3 c=mix(vec3(.16,.012,.0),vec3(1.,.20,.015),smoothstep(.0,.4,t));
  c=mix(c,vec3(1.,.62,.10),smoothstep(.35,.75,t));return mix(c,vec3(1.,.95,.66),smoothstep(.78,1.1,t));
}
vec3 glowing(vec3 col,float hot,float high,vec2 at){
  float beat=.88+.12*sin(time*4.3+at.x*.37+at.y*.23);
  float t=hot*beat*(.14+1.05*pow(1.-high,1.7));
  return mix(col,col*.38+ember(t)*(.35+.9*t),smoothstep(.02,.35,hot));
}`;

/** Уголь остаётся чёрным и под самой лампой: яркий свет на нём сжимается и холодеет. Иначе он похож на песок. */
const SOOTY = `
vec3 sooty(vec3 c,float k){
  float y=dot(c,vec3(.3,.59,.11));
  return mix(c,mix(vec3(y),c,.42)*vec3(.9,.96,1.12)/(1.+y*7.5),k);
}
`;

/** Россыпь одного материала. Рисуется только по блокам, где он есть. */
export const PILE = `${HEAD}${SPACE}${LIT}${GLOWING}${SOOTY}
varying vec2 p;
uniform sampler2D cells;
uniform sampler2D pile;uniform sampler2D pileN;
uniform vec2 sizeP;
uniform float id;
uniform vec3 gloss;
uniform float gain;
uniform vec4 heat;
float cell(vec2 q){return texture2D(cells,(floor(vec2(q.x,q.y-T))+.5)/N).r*255.;}
float hash(vec2 q){return fract(sin(dot(q,vec2(41.31,289.17)))*43758.5453);}
void main(){
  vec4 n4=texture2D(pileN,p/sizeP);
  vec2 w=bend(p);
  vec4 f=fieldAt(p+w*step(.02,fieldAt(p).r));
  float m=f.b/max(.02,1.-f.r)+(n4.b-.5)*.5;
  // Край россыпи у породы режет порода, а не клетки.
  if(m<.5||f.r+(n4.b-.5)*1.6*f.r*(1.-f.r)>.58)discard;
  vec2 j=(n4.rg-.5)*2.6;
  float v=cell(p+j);if(v<31.5)v=cell(p+w);if(v<31.5)v=cell(p);
  for(int i=0;i<8;i++){if(v>31.5)break;float a=float(i)*.785;v=cell(p+vec2(cos(a),sin(a))*1.5);}
  if(abs(floor(v/32.)-id)>.1)discard;
  float s=mod(v,32.)/31.;
  vec3 c=texture2D(pile,p/sizeP).rgb;c*=c*(.78+.42*s)*gain;
  Lit l=litAt(gl_FragCoord.xy/Z);
  float ao=(.55+.45*smoothstep(.95,.35,f.r))*(.45+.75*n4.b);
  vec3 n=normalize(vec3((n4.rg*2.-1.)*1.05,.85));
  vec3 col=sooty(shade(c,n,l,l.e,ao*1.7,gloss.x*(.4+n4.b),gloss.y),step(id,1.5));
  // Искры на гранях: загораются и гаснут, когда свет проходит мимо.
  vec2 g=floor(p*2.6);float h=hash(g);
  float spark=step(1.-gloss.z,h)*pow(max(0.,dot(normalize(l.d),normalize(vec3(hash(g+7.)-.5,hash(g+3.)-.5,.55)))),30.)*smoothstep(.42,.08,length(fract(p*2.6)-.5));
  col+=spark*(l.e*2.2+ambient*.6);
  float hot=heat.x*smoothstep(heat.y,heat.z,p.y+(n4.b-.5)*9.);
  col=glowing(col,hot,n4.b,p);
  gl_FragColor=vec4(sqrt(clamp(col,0.,1.)),smoothstep(.5,.62,m));
}`;

/** Куски: одна пачка четырёхугольников из общего листа. */
export const PIECE_VERTEX = `
attribute vec2 a;attribute vec2 uv0;attribute vec4 spin;
uniform vec4 V;
varying vec2 uv;varying vec4 k;varying float py;
void main(){uv=uv0;k=spin;py=a.y;vec2 c=(a-V.xy)/V.zw*2.-1.;gl_Position=vec4(c.x,-c.y,0.,1.);}`;
export const PIECE = `${HEAD}${LIT}${GLOWING}${SOOTY}
varying vec2 uv;varying vec4 k;varying float py;
uniform sampler2D sheet;uniform sampler2D sheetN;
uniform float gloss;
uniform vec4 heat;
void main(){
  vec4 c=texture2D(sheet,uv,-.4);float under=texture2D(sheet,uv,3.4).a;
  // Тень гаснет до края своей ячейки листа, иначе вокруг круглого куска виден квадрат.
  vec2 e=fract(uv*8.)*2.-1.;
  float dark=smoothstep(.05,.75,under)*smoothstep(1.,.74,length(e))*.62*k.w;
  if(max(c.a,dark)<.03)discard;
  vec3 a=c.rgb/max(c.a,.02);a*=a*k.z;
  vec4 m=texture2D(sheetN,uv,1.);vec2 t=(m.rg*2.-1.)*.95;
  // Кусок повёрнут — поворачиваем и его рельеф.
  vec3 n=normalize(vec3(t.x*k.x-t.y*k.y,t.x*k.y+t.y*k.x,.8));
  Lit l=litAt(gl_FragCoord.xy/Z);
  // Уголь — верхний ряд листа.
  vec3 col=sooty(shade(a,n,l,l.e,1.6,gloss*(.35+m.b),22.),step(uv.y,.125));
  col=glowing(col,heat.x*smoothstep(heat.y,heat.z,py+(k.x-.8)*20.),m.b*c.a,uv*90.+py);
  gl_FragColor=vec4(sqrt(clamp(col,0.,1.))*c.a,c.a+(1.-c.a)*dark);
}`;

/** Предмет: бункер, печь, лампа, вагонетка. Освещается тем же светом. */
export const THING_VERTEX = `
attribute vec2 a;
uniform vec4 V;uniform vec4 box;uniform vec4 part;
varying vec2 uv;varying vec2 p;
void main(){p=box.xy+a*box.zw;uv=part.xy+a*part.zw;vec2 c=(p-V.xy)/V.zw*2.-1.;gl_Position=vec4(c.x,-c.y,0.,1.);}`;
export const THING = `${HEAD}${SPACE}${LIT}${GLOWING}
varying vec2 uv;varying vec2 p;
uniform sampler2D tex;uniform sampler2D texN;
uniform vec4 tint;
/** x — рельеф, y — блеск, z — 1 за породой, 2 вмурован в неё, 3 вмурован и надколот взрывом, w — сколько своего света у ярких мест; меньше нуля — огонь погас. */
uniform vec4 look;
uniform float flip;
uniform float heat;
/** 1 — картинка светится сама, как небо; 2 — это маска окон, светятся белые места. */
uniform float self;
void main(){
  vec4 c=texture2D(tex,uv);if(c.a<.01)discard;
  if(self>1.5){float o=c.r*tint.a;gl_FragColor=vec4(sqrt(clamp(tint.rgb*(.75+.5*uv.y),0.,1.))*o,o);return;}
  if(self>.5){vec3 q=c.rgb/c.a;gl_FragColor=vec4(sqrt(clamp(q*q*tint.rgb,0.,1.)),1.)*c.a*tint.a;return;}
  vec3 a=c.rgb/c.a;float hot=smoothstep(.10,.42,a.r-a.b)*smoothstep(.45,.85,a.r);
  a*=a*tint.rgb;if(look.w<0.)a*=1.+hot*look.w;
  vec4 m=texture2D(texN,uv);vec2 t=(m.rg*2.-1.)*look.x;t.x*=flip;
  vec3 n=normalize(vec3(t,.9));
  Lit l=litAt(gl_FragCoord.xy/Z);
  float cover=1.;float ao=1.15;vec3 e=l.e;
  // Валун вмурован: порода неровно находит на его край.
  if(look.z>1.5){
    float full=0.;for(int i=0;i<8;i++){float a=float(i)*.785;vec2 o=vec2(cos(a),sin(a));vec2 q=uv+o*.075;full+=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.)*texture2D(tex,q).a*.125;}
    float r=texture2D(wallN,p/33.,4.2).b*.6+texture2D(wallN,p/83.,3.).b*.4;
    cover=smoothstep(-.02,.04,full-.60-(r-.5)*1.25);ao*=mix(.35,1.,smoothstep(.55,1.,full));
    if(look.z>2.5)cover*=smoothstep(.42,.56,fieldAt(p+bend(p)).r);
  }
  else if(look.z>.5){vec2 q=p+bend(p);float r=fieldAt(q).r;cover=1.-smoothstep(.42,.5,r);ao=mix(.75,.2,smoothstep(.2,.85,wideAt(p).r));e*=.25+l.wall*1.3;}
  vec3 col=shade(a,n,l,e,ao,look.y*(.3+m.b),18.);
  col+=a*hot*max(0.,look.w)*(.85+.25*sin(time*9.+p.x*.9)*sin(time*6.3+p.x*.31));
  if(heat>0.)col=mix(col,ember(heat*(.8+.35*m.b)+.06*sin(time*4.+p.x)),smoothstep(0.,.45,heat));
  float o=c.a*tint.a*cover;
  gl_FragColor=vec4(sqrt(clamp(col,0.,1.))*o,o);
}`;

/** Частицы и сияние. Цвет уже умножен на прозрачность, поэтому одна пачка умеет и дым, и искры. */
export const FX_VERTEX = `
attribute vec2 a;attribute vec3 uv0;attribute vec4 color;
uniform vec4 V;
varying vec3 uv;varying vec4 c;
void main(){uv=uv0;c=color;vec2 q=(a-V.xy)/V.zw*2.-1.;gl_Position=vec4(q.x,-q.y,0.,1.);}`;
export const FX = `${HEAD}${LIT}
varying vec3 uv;varying vec4 c;
uniform sampler2D wallN;
void main(){
  float r=length(uv.xy);if(r>1.)discard;
  float a;vec3 col=c.rgb;
  if(uv.z>8.){
    // Пылинка: видна, только пока на неё падает свет.
    Lit l=litAt(gl_FragCoord.xy/Z);a=pow(1.-r,1.4);
    gl_FragColor=vec4(sqrt(clamp(l.e*c.rgb*a*smoothstep(.12,.9,l.e.r),0.,1.)),0.);
  }else if(uv.z<0.){
    // Клуб пыли: рыхлый край и свет фонаря внутри.
    float n=texture2D(wallN,uv.xy*.09-vec2(uv.z*.37,time*.006)).b*.7+texture2D(wallN,uv.xy*.21+vec2(uv.z*.7,0.)).b*.5;
    a=smoothstep(1.,.15,r)*smoothstep(.25,.95,n+.45*(1.-r));
    Lit l=litAt(gl_FragCoord.xy/Z);col=sqrt(clamp(col*(ambient*1.6+l.e*.9),0.,1.));
    gl_FragColor=vec4(col*a*c.a,a*c.a);
  }else{
    a=pow(1.-r,1.+uv.z);
    gl_FragColor=vec4(col*a,c.a*a);
  }
}`;

/** Расплав: струя, лужа в форме, стекающий жёлоб. Текучая рябь, ярче к середине. */
export const METAL = `${HEAD}${GLOWING}
varying vec2 uv;varying vec2 p;
uniform sampler2D wallN;
uniform vec4 flow;
uniform vec4 box;
void main(){
  vec2 q=vec2(p.x*.045,p.y*.03);
  float n=texture2D(wallN,q*vec2(1.,flow.x)-vec2(0.,time*flow.y)).b*.6+texture2D(wallN,q*vec2(2.3,flow.x*2.)-vec2(.3,time*flow.y*1.7)).b*.4;
  float x=abs(uv.x*2.-1.);
  // Струя — рваная по краям, лужа и слиток — прямоугольник со скруглёнными углами.
  vec2 k=abs(p-box.xy-box.zw*.5)-box.zw*.5+1.1;
  float pool=smoothstep(.25,-.25,length(max(k,0.))-1.1);
  float body=mix(1.-smoothstep(.70+.2*n,.86+.14*n,x),pool,flow.z);
  float slag=smoothstep(.42,.72,n);
  float edge=mix(x*x,1.-smoothstep(0.,1.6,-max(k.x,k.y)+1.1),flow.z);
  float t=flow.w*(1.05-.42*edge-.55*slag);
  vec3 c=ember(t);
  gl_FragColor=vec4(sqrt(c)*body,body);
}`;

/** Яркие места в малом разрешении. */
export const BRIGHT = `
precision highp float;
uniform sampler2D src;uniform vec2 size;uniform vec2 dir;
void main(){
  vec2 uv=gl_FragCoord.xy/size;vec3 c=vec3(0.);
  for(int y=0;y<2;y++)for(int x=0;x<2;x++){
    vec3 v=texture2D(src,uv+(vec2(float(x),float(y))*2.-1.)*dir).rgb;v*=v;
    float l=max(v.r,max(v.g,v.b));c+=v*smoothstep(.42,.95,l);
  }
  gl_FragColor=vec4(sqrt(c*.25),1.);
}`;

/** Сборка кадра: дрожание жара, свечение, дымка, затемнение углов, цвет. */
export const FINAL = `${HEAD}
uniform sampler2D src;uniform sampler2D glow;uniform sampler2D glow2;uniform sampler2D light;uniform sampler2D wallN;
uniform vec4 air;
uniform vec4 hot;
uniform vec4 screen;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  vec2 uv=(gl_FragCoord.xy-screen.zw)/screen.xy;
  vec2 p=V.xy+vec2(uv.x,1.-uv.y)*V.zw;
  vec2 o=uv;
  if(air.x>0.){
    float k=hot.w*smoothstep(hot.z,0.,abs(p.y-hot.y))*air.x;
    if(k>.002)o.x+=(sin(p.y*.55+time*6.1+sin(p.x*.21))+sin(p.y*.93+time*8.7+p.x*.13)*.6)*sin(p.x*.17+time*1.3+p.y*.05)*k*.00075;
  }
  vec3 c=texture2D(src,o).rgb;c*=c;
  if(air.y>0.){
    vec3 l=texture2D(light,o).rgb;l=l*l*4.;
    float n=texture2D(wallN,p/150.+vec2(time*.006,-time*.004)).b*texture2D(wallN,p/67.-vec2(time*.009,time*.003)).b;
    c+=l*(.004+.040*n)*air.y;
  }
  vec3 g=texture2D(glow,o).rgb,g2=texture2D(glow2,o).rgb;
  c+=(g*g*.55+g2*g2*.75)*air.z;
  // Мягкое плечо: яркое не выгорает в белое пятно.
  c=c*(1.+c*.28)/(1.+c*.62);c*=1.16;
  float m=dot(c,vec3(.3,.59,.11));
  c=mix(vec3(m),c,1.10);c=mix(c*vec3(.96,.99,1.06),c*vec3(1.05,1.,.93),smoothstep(.0,.22,m));
  vec2 e=(uv-.5)*vec2(1.,1.08);float v=smoothstep(.34,.86,length(e));
  c*=1.-air.w*v;
  c=sqrt(clamp(c,0.,1.));
  // Кривая контраста: глубокие тени и живые блики, как на образцах.
  c=mix(c,c*c*(3.-2.*c),.42);
  gl_FragColor=vec4(c+(hash(gl_FragCoord.xy+fract(time)*91.)-.5)*.018,1.);
}`;
