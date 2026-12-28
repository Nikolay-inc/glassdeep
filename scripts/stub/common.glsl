#version 300 es
precision highp float;
precision highp int;
out vec4 O;
uniform vec2 R;      // размер картинки
uniform int K;       // номер варианта
uniform vec2 S;      // сдвиг подточки для сглаживания
#define PI 3.14159265

uint hu(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;}
float r1(ivec3 p){return float(hu(uint(p.x)*0x9e3779b1u^hu(uint(p.y)*0x85ebca77u^hu(uint(p.z)+0x27d4eb2fu)))>>8)/16777216.;}
vec3 r3(ivec3 p){return vec3(r1(p),r1(p+ivec3(0,0,7919)),r1(p+ivec3(0,0,15881)));}
int im(int a,int n){return ((a%n)+n)%n;}

// Шум, который повторяется через n клеток решётки: из него текстуры без швов.
float vn(vec2 p,int n,int s){
  ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  #define V(a,b) r1(ivec3(im(i.x+a,n),im(i.y+b,n),s))
  return mix(mix(V(0,0),V(1,0),f.x),mix(V(0,1),V(1,1),f.x),f.y);
}
float fbm(vec2 uv,int f,int o,int s){float a=.5,v=0.,w=0.;for(int i=0;i<o;i++){v+=a*vn(uv*float(f),f,s+i*17);w+=a;a*=.5;f*=2;}return v/w;}
float fbm2(vec2 uv,ivec2 f,int o,int s){float a=.5,v=0.,w=0.;for(int i=0;i<o;i++){
  vec2 p=uv*vec2(f);ivec2 q=ivec2(floor(p));vec2 t=fract(p);t=t*t*(3.-2.*t);
  #define U(a,b) r1(ivec3(im(q.x+a,f.x),im(q.y+b,f.y),s+i*17))
  v+=a*mix(mix(U(0,0),U(1,0),t.x),mix(U(0,1),U(1,1),t.x),t.y);w+=a;a*=.5;f*=2;}return v/w;}
