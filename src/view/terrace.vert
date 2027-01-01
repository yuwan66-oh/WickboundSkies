#version 300 es
precision highp float;

in vec2 aPosition;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
out vec2 paper;
out vec2 cell;
void main(){
  paper=aPosition;
  // The inverse of iso(), deliberately identical to pickCell. Painting
  // registration affects only the sampled picture, never the ground grid.
  vec2 d=(aPosition-vec2(800.,352.))/vec2(150.,74.);
  cell=3.5+vec2(d.x+d.y,d.y-d.x);
  mat3 m=uProjectionMatrix*uWorldTransformMatrix*uTransformMatrix;
  gl_Position=vec4((m*vec3(aPosition,1.)).xy,0.,1.);
}
