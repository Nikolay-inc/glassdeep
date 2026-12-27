/**
 * Порода, песок и небо. Клетки всего мира лежат в одной текстуре.
 * 1. field — сглаживает границы породы в текстуру по две точки на клетку. Это самая дорогая часть,
 *    поэтому пересчитываются только участки, где что-то сдвинулось.
 * 2. terrain — раскрашивает экран: порода, ходы, песок, печной жар, шахта, небо. Порода и небо берутся
 *    из картинок, а без них рисуются кодом: для этого есть два набора шейдерных функций.
 * 3. veil — ложится поверх спрайтов: темнота непройденной глубины и прилив.
 */

import { LAYOUTS, SECTIONS } from '../core/layouts';
import { DIG_BOTTOM, DIRT, H, W } from '../core/sand';
import { WORLD_H, type World } from '../core/world';
import type { Art } from './art';

export interface View {
  /** Левый верхний угол экрана в клетках мира и сколько клеток в одном пикселе. */
  left: number;
  top: number;
  cellsPerPixel: number;
  width: number;
  height: number;
}

export interface Veil {
  /** Ниже этой строки мира темно. */
  lock: number;
  /** Верх и низ участка с приливом и уровень воды в клетках мира, сила 0..1. */
  tide: [top: number, bottom: number, level: number, power: number];
}

const VERTEX = `
attribute vec2 a;
void main(){gl_Position=vec4(a,0.,1.);}`;

/** Точек сглаженного поля на клетку. */
const FIELD = 2;
const NOISE = 256;

const COMMON = `
precision highp float;
uniform vec4 V;
uniform float P;
uniform float T;
uniform sampler2D N;
float ns(vec2 p){return texture2D(N,(p+.5)/${NOISE}.).r;}
float surf(float x){return 13.+4.*sin(x*.035+.6)+2.*sin(x*.09);}
vec2 cell(){return V.xy+vec2(gl_FragCoord.x,V.w-gl_FragCoord.y)*V.z*P;}
`;

const CELLS = `
uniform sampler2D G;
float at(vec2 q){return floor(texture2D(G,(q+.5)/vec2(${W}.,${WORLD_H}.)).r*255.+.5);}
`;

/** Красный — плотность породы, зелёный — сколько в ней твёрдого пласта, синий — есть ли рядом песок. */
const SMOOTH = `
precision highp float;
${CELLS}
void main(){
  vec2 p=gl_FragCoord.xy/${FIELD}.,b=floor(p);
  float W=0.,D=0.,S=0.,A=0.;
  for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){
    vec2 q=b+vec2(x,y),d=q+.5-p;float w=exp(-dot(d,d)*.5),v=at(q);
    // За боковыми краями мира тоже грунт, иначе по краю шла бы светлая кромка.
    if(q.x<0.)v=q.y+.5>19.?2.:v;
    W+=w;
    if(v>.5&&v<2.5){D+=w;if(v<1.5)S+=w;}else if(v>15.5)A+=1.;
  }
  gl_FragColor=vec4(D/W,S/W,min(A,1.),1.);
}`;

/** Строки, между которыми тёплый песчаник сменяется глубокой породой. */
const DEEP_FROM = 480;
const DEEP_TO = 690;
/** Небо: ширина картинки равна ширине мира, горизонт стоит чуть выше гребня дюны. */
const HORIZON = -8;
const HORIZON_IN_PICTURE = 0.611;

/** Небо и море картинкой. За краями мира — отражение, которое уходит в ровный закат. */
const SKY_PICTURE = `
uniform sampler2D S;
uniform sampler2D E;
uniform float K;
vec3 sky(vec2 p){
  float v=clamp((p.y-(${HORIZON.toFixed(1)}))/K+${HORIZON_IN_PICTURE},0.,1.);
  float sea=smoothstep(0.,.03,v-${HORIZON_IN_PICTURE});
  p.x+=sea*(.5*sin(p.y*1.9+T*1.1)+.3*sin(p.y*3.1-T*1.7));
  float u=abs(mod(p.x/${W}.+1.,2.)-1.);
  vec3 c=texture2D(S,vec2(u,v)).rgb;
  float away=max(-p.x,p.x-${W}.);
  return away>0.?mix(c,texture2D(E,vec2(.5,v)).rgb,smoothstep(0.,60.,away)):c;
}`;

/** Запасное небо, нарисованное кодом. */
const SKY_DRAWN = `
vec3 sky(vec2 p){
  float t=clamp((p.y+110.)/118.,0.,1.);
  vec3 c=mix(vec3(.17,.13,.33),vec3(.50,.27,.45),smoothstep(0.,.55,t));
  c=mix(c,vec3(.96,.52,.42),smoothstep(.45,.85,t));c=mix(c,vec3(1.,.80,.54),smoothstep(.8,1.,t));
  c+=.5*step(.996,ns(floor(p*1.6)))*smoothstep(.55,.1,t)*(.6+.4*sin(T*2.+p.x));
  vec2 s=vec2(125.,-3.);float r=distance(p,s);
  c=mix(c,vec3(1.,.95,.80),smoothstep(11.2,10.,r));c+=vec3(.35,.18,.05)*exp(-r*.045);
  c=mix(c,c*1.09+.03,smoothstep(.55,.75,ns(vec2(p.x*.03+T*.01,p.y*.12)))*.6);
  if(p.y>1.){
    float w=ns(vec2(p.x*.12,p.y*1.4-T*.35));
    vec3 sea=mix(vec3(.20,.46,.53),vec3(.10,.31,.40),clamp((p.y-1.)/14.,0.,1.));
    sea+=vec3(.9,.6,.35)*smoothstep(.62,.8,w)*exp(-abs(p.x-s.x)*.05);
    c=mix(c,sea,smoothstep(1.,1.6,p.y));
  }
  return c;
}`;

/**
 * Порода картинкой. base — сама порода, cave — та же порода в глубине хода, hard — пласт, который не копается.
 * layer: 0 — тёплый песчаник, 1 — глубина.
 */
const ROCK_PICTURE = `
uniform sampler2D X;
uniform sampler2D Y;
uniform vec4 Z;
float layer;
vec3 base,cave,hard;
void rocks(vec2 p){
  float t=(p.y-${DEEP_FROM}.)/${DEEP_TO - DEEP_FROM}.;
  // Обе картинки нужны только в полосе перехода, выше и ниже хватает одной.
  vec3 a=vec3(0),b=a;
  if(t<1.)a=texture2D(X,p/Z.xy,-.5).rgb*mix(vec3(1.02,1.,1.),vec3(.97,.84,.86),clamp(p.y/${DEEP_FROM}.,0.,1.));
  if(t>0.)b=texture2D(Y,p/Z.zw,-.5).rgb*mix(vec3(1.12,1.04,1.10),vec3(.90,1.04,1.16),clamp((p.y-${DEEP_TO}.)/420.,0.,1.));
  layer=step(1.,t);
  // Глубокая порода проступает сначала в тёмных складках песчаника, поэтому ровной границы нет.
  if(t>0.&&t<1.)layer=smoothstep(.15,.85,t+((.60-dot(a,vec3(.3,.6,.1)))*.9+.10*(ns(p*.03)-.5))*(1.-abs(t*2.-1.)));
  // Крупные пятна света прячут повтор плитки.
  base=mix(a,b,layer)*(.94+.12*ns(p*.021));
  cave=base*mix(vec3(.27,.25,.38),vec3(.44,.42,.46),layer);
  hard=mix(base,vec3(dot(base,vec3(.34,.5,.16))),mix(.26,.34,layer))*mix(vec3(.80,.69,.68),vec3(.70,.70,.78),layer);
}`;

/** Запасная порода, нарисованная кодом: шесть опорных цветов через ${H} клеток. */
const ROCK_DRAWN = `
float layer;
vec3 base,cave,hard;
float k0,k1,k2,k3,k4;
vec3 deep(vec3 a,vec3 b,vec3 c,vec3 d,vec3 e,vec3 f){
  return mix(mix(mix(mix(mix(a,b,k0),c,k1),d,k2),e,k3),f,k4);
}
void rocks(vec2 p){
  float t=clamp(p.y/${H}.,0.,5.);
  k0=smoothstep(0.,1.,t);k1=smoothstep(1.,2.,t);k2=smoothstep(2.,3.,t);k3=smoothstep(3.,4.,t);k4=smoothstep(4.,5.,t);
  layer=smoothstep(2.,3.,t);
  float yy=p.y+5.*sin(p.x*.045+1.)+3.*ns(p*.05);
  base=mix(deep(vec3(.87,.55,.39),vec3(.80,.46,.36),vec3(.67,.38,.40),vec3(.51,.33,.45),vec3(.37,.32,.49),vec3(.27,.34,.46)),
           deep(vec3(.80,.46,.33),vec3(.71,.38,.31),vec3(.58,.31,.36),vec3(.43,.27,.40),vec3(.30,.26,.42),vec3(.21,.28,.39)),
           smoothstep(.35,.65,.5+.5*sin(yy*.33)))*(.93+.12*ns(p*1.3)+.05*ns(p*3.+91.));
  cave=mix(deep(vec3(.33,.18,.27),vec3(.30,.16,.27),vec3(.25,.14,.27),vec3(.19,.13,.27),vec3(.14,.12,.25),vec3(.10,.12,.22)),
           deep(vec3(.25,.13,.24),vec3(.22,.11,.23),vec3(.18,.10,.22),vec3(.13,.09,.21),vec3(.09,.08,.19),vec3(.06,.08,.16)),
           ns(p*.12))*(.92+.12*ns(p*.9));
  hard=deep(vec3(.55,.49,.62),vec3(.52,.46,.60),vec3(.50,.45,.58),vec3(.47,.45,.58),vec3(.45,.46,.57),vec3(.42,.46,.55))
      *(.80+.20*ns(p*.16+7.)+.10*ns(p*.7));
}`;

const terrainSource = (sky: string, rock: string): string => `${COMMON}${CELLS}
uniform sampler2D R;
uniform float F[${SECTIONS}];
uniform float O[${SECTIONS}];
${sky}
${rock}
vec3 field(vec2 p){
  if(p.x<0.||p.x>${W}.)return vec3(smoothstep(-1.5,1.5,p.y-surf(p.x)),0.,0.);
  return texture2D(R,p/vec2(${W}.,${WORLD_H}.)).rgb;
}
vec3 sandTint(float v){
  float c=floor(v/16.);
  return c<1.5?vec3(.93,.24,.23):c<2.5?vec3(.99,.76,.13):vec3(.20,.50,.98);
}
// Песок: клетки разложены в неровные зёрна. Место и оттенок зерна зависят от самой клетки, поэтому едут вместе с ней.
vec4 sand(vec2 p){
  vec2 b=floor(p),g=vec2(0);
  float A=0.,B=0.,near=9.,grain=0.;
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){
    vec2 q=b+vec2(x,y),d=q+.5-p;float z=exp(-dot(d,d)*2.2),v=at(q);
    B+=z;
    if(v>15.5){
      A+=z;g+=d*z;
      vec2 e=d+(vec2(fract(v*.618+q.y*.37),fract(v*.414+q.x*.29))-.5)*.75;
      float r=dot(e,e);if(r<near){near=r;grain=v;}
    }
  }
  if(A<=0.)return vec4(0);
  float s=mod(grain,16.)/15.;
  vec3 c=sandTint(grain)*(.74+.40*s)*(1.10-.55*min(near,.5))*(.86+.28*ns(p*5.3+grain*17.));
  // Верх насыпи ловит свет, низ уходит в тень.
  c*=1.+.42*clamp(g.y/A,-.4,.6);
  // Одно зерно из шестнадцати блестит, каждое в свой миг.
  if(s>.95){
    float blink=.45+.55*sin(T*2.3+b.x*1.7+b.y*2.9);
    c+=vec3(1.,.96,.86)*smoothstep(.13,.0,near)*(.25+.65*blink*blink);
  }
  // Порог низкий, чтобы струйка в одну клетку оставалась плотной и без ступенек.
  return vec4(c,smoothstep(.13,.32,A/B));
}
void main(){
  vec2 p=cell();
  vec3 f=field(p);
  float sf=surf(p.x),D=f.r,earth=smoothstep(.44,.56,D);
  vec3 c=vec3(0);
  rocks(p);
  if(earth<1.){
    if(p.y<sf+3.)c=sky(p);
    else{
      c=cave;
      // Жар печи: светит вверх в пещеру и чуть-чуть вниз, в открытый люк.
      float sec=floor(p.y/${H}.),l=p.y-sec*${H}.,fire=0.,below=0.;
      for(int i=0;i<${SECTIONS};i++){if(abs(float(i)-sec)<.5)fire=F[i];if(abs(float(i)+1.-sec)<.5)below=F[i]*O[i];}
      float fl=.9+.1*sin(T*5.+p.x*.1)+.08*sin(T*8.3);
      float heat=l>184.?pow((l-184.)/56.,2.8)*fire*.85*smoothstep(172.,164.,p.x):exp(-l*.13)*below*smoothstep(172.,164.,p.x);
      c=mix(c,(vec3(.80,.30,.08)+c*1.4)*fl,clamp(heat,0.,1.));
    }
    // Тень от верхнего левого края: узкая плотная и широкая мягкая.
    float shade=0.;
    if(p.y>sf+1.5)shade=.40*smoothstep(.2,.85,field(p+vec2(-1.3,-1.8)).r)+.34*smoothstep(.2,.9,field(p+vec2(-3.4,-4.6)).r);
    c*=1.-shade;
    // Шахта подъёмника: тот же ход, посередине канат.
    if(p.x>=169.&&p.x<=${W}.&&p.y>sf-1.){
      c*=1.-.35*smoothstep(${W}.-2.5,${W}.,p.x);
      float u=(p.x-175.)/.5,twist=.5+.5*sin((p.y+p.x*.8)*3.4);
      vec3 rope=mix(vec3(.55,.38,.20),vec3(.93,.76,.47),twist)*(1.05-.5*u*u);
      c=mix(c*(1.-.35*exp(-pow((p.x-175.9)*.9,2.))),rope,1.-smoothstep(.8,1.15,abs(u)));
    }
    if(f.b>.01){
      vec4 s=sand(p);
      c=mix(c,s.rgb*(1.-shade*.55),s.a);
    }
  }
  if(earth>0.){
    vec3 e=base;
    float st=f.g/max(D,.001);
    // Наклон нужен только у границ: внутри ровного грунта лишних чтений нет.
    vec3 gx=vec3(0),gy=vec3(0);
    if(D<.985||(st>.03&&st<.97)){gx=field(p+vec2(.6,0.))-f;gy=field(p+vec2(0.,.6))-f;}
    if(st>.03){
      e=mix(e,hard,smoothstep(.36,.64,st));
      vec2 s=vec2(gx.g,gy.g);
      if(length(s)>.004)e*=1.+smoothstep(.98,.5,st)*smoothstep(.1,.5,st)*.45*dot(-normalize(s),vec2(-.5,-.85));
    }
    vec2 n=vec2(gx.r,gy.r);
    if(length(n)>.003){
      // Кромка: снизу и справа от хода порода ловит свет, сверху и слева — закруглена в тень.
      n=-normalize(n);
      float lit=max(0.,dot(n,vec2(-.6,-.8))),dim=max(0.,dot(n,vec2(.6,.8)));
      e+=mix(vec3(.55,.42,.24),vec3(.34,.33,.50),layer)*(smoothstep(.90,.56,D)*.85+smoothstep(.99,.80,D)*.18)*lit;
      e*=1.-smoothstep(.97,.52,D)*.42*dim;
    }
    c=mix(c,e,earth);
  }
  gl_FragColor=vec4(c,1.);
}`;

const VEIL = `${COMMON}
uniform float L;
uniform vec4 Q;
void main(){
  vec2 p=cell();vec4 o=vec4(0);
  float out_=max(-p.x,p.x-${W}.);
  float a=.45*smoothstep(0.,40.,out_)*step(surf(p.x),p.y);
  a=max(a,.92*smoothstep(L-3.,L+30.,p.y+5.*sin(p.x*.05+T*.3)+6.*ns(p*.06)));
  o=vec4(vec3(.055,.045,.115)*a,a);
  if(Q.w>0.){
    float s=Q.z+2.2*sin(p.x*.07+T*4.)+1.4*sin(p.x*.17-T*6.);
    float d=p.y-s,k=smoothstep(-.4,.5,d)*smoothstep(3.,-7.,p.y-Q.y-2.*sin(p.x*.1))*Q.w;
    float w=ns(vec2(p.x*.09+T*.8,p.y*.16+T*1.6));
    vec3 c=mix(vec3(.16,.62,.66),vec3(.05,.32,.42),clamp(d/160.,0.,1.));
    c+=.16*smoothstep(.55,.8,w);
    float foam=smoothstep(7.,0.,d+3.*ns(vec2(p.x*.3+T*3.,p.y*.4)));
    c=mix(c,vec3(.95,.99,.96),foam);
    k*=mix(.90,1.,foam);
    o=vec4(c*k,k)+o*(1.-k);
  }
  gl_FragColor=o;
}`;

const BLIT = `
precision mediump float;
uniform sampler2D G;
uniform vec4 V;
void main(){gl_FragColor=texture2D(G,gl_FragCoord.xy/V.xy);}`;

/** Клетки камней по участкам. Камни — отдельные картинки, шейдер рисует под ними обычную породу. */
const STONES = LAYOUTS.map(({ stones = [] }) => {
  const cells: number[] = [];
  for (const [cx, cy, rx, ry] of stones) {
    for (let y = 0; y < DIG_BOTTOM; y++) {
      for (let x = 0; x < W; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1) cells.push(y * W + x);
    }
  }
  return cells;
});

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Pass {
  program: WebGLProgram;
  u: Uniforms;
}

export class Terrain {
  /** Доля разрешения экрана, в которой считается порода. Ниже 1 — дешевле и чуть мягче. */
  quality = 1;

  private gl!: WebGLRenderingContext;
  private smooth!: Pass;
  private terrain!: Pass;
  private veil!: Pass;
  private blit!: Pass;
  private quad!: WebGLBuffer;
  private cells!: WebGLTexture;
  private field!: WebGLTexture;
  private fieldFrame!: WebGLFramebuffer;
  private noise!: WebGLTexture;
  private target!: WebGLTexture;
  private frame!: WebGLFramebuffer;
  private targetSize = '';
  /** Картинки породы и неба: сэмплер, номер текстурного блока, текстура. */
  private pictures: { uniform: string; unit: number; texture: WebGLTexture }[] = [];
  private tiles: [number, number, number, number] = [1, 1, 1, 1];
  private skyRows = 1;
  private readonly shown = new Uint8Array(W * H);
  /** Маска участков, где сглаженное поле устарело. */
  private stale = 0;

  /** Создаёт всё заново. Нужен и при старте, и после потери контекста WebGL. */
  init(gl: WebGLRenderingContext, world: World, art: Art): void {
    this.gl = gl;
    const sky = art.image('sky');
    const sandstone = art.image('tex_sand');
    const depths = art.image('tex_deep');
    const rock = sandstone && depths;
    this.smooth = this.pass(SMOOTH, ['G']);
    this.terrain = this.pass(terrainSource(sky ? SKY_PICTURE : SKY_DRAWN, rock ? ROCK_PICTURE : ROCK_DRAWN), [
      'V', 'P', 'T', 'N', 'G', 'R', 'F', 'O', 'S', 'E', 'K', 'X', 'Y', 'Z',
    ]);
    this.veil = this.pass(VEIL, ['V', 'P', 'T', 'N', 'L', 'Q']);
    this.blit = this.pass(BLIT, ['V', 'G']);
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.unpack();
    gl.activeTexture(gl.TEXTURE0);

    this.noise = this.texture(gl.LINEAR, gl.REPEAT);
    const grain = new Uint8Array(NOISE * NOISE);
    // Обычная таблица случайных чисел: она влияет только на вид породы, не на игру.
    let seed = 1;
    for (let i = 0; i < grain.length; i++) grain[i] = (seed = (seed * 16807) % 2147483647) & 255;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, NOISE, NOISE, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, grain);

    this.pictures = [];
    if (rock) {
      this.picture('X', 3, sandstone, true);
      this.picture('Y', 4, depths, true);
      this.tiles = [...art.cells('tex_sand'), ...art.cells('tex_deep')];
    }
    if (sky) {
      this.picture('S', 5, sky, false);
      // Средний цвет каждой строки: им небо продолжается за края мира на общем плане.
      // Считаем сами: браузер при сжатии до одного столбца смешал бы и соседние строки.
      const strip = document.createElement('canvas');
      strip.width = 32;
      strip.height = 256;
      const c = strip.getContext('2d', { willReadFrequently: true })!;
      c.drawImage(sky, 0, 0, 32, 256);
      const pixels = c.getImageData(0, 0, 32, 256);
      for (let y = 0; y < 256; y++) {
        for (let j = 0; j < 3; j++) {
          let sum = 0;
          for (let x = 0; x < 32; x++) sum += pixels.data[(y * 32 + x) * 4 + j];
          for (let x = 0; x < 32; x++) pixels.data[(y * 32 + x) * 4 + j] = sum / 32;
        }
      }
      c.putImageData(pixels, 0, 0);
      this.picture('E', 6, strip, false);
      this.skyRows = (W * sky.naturalHeight) / sky.naturalWidth;
    }
    gl.activeTexture(gl.TEXTURE0);

    this.target = this.texture(gl.LINEAR);
    this.frame = gl.createFramebuffer()!;
    this.targetSize = '';

    this.field = this.texture(gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W * FIELD, WORLD_H * FIELD, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.fieldFrame = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldFrame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.field, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.cells = this.texture(gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, W, WORLD_H, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, null);
    world.sections.forEach((s, i) => this.upload(i, s.grid.g));
  }

  private picture(uniform: string, unit: number, image: TexImageSource, tile: boolean): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    const texture = this.texture(gl.LINEAR, tile ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    if (tile) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    this.pictures.push({ uniform, unit, texture });
  }

  /** Отправляет в видеопамять один участок. Сглаживание пересчитает draw. */
  upload(index: number, cells: Uint8Array): void {
    const gl = this.gl;
    this.shown.set(cells);
    for (const k of STONES[index]) this.shown[k] = DIRT;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.cells);
    this.unpack();
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, index * H, W, H, gl.LUMINANCE, gl.UNSIGNED_BYTE, this.shown);
    this.stale |= 1 << index;
  }

  private refreshField(): void {
    if (!this.stale) return;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fieldFrame);
    gl.disable(gl.SCISSOR_TEST);
    this.use(this.smooth);
    this.bind(0, this.cells, this.smooth.u.G);
    for (let i = 0; i < SECTIONS; i++) {
      if (!(this.stale >> i & 1)) continue;
      gl.viewport(0, i * H * FIELD, W * FIELD, H * FIELD);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.enable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.stale = 0;
  }

  private bind(unit: number, texture: WebGLTexture, uniform: WebGLUniformLocation | null): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniform, unit);
  }

  draw(view: View, time: number, fire: Float32Array, open: Float32Array): void {
    const gl = this.gl;
    const w = Math.max(1, Math.round(view.width * this.quality));
    const h = Math.max(1, Math.round(view.height * this.quality));
    const direct = this.quality >= 1;
    gl.disable(gl.BLEND);
    this.refreshField();
    gl.activeTexture(gl.TEXTURE0);
    if (!direct) {
      if (this.targetSize !== `${w}x${h}`) {
        this.targetSize = `${w}x${h}`;
        gl.bindTexture(gl.TEXTURE_2D, this.target);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.target, 0);
    }
    gl.viewport(0, 0, w, h);
    this.use(this.terrain);
    this.place(this.terrain, view, h, time);
    for (const t of this.pictures) this.bind(t.unit, t.texture, this.terrain.u[t.uniform]);
    gl.uniform4f(this.terrain.u.Z, ...this.tiles);
    gl.uniform1f(this.terrain.u.K, this.skyRows);
    this.bind(2, this.noise, this.terrain.u.N);
    this.bind(1, this.field, this.terrain.u.R);
    this.bind(0, this.cells, this.terrain.u.G);
    gl.uniform1fv(this.terrain.u.F, fire);
    gl.uniform1fv(this.terrain.u.O, open);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!direct) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, view.width, view.height);
      this.use(this.blit);
      this.bind(0, this.target, this.blit.u.G);
      gl.uniform4f(this.blit.u.V, view.width, view.height, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.enable(gl.BLEND);
  }

  drawVeil(view: View, time: number, veil: Veil): void {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0, 0, view.width, view.height);
    this.use(this.veil);
    // Проход дешёвый, поэтому всегда в полном разрешении.
    const u = this.veil.u;
    this.bind(0, this.noise, u.N);
    gl.uniform4f(u.V, view.left, view.top, view.cellsPerPixel, view.height);
    gl.uniform1f(u.P, 1);
    gl.uniform1f(u.T, time % 1000);
    gl.uniform1f(u.L, veil.lock);
    gl.uniform4f(u.Q, ...veil.tide);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private place(pass: Pass, view: View, height: number, time: number): void {
    const gl = this.gl;
    gl.uniform4f(pass.u.V, view.left, view.top, view.cellsPerPixel, height);
    gl.uniform1f(pass.u.P, view.height / height);
    gl.uniform1f(pass.u.T, time % 1000);
  }

  private use(pass: Pass): void {
    const gl = this.gl;
    gl.useProgram(pass.program);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  // Phaser оставляет эти настройки включёнными после своих текстур.
  private unpack(): void {
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  private texture(filter: number, wrap: number = this.gl.CLAMP_TO_EDGE): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  }

  private pass(fragment: string, names: string[]): Pass {
    const gl = this.gl;
    const program = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'Шейдер не собрался');
      gl.attachShader(program, s);
    }
    gl.bindAttribLocation(program, 0, 'a');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Шейдер не собрался');
    return { program, u: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])) };
  }
}
