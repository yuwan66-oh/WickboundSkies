#version 300 es
precision highp float;
precision highp int;

in vec2 paper;
in vec2 cell;
out vec4 finalColor;
uniform sampler2D uGrit;
uniform vec4 uMarks[49];
uniform vec4 uCloudburst;   // time, forecast row, advancing row, sweep
uniform vec4 uFlow;         // imminent, patterns, court, reduced

float stroke(float d,float width){
  return 1.-smoothstep(max(width-.85,0.),width+.62,abs(d));
}
float taper(float a,float b,float x){return 1.-smoothstep(a,b,x);}
void wash(inout vec4 ink,vec3 colour,float strength){
  float k=clamp(strength,0.,1.);
  ink=ink*(1.-k)+vec4(colour*k,k);
}
void shimmer(inout vec4 ink,vec3 colour,float strength){
  // Preserve the ink under a small additive highlight.
  ink.rgb+=colour*max(0.,strength);
}
vec3 dye(float i){
  return i<1.5?vec3(.34,1.,.89):i<2.5?vec3(1.,.818,.319):
    i<3.5?vec3(1.,.53,.18):i<4.5?vec3(1.,.224,.113):vec3(.97,1.,.811);
}
void filament(inout vec4 ink,float along,float across,float lane,float t,float fade){
  // Seamless phase on the entire row or column. The coarser bends move
  // continuously, the fine branches flicker in brief stepped sparks.
  float tick=floor(t*7.+lane);
  float bend=texture(uGrit,vec2(.038*along,.13*lane+.071*t)).a-.5;
  float spur=texture(uGrit,vec2(.081*along,.071*tick)).a-.5;
  float drift=.108*sin(along*5.72+lane*29.71+t)+.265*bend;
  float y=(across+drift+.084*spur)*33.18;
  float dart=.42+.366*smoothstep(.15,.94,sin(along*3.-t*6.+lane));
  float fork=stroke(y+4.+6.*sin(along*7.-tick)-7.*spur,.82);
  wash(ink,vec3(.024,.171,.256),fade*.51*stroke(y,2.63));
  shimmer(ink,vec3(.282,.864,1.),fade*(dart*stroke(y,1.04)+stroke(y,5.4)*.22+.34*fork));
}
void shower(inout vec4 ink,float t){
  float row=uCloudburst.z;
  float swept=uCloudburst.w;
  float h=(row-cell.y)*74.;
  float x=row+(paper.x-800.-h*.19)/75.;
  float k=1.69*swept-.69*x/7.;
  if(k<0.||k>1.||h>121.||h< -37.||x<0.||x>=7.)return;
  float curtain=smoothstep(0.,.17,k)*taper(.47,1.,k);
  vec4 drop=texture(uGrit,vec2((paper.x-h*.19)*.0039,(paper.y-728.*t)*.00089));
  float sampleX=(floor((paper.x-h*.19)/3.)+.5)/256.;
  float seed=texture(uGrit,vec2(sampleX,.243)).a;
  float thread=fract((h-114.*seed)*.0091+t*(5.73+seed));
  float trail=taper(.004,.31,thread)*smoothstep(.47,.94,seed);
  float line=(smoothstep(.67,.91,drop.a)*.41+trail*.97)*taper(20.,122.,h)*smoothstep(-4.,16.,h);
  float mist=taper(0.,52.,abs(h))*(.22+.26*drop.g);
  float splash=stroke(h-10.*sin(x*22.+t*21.)*drop.r,2.)*(drop.b+.14);
  shimmer(ink,vec3(.43,.847,1.),curtain*(line+mist+.81*splash));
}

void main(){
  float t=uCloudburst.x;
  vec4 ink=vec4(0.);
  if(uCloudburst.z>0.)shower(ink,t);
  if(min(cell.x,cell.y)<0.||max(cell.x,cell.y)>=7.){finalColor=ink;return;}
  ivec2 c=ivec2(floor(cell));
  vec4 mark=uMarks[7*c.y+c.x];
  int f=int(mark.x+.5);
  vec2 p=fract(cell)*2.-1.;
  vec2 a=abs(p);
  // Signed inward distance to the closest edge in physical 1600×900
  // pixels. 'arm' is measured along the edge from its nearest corner.
  float d=(1.-max(a.x,a.y))*33.18;
  float arm=(1.-min(a.x,a.y))*41.84;
  float tip=max(0.,arm-1.26*d);
  float dist=length(p);
  vec2 xy=vec2((p.x-p.y)*37.5,(p.y+p.x)*18.5);
  float phase=float(3*c.x+5*c.y);
  if((f&1024)==0){
    // A tiny bronze inlay at each corner, interrupted by worn stone.
    float nail=stroke(arm-3.43,1.09);
    float dotlet=stroke(d-1.41,1.02)*smoothstep(4.,6.,arm)*taper(7.6,11.,arm);
    float recess=max(stroke(arm-5.18,1.06),stroke(d-2.77,.95)*taper(3.,9.,tip));
    wash(ink,vec3(.099,.039,.014),.143*recess);
    wash(ink,vec3(1.,.839,.534),.18*max(nail,dotlet));
  }
  if(abs(cell.y-uCloudburst.y)<.5){
    float r=abs(p.y);
    float fog=taper(.02,1.,r);
    float run=smoothstep(.09,.97,.52+.46*sin(cell.x*8.-t*4.1));
    float braid=stroke((p.y-.13*sin(7.*cell.x-1.8*t))*33.,.96);
    float glint=stroke((r-.68)*33.,.78)*run;
    float peak=.67+.33*uFlow.x;
    wash(ink,vec3(.012,.364,.552),fog*peak*.34);
    shimmer(ink,vec3(.23,.756,.895),(fog*.15+braid*(.26+.52*run)+glint*.45)*peak);
  }
  if((f&4)!=0){
    // Broken high-voltage veins wrap around stone and water. A primed trap
    // has a second, gold trace, visible even with patterns off.
    int link=(f>>15)&15;
    bool horizontal=(link&5)!=0;
    bool vertical=(link&10)!=0;
    if(horizontal){
      bool adjacent=p.x>=0.?(link&1)!=0:(link&4)!=0;
      filament(ink,cell.x,p.y,float(c.y),t,adjacent?1.:taper(.078,.53,a.x));
    }
    if(vertical){
      bool adjacent=p.y>=0.?(link&2)!=0:(link&8)!=0;
      int quiet=f>>19;
      bool overlapBand=(quiet&(p.y>=0.?2:8))!=0;
      float power=overlapBand?.16+.15*sin(phase+t):1.;
      filament(ink,cell.y,p.x,9.+float(c.x),t,adjacent?power:taper(.078,.53,a.y));
    }
    if(!horizontal&&!vertical){
      filament(ink,paper.x*.012,xy.y/38.,phase,t,taper(34.,55.,abs(xy.x)));
    }
    if((f&8)!=0)shimmer(ink,vec3(1.,.82,.31),stroke((dist-.73)*31.,1.14)*.91);
  }
  if((f&16)!=0){
    // The next contraction is a band of coals, not solid orange tiles.
    vec4 coal=texture(uGrit,vec2(.008*paper.x,.008*paper.y+t*.024));
    float cinder=smoothstep(.61,.88,coal.r+.08*coal.a)*(1.-.45*dist);
    wash(ink,vec3(.97,.32,.024),.12+.49*cinder);
    shimmer(ink,vec3(1.,.637,.061),stroke(d-4.,1.1)*taper(4.,18.,tip)*(.62+.26*sin(t*4.)));
  }
  if((f&128)!=0 || (f&512)!=0 || (f&256)!=0){
    bool hero=(f&256)!=0;
    vec3 col=hero?vec3(.126,1.,.813):vec3(1.,.84,.16);
    float k=atan(p.x+.0001,p.y);
    float swirl=stroke((dist-.804)*31.,1.32);
    float twist=stroke((dist-.699-.03*sin(k*8.+t*2.))*31.,.85);
    float flourish=(.72+.28*sin(k*3.+1.8*t));
    wash(ink,vec3(.063,.128,.13),.68*stroke((dist-.8)*31.,2.46));
    shimmer(ink,col,(.98*swirl+.61*twist+.27*taper(.0,.21,abs(dist-.79)))*flourish);
  }
  if((f&1)!=0){
    bool mirror=(f&2)!=0;
    vec3 lacquer=mirror?vec3(.382,.033,.478):vec3(.656,.019,.026);
    vec3 light=mirror?vec3(.96,.52,1.):vec3(1.,.225,.093);
    vec3 point=mirror?vec3(1.,.82,.31):vec3(1.,.819,.492);
    float flow=t*3.86+phase;
    float pulse=.92+.08*sin(flow);
    float feather=smoothstep(.28,5.5,d)*taper(3.,25.,d);
    wash(ink,lacquer,(.055+feather*.49)*pulse);
    float broken=taper(3.,17.2,tip);
    float barb=stroke(d-4.32-max(tip-7.,0.)*.39,1.01)*taper(8.,11.5,tip);
    float mainline=stroke(d-3.65,1.32)*broken;
    float needle=stroke(d-3.55,.75)*taper(2.,8.,tip);
    float dart=stroke(d-7.8,1.23)*taper(.7,4.,tip);
    float halo=stroke(d-4.,5.27)*broken;
    float thread=stroke(d-8.1-1.04*sin(tip*.27-flow),.71)*taper(6.,24.,tip);
    wash(ink,lacquer,.92*stroke(d-3.7,2.43)*broken);
    wash(ink,light,pulse*max(mainline,barb*.8));
    shimmer(ink,light,halo*.18+thread*.31);
    shimmer(ink,point,(needle*.93+.72*dart)*pulse);
    int axis=((f>>11)&15)-1;
    if(axis>=0){
      // A moving wash points along the actual attack, reversed for hooks.
      float theta=float(axis)*.7853981634;
      vec2 heading=vec2(cos(theta),sin(theta));
      float head=dot(xy,heading);
      float crossTrack=dot(xy,vec2(heading.y,-heading.x));
      float lace=stroke(abs(crossTrack)-13.-sin(.15*head+phase)*2.,1.);
      float tipLight=smoothstep(.07,.98,sin(.26*head-4.57*t));
      shimmer(ink,point,lace*tipLight*.45*smoothstep(2.,12.,d));
    }
    if(mirror){
      float radius=length(xy*vec2(.72,1.14));
      float occluder=length((xy-vec2(7.,-2.))*vec2(.72,1.14));
      float crescent=taper(22.4,24.2,radius)*smoothstep(21.,23.4,occluder);
      float orbit=stroke(radius-26.,.86);
      float rays=pow(.5+.5*cos(13.*atan(p.x+.0001,p.y)-1.46*t),3.);
      shimmer(ink,point,crescent*.93+orbit*(.3+.63*rays));
    }
  }
  if(mark.y>.002){
    float power=mark.y;
    vec3 colour=dye(mark.z);
    float selected=mark.w;
    float rim=stroke(d-.37,.71+.51*selected);
    float hook=stroke(d-2.3-.108*pow(max(0.,tip-5.),1.68),1.09+.36*selected)*taper(6.,15.,tip);
    float stud=stroke(d-5.,1.33)*taper(1.,2.81,tip);
    float gleam=.6+.4*sin(t*4.66-.23*tip);
    wash(ink,vec3(.025,.08,.071),stroke(d-1.67,2.43)*power*.69);
    wash(ink,colour,power*(rim*.79+.093*selected));
    shimmer(ink,colour,power*(.116*taper(2.,9.,d)+hook*.72+stud*.84+.29*gleam*rim));
    if(selected>.5)shimmer(ink,vec3(1.,.96,.76),.42*hook*power);
  }
  finalColor=ink;
}
