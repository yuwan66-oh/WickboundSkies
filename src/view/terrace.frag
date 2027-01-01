#version 300 es
precision highp float;

in vec2 paper;
in vec2 cell;
out vec4 finalColor;
uniform sampler2D uPainting;
uniform sampler2D uGrit;
uniform sampler2D uPools;
uniform vec4 uFar;      // back, right in artwork UV
uniform vec4 uNear;     // left, front
uniform vec4 uCurrent;  // oil source, active, fraction of a beat
uniform vec4 uClimate;  // time, court, reduced motion, has fissures

float insideEdge(vec2 q){
  vec2 a=min(q,7.-q);
  return min(a.x,a.y);
}
vec4 deposits(vec2 q){return texture(uPools,(q+1.)/9.);}
float ribbon(float x,float width){return 1.-smoothstep(0.,width,abs(x));}

// Erode a contiguous footprint. Looking up the overhanging lip at two
// different heights exposes a vertical rocky wall inside each fracture.
float gap(vec2 q){
  vec2 p=floor(q)+mix(fract(q),smoothstep(vec2(.04),vec2(.96),fract(q)),.46);
  return deposits(p).a;
}
vec3 ravine(vec3 base,vec4 grain,vec2 drift,float t){
  // Project the top down to the magma floor. The overlap with each lower
  // cross section is what distinguishes empty space from the facing rock.
  vec2 q=cell+drift;
  float centre=gap(q);
  if(centre<.043)return base;
  float hollow=gap(q-vec2(.308));
  float undercut=gap(q-vec2(.084));
  vec2 grains=texture(uGrit,paper*vec2(.012,.0029)).rb;
  float rock=grains.r;
  float edge=.363+.143*grain.b+.055*grains.g;
  float ledge=smoothstep(edge-.014,edge+.007,centre);
  float engraved=ribbon(centre-edge+.051,.042);
  float rim=ribbon(centre-edge+.016,.024);
  float seam=grain.b+.059*grain.a+.27*grain.g;
  float vein=ribbon(seam-.60,.054)*smoothstep(.06,.43,centre);
  float cinder=.56+.24*sin(t*2.1+paper.x*.079+seam)+.15*grain.g;
  // Pull true cut stone from the underside of the bridge. Jagged blocks
  // break up the courses, and their undercut catches the ascending light.
  float x=.19+.168*fract(paper.x/208.);
  vec3 masonry=texture(uPainting,vec2(x,.201+.78*x+.089*rock+.055*hollow)).rgb;
  // Vertical scorings run down the face. A cooler upper lip sits in
  // silhouette against the lava, separate from the horizontal top cracks.
  float flutes=texture(uGrit,paper*vec2(.014,.0013)).r;
  float mineral=.47*rock+.27*flutes+.224*grain.b+.036*grain.a;
  float course=smoothstep(.34,.63,undercut);
  vec3 side=mix(vec3(.051,.015,.017),vec3(.364,.184,.146),mineral)*.7+.59*masonry;
  side*=(1.-.55*course)*(.73+.48*flutes);
  side+=vec3(.347,.212,.156)*ribbon(undercut-.372,.098)*(.43+rock*.57);
  side*=1.-.52*ribbon(flutes-.29,.072);
  side+=vec3(.75,.102,.016)*(.071+1.32*ribbon(rock-.57,.032))*cinder*course;
  vec4 smoke=texture(uGrit,paper*.004+vec2(.0,.046*t));
  float glare=smoothstep(.29,.814,smoke.g+.22*smoke.r);
  vec3 gulf=vec3(.021,.004,.012)+vec3(.538,.039,.006)*glare*(.75+.21*sin(2.*t+smoke.r*6.));
  gulf+=vec3(1.,.36,.08)*smoothstep(.983,1.,smoke.a)*(.64+.35*sin(t*4.+paper.x));
  gulf+=vec3(.75,.151,.012)*ribbon(smoke.g-.719,.036)*cinder*.6;
  vec3 space=mix(side,gulf,smoothstep(.37,.622,hollow+.116*grain.r));
  base*=1.-.49*smoothstep(.14,.41,centre);
  base+=vec3(.216,.131,.072)*engraved;
  base=mix(base,space,ledge);
  base+=vec3(1.,.339,.083)*(rim*(.53+.57*grain.g)+vein*cinder*.59);
  return base+vec3(.614,.091,.01)*cinder*ribbon(hollow-.62,.124)*ledge;
}
vec3 reflection(vec4 grain,float t){
  // The far eaves and a band of reflected sky break into horizontal
  // brushstrokes. Displace only the reflections, never the wet footprint.
  vec2 swell=texture(uGrit,paper*vec2(.0016,.012)+vec2(t*.003,t*.023)).rg-.5;
  float dusk=.5+.5*sin(paper.y*.68+grain.r*2.1+1.21*t);
  vec2 pos=vec2(.186+paper.x*.000392,.11+.00041*(427.-paper.y));
  vec4 wall=texture(uPainting,clamp(pos+swell*vec2(.019,.073),0.,1.));
  vec3 clouds=mix(vec3(.08,.184,.24),vec3(.48,.72,.76),smoothstep(.32,.81,grain.g+.15*swell.y));
  return mix(clouds,wall.rgb,.44*wall.a)*(.89+.11*dusk);
}
vec3 water(vec3 base,float w,vec4 grain,float t){
  float liquid=smoothstep(.398,.49,w);
  float meniscus=ribbon(w-.452,.028);
  float glint=sin(.24*paper.y+.017*paper.x+grain.r*2.8+t*.86);
  float streak=texture(uGrit,paper*vec2(.0008,.012)+vec2(.005*t,.018*t)).r;
  vec3 gleam=vec3(.25,.61,.71)*smoothstep(.675,.91,streak+.075*glint);
  vec3 pool=base*vec3(.31,.60,.75)+vec3(.006,.051,.101)+.44*reflection(grain,t)+gleam*.49;
  pool-=vec3(.015,.064,.072)*ribbon(w-.526,.069);
  // Unaligned raindrops, each with its own centre, wave and lifetime.
  vec2 u=paper/vec2(76.,38.);
  vec4 seed=texture(uGrit,(floor(u)+.5)/256.);
  vec2 p=fract(u)-.5-(seed.rg-.5)*.33;
  float age=fract(.71*t+seed.a*5.);
  float d=length(p);
  float r=(.049+.381*age)*(.7+.48*seed.b);
  float ring=ribbon(d-r,.048)+.54*ribbon(d-r*.66,.038);
  pool+=vec3(.63,.96,1.)*(.69*ring*(1.-age)+.14*ribbon(d-.14,.16)*(1.-age));
  return mix(base,pool,liquid)+vec3(.29,.66,.79)*meniscus*(.19+.49*grain.r);
}
vec3 lacquer(vec3 base,float oil,vec4 grain,vec4 stone,float t){
  // Thin oil film. A dark ink core, a second celadon meniscus and glints
  // on the ridges of slowly moving interference fringes.
  float ink=smoothstep(.384,.451,oil);
  float tide=ribbon(oil-.436,.042);
  float second=ribbon(oil-.511,.024);
  vec2 p=paper*vec2(.00117,.00287);
  vec2 bend=texture(uGrit,p+vec2(.006*t,-.004*t)).gr-.5;
  vec2 wave=texture(uGrit,p*.86+bend*.17).rg;
  float crest=1.57*wave.r+1.42*wave.g+.73*grain.g+.42*bend.x+.07*sin(t*1.4);
  float ridge=sin(crest*7.18);
  float glint=ribbon(ridge-.737,.38)*smoothstep(.37,.77,wave.g);
  float glimmer=ribbon(ridge-.625,.145)*smoothstep(.52,.87,wave.r);
  float gold=smoothstep(.53,.84,grain.g+.084*sin(.86*t+paper.y*.065));
  vec3 tint=mix(vec3(.025,.43,.333),vec3(.646,.54,.21),gold);
  vec3 paint=base*.126+vec3(.006,.022,.024)+.21*reflection(grain,t)*vec3(.35,.94,.77);
  paint+=vec3(.017,.094,.071)*smoothstep(-.55,.9,ridge);
  paint+=tint*(.69*glint+glimmer)*mix(.34,.9,stone.g);
  paint+=.15*tint*ribbon(oil-.6,.077);
  if(uCurrent.z>.5&&uCurrent.w<1.){
    float age=uCurrent.w;
    float ray=length(cell-uCurrent.xy)+.43*grain.g;
    float wavefront=ribbon(ray-(.13+age*5.83),.81);
    float swash=tide+glint+.26;
    paint+=vec3(.48,.83,.57)*wavefront*(1.-age)*swash*.64;
    paint+=tint*swash*sin(age*3.14159)*.61;
  }
  vec3 c=mix(base,paint,ink);
  c+=tint*(.79*tide+.47*second);
  c+=vec3(1.,.876,.51)*tide*smoothstep(.545,.74,grain.b)*.74;
  return c;
}

void main(){
  // One continuous bilinear warp of each painted terrace. The UVs are
  // extrapolated beyond the board for the eaves, steps and hanging chains.
  vec2 q=cell/7.;
  vec2 uv=mix(mix(uFar.xy,uFar.zw,q.x),mix(uNear.xy,uNear.zw,q.x),q.y);
  vec2 margin=min(uv,1.-uv);
  if(min(margin.x,margin.y)<=0.){finalColor=vec4(0.);return;}
  vec4 stone=texture(uPainting,uv);
  if(stone.a<.002){finalColor=vec4(0.);return;}
  float t=uClimate.x;
  float court=uClimate.y;
  float edge=insideEdge(cell);
  float table=smoothstep(-.21,.55,edge);
  vec3 base=stone.rgb;
  // Leave the gilded surrounds in the sun and the central figures in
  // cool open shade. Preserve the brushwork in the darks.
  vec3 shade=court<.5?vec3(.66,.736,.777):court<1.5?vec3(.80,.89,.95):
    court<2.5?vec3(.77,.79,.877):vec3(.87,.778,.87);
  base*=mix(vec3(1.025),shade,.22+.78*table);
  if(court<.5)base+=vec3(.009,.014,.021)*table;
  if(edge<.09){
    float hang=smoothstep(.005,.32,-edge);
    float foot=smoothstep(343.,663.,paper.y);
    vec4 haze=texture(uGrit,paper*vec2(.0012,.003)+vec2(t*.013,.004*t));
    vec3 mist=court<.5?vec3(.91,.811,.691):court<1.5?vec3(.36,.618,.73):
      court<2.5?vec3(.45,.111,.092):vec3(.52,.175,.105);
    base=mix(base,mist*stone.a,hang*foot*(.11+.37*haze.g));
    if(court>1.5)base+=vec3(.134,.022,.002)*hang*foot*haze.g*stone.a;
  }
  if(edge>-.22){
    vec4 grain=texture(uGrit,paper*vec2(.0036,.0061));
    vec2 veins=texture(uGrit,paper*vec2(.0039,.0069)+.67).rb;
    vec2 drift=(grain.gr-.5)*.263+(veins-.5)*.076;
    vec4 film=deposits(cell+drift);
    float fringe=(grain.a-.5)*.004+(grain.b-.5)*.022;
    float guard=smoothstep(-.105,.08,edge);
    if(max(film.r,film.g)>.066){
      // Ground-locked capillary lobes break up long straight shorelines.
      // Bound the refraction so it never reaches another tile centre.
      vec2 low=texture(uGrit,paper*vec2(.00122,.00187)+.185).gr-.5;
      vec2 offset=clamp(drift*.89+low*.63+(veins-.5)*.055,vec2(-.205),vec2(.205));
      vec2 spill=deposits(cell+offset).rg;
      float rock=.092*(grain.g-.5)+.042*(stone.g-.29);
      vec2 pools=spill+fringe+rock;
      if(pools.y>.26)base=water(base,pools.y,grain,t);
      if(pools.x>.24)base=lacquer(base,pools.x,grain,stone,t);
      // A discontinuous trace catches light along the low side of a seam.
      float reach=ribbon(max(pools.x,pools.y)-.33,.066);
      float trace=smoothstep(.67,.86,grain.b+.19*grain.g);
      vec3 wetEdge=pools.y>pools.x?vec3(.09,.17,.22):vec3(.13,.24,.15);
      base+=wetEdge*reach*trace;
    }
    if(film.b>.005){
      float bright=(.62+.19*sin(.13*paper.x+t*6.+grain.r*4.)+.22*grain.g);
      float charred=smoothstep(.335,.61,film.b+.07*grain.b);
      base*=1.-charred*.32;
      base+=vec3(.86,.185,.016)*bright*(film.b*.57+.24*charred)*guard;
      base+=vec3(.39,.12,.012)*smoothstep(.46,.79,film.b)*smoothstep(.68,.89,grain.b)*bright;
      vec4 ash=texture(uGrit,paper*vec2(.00261,.00325)+vec2(-t*.009,t*.106));
      float spark=smoothstep(.932,.997,ash.a)*smoothstep(.29,.67,ash.r);
      base+=vec3(1.,.62,.116)*spark*film.b*bright*1.84;
    }
    if(uClimate.w>.5)base=ravine(base,grain,.93*drift+(veins-.5)*.089,t);
  }
  finalColor=vec4(base,stone.a);
}
