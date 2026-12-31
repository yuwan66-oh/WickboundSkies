in vec2 uv;
in vec2 screen;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform float seconds;
uniform float frenzy;
uniform float region;
uniform float flashPower;
uniform vec2 strike;
uniform vec3 accent;
uniform float impactAge;
float spot(vec2 p, vec2 lamp, float falloff){
  vec2 d=(p-lamp)*vec2(1.77778,1.);
  return 1.0/(1.0+falloff*dot(d,d));
}
void main(){
  vec4 c=texture(uTexture,uv);
  vec2 p=screen;
  float t=seconds;
  float w=.66+.17*sin(t*5.1)+.11*sin(8.0*t);
  float l=spot(p,vec2(.046,.353),125.)*w+spot(p,vec2(.953,.355),125.)*(1.25-w);
  float f=spot(p,vec2(.185,.525),165.)*(1.2-w)+spot(p,vec2(.816,.525),165.)*w;
  vec2 v=(p-.5);
  float vignette=dot(v,v);
  vec3 radiance=(l+f)*vec3(.50,.18,.014)+spot(p,strike,58.)*flashPower*accent*.78;
  // Gold dust catches the two expanding rims in the plane of the board.
  if(impactAge<1.){
    vec2 q=(p-strike)*vec2(1.77778,1.84);
    float k=max(0.,impactAge);
    float r=.051+.246*k*(2.-k);
    float d=length(q);
    float spoke=sin(112.*(q.x+q.y)+seconds*3.1)*cos(q.y*93.-k*5.);
    float wave=abs(d-r-.004*spoke);
    float trace=1.-smoothstep(.001,.003+k*.006,wave);
    float gild=1.-smoothstep(.001,.007,abs(d-.79*r));
    float shadow=1.-smoothstep(.004,.054,wave);
    radiance+=((.57+.32*spoke)*trace*accent+vec3(1.,.81,.44)*.62*gild+shadow*accent*.19)*(1.-k*k);
  }
  vec3 rgb=c.rgb*(1.01-.62*vignette)+radiance;
  rgb+=frenzy*pow(vignette,1.5)*vec3(.31,1.,.89)*(.85+.15*sin(t*5.));
  float edge=smoothstep(.25,.52,abs(p.x-.5));
  if(region>1.5 && region<2.5){
    float ripple=.52+.25*sin(p.y*78.+t*2.3)+.16*cos(p.x*27.+p.y*44.-t*1.8);
    rgb+=vec3(.018,.093,.16)*ripple*(edge+smoothstep(.67,1.,p.y));
  }else if(region>2.5){
    float lava=.56+.19*sin(p.x*81.+p.y*52.+t*1.8)+.16*sin(p.x*27.-t*3.4);
    rgb+=vec3(.38,.058,.004)*lava*(edge*.48+smoothstep(.62,1.,p.y));
  }
  finalColor=vec4(rgb,c.a);
}
