in vec2 uv;
in vec2 screen;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform sampler2D uCutA;
uniform sampler2D uCutB;
uniform sampler2D uCutC;
uniform vec4 shock;
uniform vec4 band;
uniform highp vec4 uInputSize;
uniform vec4 uInputClamp;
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
  vec4 c=texture(uTexture,clamp(uv+shock.xy*vec2(1600.,900.)*uInputSize.zw,uInputClamp.xy,uInputClamp.zw));
  vec2 p=screen;
  float t=seconds;
  float w=.66+.17*sin(t*5.1)+.11*sin(8.0*t);
  float l=spot(p,vec2(.046,.353),125.)*w+spot(p,vec2(.953,.355),125.)*(1.25-w);
  float f=spot(p,vec2(.131,.378),176.)*(1.2-w)+spot(p,vec2(.869,.378),176.)*w;
  vec2 v=(p-.5);
  float vignette=dot(v,v);
  vec3 radiance=(l+f*(region<1.5?.22:region<2.5?.84:region<3.5?.24:.71))*vec3(.46,.146,.014)+spot(p,strike,58.)*flashPower*accent*.78;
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
  }else if(region>2.5 && region<3.5){
    float lava=.56+.19*sin(p.x*81.+p.y*52.+t*1.8)+.16*sin(p.x*27.-t*3.4);
    rgb+=vec3(.38,.058,.004)*lava*(edge*.48+smoothstep(.62,1.,p.y));
  }
  if(region>3.5){
    float bell=spot(p,vec2(.5,.154),13.);
    rgb+=vec3(.136,.036,.006)*bell*(.96+.04*sin(t*2.));
    rgb+=vec3(.115,.013,.003)*edge;
  }
  if(shock.z>0.){
    rgb+=accent*.16*shock.z*(1.-vignette);
    rgb*=1.-.81*shock.w*vignette*shock.z;
  }
  // One resident program for battle and cut-in, with the hero portraits
  // uploaded and exercised by the normal startup filter pass.
  if(band.x>0.){
    float k=band.z;
    float lane=p.y-.441+.157*(p.x-.5);
    float split=sin(40.*p.x+33.*p.y+6.*k);
    float hem=abs(lane)-(.018+.193*band.x+.003*split);
    float lead=smoothstep(-.04,.08,k*7.8-p.x+.017*split);
    float tail=smoothstep(-.04,.06,(1.-k)*6.6+p.x-1.);
    float sweep=lead*tail;
    float ink=(1.-smoothstep(-.008,.003,hem))*sweep;
    vec2 face=vec2(.5+(p.x-.5)*.94-.042*(k-.5),.43+(p.y-.418)*1.12+.012*(k-.5));
    vec3 art;
    if(band.y<.5)art=texture(uCutA,face).rgb;
    else if(band.y<1.5)art=texture(uCutB,face).rgb;
    else art=texture(uCutC,face).rgb;
    float shade=.18+.89*smoothstep(.17,.49,p.x);
    vec3 foil=vec3(1.,.726,.276);
    float dust=fract(sin(floor(lane*1070.)*35.34)*282.5);
    float wind=fract(p.x*(.9+4.*dust)-k*(1.3+2.9*dust)+dust*32.);
    float margin=smoothstep(.11,.21,abs(lane));
    float mask=1.-smoothstep(.12,.35,abs(p.x-.55));
    float silk=smoothstep(.66,1.,wind)*step(.85,dust)*mix(.81,margin,mask);
    art*=shade;
    art+=foil*silk*(.027+margin*.76);
    rgb=mix(rgb,art,ink);
    float rim=1.-smoothstep(.0001,.0037,abs(hem));
    float rake=1.-smoothstep(.0,.0016,abs(abs(lane)-.236*band.x));
    float trail=1.-smoothstep(.0,.061,abs(hem));
    float windward=1.-smoothstep(.0,.13,abs(lane)-.214*band.x);
    rgb+=(foil*(1.24*rim+.7*rake+trail*(.31+silk)+.41*windward*silk)+vec3(.38)*rim)*sweep*band.x;
  }
  finalColor=vec4(rgb,c.a);
}
