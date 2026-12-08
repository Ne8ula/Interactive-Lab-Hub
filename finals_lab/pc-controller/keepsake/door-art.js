import {panel,roomFilm} from '../vision.mjs';
import {doorLeaf,doorPlants,plantScale} from '../door-finish.js';

// Register each material layer to the same aperture. Coordinates run from the
// lintel down to the sill, matching Cindermane's authored texture orientation.
const opening={left:.10,top:.095,right:.90,bottom:.93};
export function doorTextures(THREE,input){
  const {plate,range,width,height,film}=input;
  const w=512,h=876;
  const frame=new Uint8Array(w*h*4),aux=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(y*w+x),u=x/w,v=y/h;
    const outside=Math.min(x,w-1-x,y,h-1-y);
    const aperture=Math.max(opening.left*w-x,x-opening.right*w,opening.top*h-y,y-opening.bottom*h);
    if(aperture<0)continue;
    const bevel=Math.min(outside,aperture);
    const trim=bevel<3 || (bevel>8&&bevel<11) || (outside>20&&outside<22);
    const hinge=u>.946&&u<.959&&[.24,.75].some(c=>Math.abs(v-c)<.025);
    const strike=u>.063&&u<.078&&Math.abs(v-.55)<.023;
    const grain=Math.sin(x*.73+2*Math.sin(y*.016))*.65+Math.sin(x*.14+y*.014);
    const chipped=grain>1.26 && Math.sin(x*.73+Math.sin(y*.07)*2)*Math.cos(y*.17)>.15 && (v>.84||bevel<3);
    const highlight=Math.cos(bevel*.42)*5+grain*2;
    const brass=hinge||strike;
    const color=brass?[140,124,85]:chipped?[169,155,128]:trim?[211,214,203]:[240,239,226];
    frame.set([...color.map(n=>Math.round(n+highlight)),255],i);
    const slope=Math.sin(bevel*.42)*29;
    const side=Math.min(x,w-1-x)<Math.min(y,h-1-y);
    aux.set([128+(side?(x<w/2?slope:-slope):0),128+(side?0:(y<h/2?slope:-slope)),brass?205:9,255],i);
  }
  function data(bytes,w,h,format,color=false){
    const t=new THREE.DataTexture(bytes,w,h,format);
    t.minFilter=t.magFilter=THREE.LinearFilter;
    if(color)t.colorSpace=THREE.SRGBColorSpace;
    t.needsUpdate=true;
    return t;
  }
  const art=new THREE.Texture(plate);
  if(film){
    const {columns,rows}=roomFilm;
    const frame=document.createElement('canvas');frame.width=film.width/columns;frame.height=film.height/rows;
    const ctx=frame.getContext('2d');art.image=frame;
    input.selectView=i=>{ctx.drawImage(film,(i%columns)*frame.width,Math.floor(i/columns)*frame.height,frame.width,frame.height,0,0,frame.width,frame.height);art.needsUpdate=true;};
    input.selectView(0);
  }
  art.flipY=false;art.colorSpace=THREE.SRGBColorSpace;art.needsUpdate=true;
  const back=new THREE.CanvasTexture(doorLeaf());back.colorSpace=THREE.SRGBColorSpace;back.flipY=false;
  return {frame:data(frame,w,h,THREE.RGBAFormat,true),aux:data(aux,w,h,THREE.RGBAFormat),back,
    backAux:data(new Uint8Array([128,128,8,255]),1,1,THREE.RGBAFormat),
    fx:data(new Uint8Array(4),1,1,THREE.RGBAFormat),art,depth:data(range,width,height,THREE.RedFormat)};
}

export function addDoorPlants(THREE,root,width,height,thickness){
  const texture=new THREE.CanvasTexture(doorPlants());texture.colorSpace=THREE.SRGBColorSpace;
  const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.04,depthWrite:false});
  const geometry=new THREE.PlaneGeometry(width*plantScale[0],height*plantScale[1]);
  const front=new THREE.Mesh(geometry,material);
  front.position.z=.018;front.renderOrder=32;root.add(front);
  const reverse=front.clone();reverse.rotation.y=Math.PI;reverse.position.z=-thickness-.018;root.add(reverse);
}

export const doorPainting=`
uniform sampler2D tArt,tDepth;
varying vec2 vUv;
varying vec3 vWPos;
void main(){
  vec2 uv=(vUv-vec2(${opening.left},${opening.top}))/vec2(${opening.right-opening.left},${opening.bottom-opening.top});
  uv=vec2(${panel.left/panel.width},${panel.top/panel.height})+uv*vec2(${panel.openingWidth/panel.width},${panel.openingHeight/panel.height});
  vec3 view=normalize(cameraPosition-vWPos);
  vec2 parallax=vec2(dot(view,axisT()),-dot(view,axisB()));
  uv+=parallax*(texture2D(tDepth,uv).r-.30)*.035;
  gl_FragColor=vec4(texture2D(tArt,uv).rgb,1.);
}`;

export function receiveDoor(){
  return new Promise(resolve=>{
    function accept(event){
      if(event.source!==parent || event.origin!==location.origin || event.data?.type!=='door-art' || !event.ports[0])return;
      removeEventListener('message',accept);
      resolve({...event.data,port:event.ports[0]});
    }
    addEventListener('message',accept);
    parent.postMessage({type:'door-card-mounted'},location.origin);
  });
}

export async function connectRecorder(holo,input){
  if(!input.record){input.port.postMessage({ready:true});return;}
  const sheet=document.createElement('canvas');sheet.width=input.film?.width||1440;sheet.height=input.film?.height||2574;
  const columns=input.film?roomFilm.columns:6,rows=input.film?roomFilm.rows:6,count=columns*rows;
  const w=sheet.width/columns,h=sheet.height/rows;
  const ctx=sheet.getContext('2d');
  for(let i=0;i<count;i++){
    input.selectView?.(i);
    const a=2*Math.PI*i/count,tilt=input.film ? .48 : 1;
    const pitch=tilt*(.14*Math.sin(2*a+.32)+.045*Math.sin(a));
    const yaw=tilt*(.32*Math.sin(a)-.055*Math.sin(2*a));
    const lamp=[.72*Math.sin(a-.5),.24+.58*Math.cos(a+.5),1];
    holo.pose(pitch,yaw,3+.8*Math.sin(a),lamp,.8);
    ctx.drawImage(holo.renderer.domElement,i%columns*w,Math.floor(i/columns)*h,w,h);
    if(i%3===2)await new Promise(r=>setTimeout(r,0));
  }
  const blob=await new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
  if(!blob)throw Error('Could not save the holographic frames.');
  input.port.postMessage({sheet:blob});
}
