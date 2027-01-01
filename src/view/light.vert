in vec2 aPosition;
out vec2 uv;
out vec2 screen;
uniform highp vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main(){
  vec2 point=aPosition*uOutputFrame.zw+uOutputFrame.xy;
  gl_Position=vec4(point.x*2.0/uOutputTexture.x-1.0,point.y*2.0*uOutputTexture.z/uOutputTexture.y-uOutputTexture.z,0.0,1.0);
  uv=aPosition*uOutputFrame.zw*uInputSize.zw;
  screen=aPosition;
}
