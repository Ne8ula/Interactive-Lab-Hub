import * as THREE from 'three';
import {SparkRenderer,SplatMesh} from '@sparkjsdev/spark';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {recordCard} from '../card-client.js';
import {doorPlants,plantScale} from '../door-finish.js';
import {panel,roomFilm} from '../vision.mjs';
import {buildBackdrop} from './room-backdrop.js';
import {createPassage,passageSeconds} from '../point-passage.js';
import {W,H,surface} from '../scene.js';

const $=id=>document.getElementById(id),screen=$('view'),ctx=screen.getContext('2d');
const plants=doorPlants();plants.className='frame-plants';plants.setAttribute('aria-hidden','true');
plants.style.width=plantScale[0]*100+'%';plants.style.height=plantScale[1]*100+'%';document.querySelector('.frame').append(plants);
for(const [name,n] of Object.entries({left:panel.left/panel.width,right:(panel.left+panel.openingWidth)/panel.width,top:panel.top/panel.height,bottom:(panel.top+panel.openingHeight)/panel.height}))document.documentElement.style.setProperty('--'+name,n*100+'%');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function json(url,options){const r=await fetch(url,options),d=await r.json();if(!r.ok)throw Error(d.error||'Room request failed.');return d;}
async function playExhibitEntrance(label) {
  if(!label||!/^\w+$/.test(label)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const [image,range]=await Promise.all([fetch('/rooms/art/'+label+'.png'),fetch('/rooms/'+label+'/depth.bin')]);
  if(!image.ok||!range.ok)throw Error('The exhibit entrance artwork or depth is unavailable.');
  const [plate,full]=await Promise.all([image.blob().then(blob=>createImageBitmap(blob)),range.arrayBuffer().then(b=>new Uint8Array(b))]);
  try {
    if(full.length!==W*2*H*2)throw Error('Unexpected exhibit depth dimensions.');
    const painter=surface().getContext('2d');
    painter.drawImage(plate,0,0,W,H);
    const depth=Uint8Array.from({length:W*H},(_,i)=>full[Math.floor(i/W)*4*W+(i%W)*2]);
    const world={plate,color:painter.getImageData(0,0,W,H),depth};
    const paint=createPassage(),start=performance.now();
    $('status').textContent='Entering the room…';
    while(true){
      const seconds=(performance.now()-start)/1000;
      if(seconds>=passageSeconds)break;
      paint(ctx,world,seconds);
      await new Promise(requestAnimationFrame);
    }
  } finally {plate.close();}
}
const smooth=t=>(t=Math.max(0,Math.min(1,t)),t*t*(3-2*t));
async function main(){
  const params=new URLSearchParams(location.search),requested=params.get('visit');
  const id=requested||(await json('/api/room')).id;
  if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Unknown reference visit.');
  const url='/api/rooms/'+id,info=await json(url);
  await playExhibitEntrance(params.get('entrance'));
  const gl=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
  gl.setSize(screen.width,screen.height,false);gl.setClearColor(0x071011);
  const {intrinsics:k,extrinsics:e}=info.camera,home=new THREE.Vector3(...e.position),rotation=new THREE.Quaternion(...e.quaternion);
  const d=info.distance, camera=new THREE.PerspectiveCamera(2*Math.atan(k.height/(2*k.fy))*180/Math.PI,k.width/k.height,Math.max(.02,d*.055),Math.max(1000,d*30));
  camera.zoom=info.overscan||1.20;
  camera.updateProjectionMatrix();
  const scale=info.travelScale||d,expanded=!!info.travelScale;
  const points=new THREE.Scene(),solids=new THREE.Scene(),surfaces=new THREE.Scene();
  const raw=await fetch(url+'/cloud');if(!raw.ok)throw Error('The room point cloud is unavailable.');
  const cloud=new Float32Array(await raw.arrayBuffer()),pos=[],colors=[],color=new THREE.Color();
  const backing=new THREE.Scene(),layers=buildBackdrop(cloud,k);
  layers.position.copy(home);layers.quaternion.copy(rotation);backing.add(layers);
  const rear=layers.children[0].geometry,fillGeometry=new THREE.BufferGeometry();
  fillGeometry.setAttribute('position',rear.getAttribute('position'));
  fillGeometry.setAttribute('color',rear.getAttribute('color'));
  const fillPoints=new THREE.Points(fillGeometry,new THREE.PointsMaterial({
    size:2.6,sizeAttenuation:false,vertexColors:true,depthWrite:false
  }));
  fillPoints.position.copy(home);fillPoints.quaternion.copy(rotation);
  const hiddenPoints=new THREE.Scene();hiddenPoints.add(fillPoints);
  gl.autoClear=false;
  for(let i=0;i<cloud.length;i+=6){
    pos.push(cloud[i],cloud[i+1],cloud[i+2]);color.setRGB(cloud[i+3],cloud[i+4],cloud[i+5],THREE.SRGBColorSpace);
    colors.push(color.r,color.g,color.b);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const order=Array.from({length:pos.length/3},(_,i)=>i).sort((a,b)=>pos[a*3+2]-pos[b*3+2]);geometry.setIndex(order);
  const dot=new THREE.Points(geometry,new THREE.PointsMaterial({size:3,sizeAttenuation:false,vertexColors:true}));
  dot.position.copy(home);dot.quaternion.copy(rotation);points.add(dot);
  let spark,splatDots,fadeStart=null,recording=false,loaded=false,epoch=performance.now();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const offset=new THREE.Vector2(),target=new THREE.Vector2(),touch=document.querySelector('.panel');
  touch.onpointerdown=ev=>{touch.setPointerCapture(ev.pointerId);touch.focus();};
  touch.onpointermove=ev=>{if(!touch.hasPointerCapture(ev.pointerId))return;target.x=THREE.MathUtils.clamp(target.x+ev.movementX/160,-1,1);target.y=THREE.MathUtils.clamp(target.y-ev.movementY/180,-1,1);};
  touch.onkeydown=ev=>{const v={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,.2],ArrowDown:[0,-.2]}[ev.key];if(v){ev.preventDefault();target.set(THREE.MathUtils.clamp(target.x+v[0],-1,1),THREE.MathUtils.clamp(target.y+v[1],-1,1));}};
  const local=new THREE.Vector3(),aim=new THREE.Vector3(),doorway=home.clone(),doorRotation=rotation.clone(),basis=rotation.clone(),origin=home.clone();
  function pose(x,y,z){
    const travel=fadeStart===null?0:reduced?1:smooth((performance.now()-fadeStart)/6500);
    origin.lerpVectors(home,doorway,travel);basis.slerpQuaternions(rotation,doorRotation,travel);
    aim.set(0,0,-d).applyQuaternion(basis).add(origin);
    if(info.focus)aim.lerp(local.fromArray(info.focus).applyQuaternion(rotation).add(home),.55);
    camera.position.copy(local.set(x*scale,y*scale,z*scale).applyQuaternion(basis).add(origin));
    camera.up.set(0,1,0).applyQuaternion(basis);camera.lookAt(aim);camera.updateMatrixWorld();
  }
  function drawBacking(brightness,showPoints){
    for(const layer of layers.children)layer.material.color.setScalar(brightness);
    gl.clear();
    gl.render(backing,camera);
    // Test inferred samples against the first view's surfaces. As the camera
    // moves, only samples uncovered behind the original silhouette appear.
    if(showPoints)gl.render(hiddenPoints,camera);
    // Measured points, mesh and splats always take priority over inferred color.
    gl.clearDepth();
  }
  function draw(target,mix){
    const {width,height}=target.canvas;
    if(mix<1){
      drawBacking(.16,true);
      gl.render(points,camera);target.drawImage(gl.domElement,0,0,width,height);
    }
    if(mix>0){
      drawBacking(1,false);
      if(expanded&&surfaces.children.length){
        // Use the opaque mesh depth when blending the nearer Gaussian surfaces.
        gl.render(surfaces,camera);gl.render(solids,camera);
      }else{
        gl.render(solids,camera);
        if(surfaces.children.length){
        gl.clearDepth();gl.render(surfaces,camera);
        }
      }
      target.globalAlpha=mix;target.drawImage(gl.domElement,0,0,width,height);target.globalAlpha=1;
    }
  }
  function animate(t){
    requestAnimationFrame(animate);if(recording||document.hidden)return;
    const s=(t-epoch)*.001;offset.lerp(target,.1);
    geometry.setDrawRange(0,reduced?order.length:Math.ceil(order.length*smooth(.06+s/3)));
    const elapsed=fadeStart===null?0:t-fadeStart;
    if(expanded){
      const sway=reduced?0:.064*Math.sin(s*.42);
      const rise=reduced?0:.018*Math.sin(s*.32);
      const advance=reduced?0:.04*(1-Math.exp(-s/8))+.15*(1-Math.exp(-elapsed/9000));
      pose(offset.x*.13+sway,offset.y*.06+rise,-advance);
    }else pose(offset.x*.058+(reduced?0:.018*Math.sin(s*.45)),offset.y*.024,reduced?0:-.075*(1-Math.exp(-s/16)));
    if(splatDots){const swap=smooth(elapsed/(reduced?100:1500));dot.material.opacity=1-swap;splatDots.material.opacity=swap;}
    const mix=fadeStart===null?0:smooth((elapsed-(reduced?100:1500))/(reduced?250:5500));
    draw(ctx,mix);
    if(mix===1&&!screen.dataset.revealed){screen.dataset.revealed='true';performance.mark('room-revealed');}
  }
  requestAnimationFrame(animate);
  async function exportGif(){
    const tile=document.createElement('canvas');tile.width=info.hasGeometry?360:240;tile.height=info.hasGeometry?640:429;
    const {columns,rows}=roomFilm,count=columns*rows;
    const strip=document.createElement('canvas');strip.width=tile.width*columns;strip.height=tile.height*rows;
    const tileCtx=tile.getContext('2d'),stripCtx=strip.getContext('2d');
    try{
      for(let i=0;i<count;i++){
        const t=i/(count-1),a=Math.PI*2*i/count;
        recording=true;
        pose((expanded?.20:.085)*Math.sin(a),(expanded?.048:.02)*Math.sin(a*2),-(expanded?.24:.12)*t);
        await spark.update({scene:solids,camera});
        draw(tileCtx,smooth((t-.025)/.23));stripCtx.drawImage(tile,i%columns*tile.width,Math.floor(i/columns)*tile.height);
        recording=false;
        await new Promise(requestAnimationFrame);
      }
    }finally{recording=false;}
    const sheet=await recordCard({plate:tile,depth:new Uint8Array(360*640).fill(76),film:strip});
    await json('/api/visits/'+id+'/room-strip',{method:'POST',body:sheet});
  }
  function download(){const a=$('download');a.href=url+'/gif';a.hidden=false;}
  async function showRoom(state){
    if(loaded)return;loaded=true;$('start').hidden=true;$('status').textContent='Revealing the room…';
    info.hasGeometry=state.hasGeometry;
    if(state.hasGeometry){
      const model=await new GLTFLoader().loadAsync(url+'/surfaces.glb');
      const calibration=model.scene.userData;
      if(calibration.doorwayPosition&&calibration.doorwayQuaternion){
        doorway.fromArray(calibration.doorwayPosition);doorRotation.fromArray(calibration.doorwayQuaternion);
      }
      surfaces.add(model.scene);
    }
    spark=new SparkRenderer({renderer:gl,enableLod:false,maxPixelRadius:48,depthTest:true});solids.add(spark);
    const mesh=new SplatMesh({url:url+'/room.spz'});solids.add(mesh);await mesh.initialized;
    // As soon as Atlas delivers the file, use centers from the actual Gaussian
    // reconstruction for the point stage. Both passes use the same camera.
    const centers=[],paint=[];
    const stride=Math.max(1,Math.ceil(mesh.numSplats/48000));
    mesh.forEachSplat((i,p,sc,q,alpha,c)=>{
      if(i%stride||alpha<.07)return;
      centers.push(p.x,p.y,p.z);paint.push(c.r,c.g,c.b);
    });
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(centers,3));g.setAttribute('color',new THREE.Float32BufferAttribute(paint,3));
    splatDots=new THREE.Points(g,new THREE.PointsMaterial({size:2.8,sizeAttenuation:false,vertexColors:true,transparent:true,opacity:0,depthWrite:false}));
    points.add(splatDots);dot.material.transparent=true;dot.material.depthWrite=false;dot.material.needsUpdate=true;
    await spark.update({scene:solids,camera});fadeStart=performance.now();
    while(!screen.dataset.revealed)await sleep(100);
    $('status').textContent='Drag to explore the room.';
    if(params.get('film')==='1')return;
    if(!state.gifCurrent){$('status').textContent='Recording the room keepsake…';await exportGif();}
    download();$('status').textContent='Drag to explore the room.';
  }
  async function poll(state){
    while(['views','splats'].includes(state.stage)){
      $('start').hidden=true;$('status').textContent=state.stage==='views'?`Atlas is generating ${state.viewCount} room views…`:'Atlas is reconstructing the Gaussian splats…';
      await sleep(2200);state=await json(url);
    }
    if(state.stage==='ready')return showRoom(state);
    $('start').hidden=false;$('start').disabled=false;$('start').textContent=state.stage==='paused'?'Resume room generation':'Generate Atlas room';
    $('status').textContent=state.error||('Point-cloud draft · '+state.credits+' Atlas credits to generate the room');
  }
  $('start').onclick=async()=>{try{$('start').disabled=true;await json(url+'/start',{method:'POST'});await poll(await json(url));}catch(e){$('status').textContent=e.message;$('start').disabled=false;}};
  await poll(info);
}
$('fullscreen').onclick=()=>document.querySelector('.bench').requestFullscreen().catch(e=>$('status').textContent=e.message);
main().catch(e=>{$('status').textContent=e.message;});
