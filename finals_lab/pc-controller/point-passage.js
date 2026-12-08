import { W, H, surface } from './scene.js';

export const passageSeconds = 17;
// Mean outer-field brightness measured every half second in the 30 fps reference.
const exposure = [2.53,2.25,2.64,4.17,7.50,9.40,10.82,14.62,18.91,24.72,37.01,55.85,53.28,56.09,52.89,42.37,32.74,34.15,33.59,34.58,32.16,33.05,37.18,30.31,25.87,27.82,30.83,29.19,21.72,16.14,15.72,14.77,18.64,25.29];
function densityAt(t) {
  const p = t * 2, i = Math.floor(p) % exposure.length;
  return (exposure[i] + (exposure[(i + 1) % exposure.length] - exposure[i]) * (p % 1)) / 56;
}

const vertex = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D plate, disparity;
uniform vec2 size;
uniform float time, density, settle, flight;
out vec4 pixel;
float hash(vec2 p) {
  vec3 k = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  k += dot(k,k.yzx+33.33);
  return fract((k.x+k.y)*k.z);
}
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
void main() {
  vec2 uv=vec2(gl_FragCoord.x/size.x,1.-gl_FragCoord.y/size.y);
  vec2 center=vec2(.505,.515), q=uv-center;
  float a=time*6.2831853/17., depth=texture(disparity,uv).r;
  float scale=1.-(.14+.28*depth)*exp(-flight/13.)*(1.-settle);
  vec2 surf=center+q/scale;
  vec3 rgb=texture(plate,surf).rgb;
  float d=texture(disparity,surf).r;
  float luminance=dot(rgb,vec3(.28,.56,.16));
  float fiber=noise(surf*vec2(16.,24.)+d*4.);
  float grain=hash(floor(surf*size));
  float r=length(q*vec2(2.85,2.25));
  float farLight=exp(-r*r*23.)*(1.-smoothstep(.28,.85,d));
  float softMass=density*(.75+.35*fiber);
  float shell=smoothstep(-.15,.36,softMass-.49*r-.21*d+.38*(fiber-.5));
  float fog=clamp(farLight+shell*(.18+.63*density),0.,1.);
  // Fine longitudinal contours converge on the floor and hang nearly vertical on the walls.
  float floorWeight=smoothstep(.49,.70,surf.y);
  float span=mix(.66,.16+1.9*max(.0,surf.y-center.y),floorWeight);
  float wiggle=(noise(surf*vec2(15.,42.)+vec2(0.,.65*sin(a)))-.5)*(.18+.84*d);
  float thread=(surf.x-center.x)/span*43.+wiggle+d*1.8;
  float line=1.-smoothstep(.018,.11,abs(fract(thread+.5)-.5));
  float threads=(.21+.79*smoothstep(.1,.8,cos(2.*a-1.1)*.5+
    .5+(.5-fiber)*1.5))*(1.-.67*density);
  float dash=smoothstep(.20,.83,noise(vec2(floor(thread),log(max(r,.025))*19.-flight*2.6)));
  vec3 tint=mix(vec3(luminance),rgb,.62);
  vec3 ink=tint*(fog*(.38+grain*1.04));
  ink+=mix(tint,vec3(.84,.82,.72),.62)*line*(.2+.8*dash)*threads*(.36+.66*luminance);
  // Glints sit on sampled surfaces and brighten in clusters as the viewpoint moves.
  vec2 cell=surf*size/(2.4+1.6*d), id=floor(cell);
  float seed=hash(id), bead=1.-smoothstep(.08,.36,length(fract(cell)-vec2(.5)));
  float glint=smoothstep(.974,.999,seed)*bead*
    (.25+.75*pow(.5+.5*sin(a*2.+seed*41.+id.y*.07),4.));
  ink+=mix(tint,vec3(.99,.95,.76),.68)*glint*(.18+.70*d+.24*fiber);
  ink+=tint*farLight*(.35+.45*grain);
  float edge=min(min(surf.x,surf.y),min(1.-surf.x,1.-surf.y));
  ink*=mix(.06,1.,smoothstep(-.13,.05,edge));
  // Constant outward optical flow continues across every 17-second density cycle.
  float angle=atan(q.y,q.x)*47.;
  float lane=floor(angle);
  float stream=log(max(r,.012))*6.3-flight*.89+hash(vec2(lane,13.));
  float crest=1.-smoothstep(.005,.09,abs(fract(stream)-.5));
  float width=1.-smoothstep(.018,.13,abs(fract(angle)-.5));
  ink+=vec3(.96,.90,.75)*crest*width*smoothstep(.10,.52,r)*(.16+.65*hash(vec2(lane,floor(stream))));
  pixel=vec4(mix(ink,texture(plate,surf).rgb,settle),1.);
}`;

const cloudVertex=`#version 300 es
precision highp float;
uniform sampler2D plate,disparity;
uniform float time,density,settle,flight;
out vec3 light;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.31,127.1)))*43758.5453);}
void main(){
  vec2 cell=vec2(gl_VertexID%288,gl_VertexID/288);
  float seed=hash(cell),j=hash(cell.yx+37.);
  vec2 uv=(cell+vec2(seed,j))/vec2(288.,512.);
  float d=texture(disparity,uv).r, a=time*6.2831853/17.;
  vec2 q=uv-vec2(.505,.515);
  float r=length(q*vec2(2.85,2.25));
  float core=exp(-r*r*10.);
  float nearFace=smoothstep(.08,.75,d);
  float fleck=step(.993,seed)*(.5+.5*sin(a*2.+j*17.));
  float depth=clamp(d+(j-.5)*.16,.01,1.);
  float scale=1.-(.14+.28*depth)*exp(-flight/13.)*(1.-settle);
  vec2 position=vec2(.505,.515)+q*scale;
  gl_Position=vec4(position.x*2.-1.,1.-position.y*2.,0.,1.);
  gl_PointSize=1.+seed*1.25+fleck*(1.+nearFace*3.);
  vec3 color=texture(plate,uv).rgb;
  float y=dot(color,vec3(.28,.56,.16));
  float veil=clamp((density*1.35+core*.72-r*.50-d*.14)*1.8,0.,1.);
  light=mix(vec3(y),color,.63)*(.50+seed)*veil;
  light+=vec3(.97,.94,.78)*fleck*(.2+.8*nearFace);
  light*=1.-settle;
}`;
const cloudFragment=`#version 300 es
precision highp float;
in vec3 light;
out vec4 pixel;
void main(){float dotMask=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));pixel=vec4(light*dotMask,1.);}`;

function programFor(gl,vs,fs) {
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  return program;
}

// One renderer is shared between visits to avoid accumulating WebGL contexts.
export function createPassage() {
  const layer=surface(720,1280);
  const gl=layer.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false});
  let source, plateCanvas, fallbackFrame, program, loc, cloud, cloudLoc, textures;
  if(gl) {
    cloud=programFor(gl,cloudVertex,cloudFragment);gl.useProgram(cloud);
    cloudLoc=Object.fromEntries(['time','density','settle','flight'].map(k=>[k,gl.getUniformLocation(cloud,k)]));
    gl.uniform1i(gl.getUniformLocation(cloud,'plate'),0);gl.uniform1i(gl.getUniformLocation(cloud,'disparity'),1);
    program=programFor(gl,vertex,fragment);gl.useProgram(program);
    loc=Object.fromEntries(['plate','disparity','size','time','density','settle','flight'].map(k=>[k,gl.getUniformLocation(program,k)]));
    textures=[0,1].map(i=>{
      gl.activeTexture(gl.TEXTURE0+i);
      const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
      for(const edge of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,edge,gl.CLAMP_TO_EDGE);
      for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
      return texture;
    });
    gl.uniform1i(loc.plate,0);gl.uniform1i(loc.disparity,1);
    gl.uniform2f(loc.size,layer.width,layer.height);
  }
  function load(world) {
    source=world;
    plateCanvas=world.plate || surface();
    if(!world.plate)plateCanvas.getContext('2d').putImageData(world.color,0,0);
    if(gl&&!gl.isContextLost()){
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,textures[0]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,plateCanvas);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,textures[1]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,W,H,0,gl.RED,gl.UNSIGNED_BYTE,world.depth);
    }
    fallbackFrame=null;
  }
  return function paint(ctx,world,seconds,settle=0,reduced=false) {
    if(source!==world)load(world);
    const w=ctx.canvas.width,h=ctx.canvas.height;
    if(settle>=1){ctx.drawImage(plateCanvas,0,0,w,h);return;}
    const flight=reduced?5.8:Math.max(0,seconds),t=flight%passageSeconds;
    const density=densityAt(t),mix=settle*settle*(3-2*settle);
    if(gl&&!gl.isContextLost()){
      gl.useProgram(program);
      gl.uniform1f(loc.flight,flight);
      gl.uniform1f(loc.time,t);gl.uniform1f(loc.density,density);gl.uniform1f(loc.settle,mix);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.useProgram(cloud);gl.uniform1f(cloudLoc.flight,flight);gl.uniform1f(cloudLoc.time,t);gl.uniform1f(cloudLoc.density,density);gl.uniform1f(cloudLoc.settle,mix);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      gl.drawArrays(gl.POINTS,0,288*512);gl.disable(gl.BLEND);
      ctx.drawImage(layer,0,0,w,h);return;
    }
    // The software path uses the same measured density envelope in low-power browsers.
    fallbackFrame??=new ImageData(W,H);
    const out=fallbackFrame.data,src=world.color.data,remaining=Math.exp(-flight/13)*(1-mix);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=y*W+x,j=i*4, dx=x/W-.505,dy=y/H-.515;
      const r=dx*dx*7+dy*dy*5,seed=((Math.imul(i,1103515245)>>>8)%1024)/1024;
      const line=Math.abs((dx*100/(.65+Math.max(0,dy)*2)+world.depth[i]/180+Math.sin(y*.024+t*.2)*.1)%1)<.07;
      const light=Math.min(1,Math.exp(-22*r)+Math.max(0,density-Math.sqrt(r)*.48)*(.4+seed)+Number(line)*.2);
      const scale=1-(.14+.28*world.depth[i]/255)*remaining;
      const sx=Math.round(W*(.505+dx/scale)),sy=Math.round(H*(.515+dy/scale));
      const sourcePixel=(Math.min(H-1,Math.max(0,sy))*W+Math.min(W-1,Math.max(0,sx)))*4;
      const pulse=(Math.log(Math.max(.012,Math.sqrt(r)))*6.3-flight*.89)%1;
      const glint=(1-mix)*Number(line&&Math.abs(pulse)>.93)*55;
      for(let c=0;c<3;c++)out[j+c]=src[sourcePixel+c]*(mix+(1-mix)*light)+glint;
      out[j+3]=255;
    }
    const canvas=softwareLayer();canvas.getContext('2d').putImageData(fallbackFrame,0,0);ctx.drawImage(canvas,0,0,w,h);
  };
}
let software;
function softwareLayer(){return software??=surface();}
