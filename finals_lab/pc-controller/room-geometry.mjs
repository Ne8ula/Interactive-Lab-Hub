import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const execute=promisify(execFile);

async function cachedAsset(file,asset){
  try{return await readFile(file);}catch(e){if(e.code!=='ENOENT')throw e;}
  const url=new URL(asset.url);
  if(url.origin!=='https://storage.googleapis.com')throw Error('Unexpected Atlas geometry asset host.');
  const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(90000)});
  if(!response.ok)throw Error('Atlas geometry asset returned HTTP '+response.status);
  const bytes=Buffer.from(await response.arrayBuffer()),tmp=file+'.'+randomUUID()+'.tmp';
  await writeFile(tmp,bytes);await rename(tmp,file);return bytes;
}

async function loadView(frame,folder,i){
  const image=join(folder,i+'-color'),range=join(folder,i+'-depth');
  await Promise.all([cachedAsset(image,frame.imageAsset),cachedAsset(range,frame.depth.depthAsset)]);
  const k=frame.camera.intrinsics,e=frame.camera.extrinsics;
  if(e.coordinateSystem!=='rub'||!k.fx||!k.fy)throw Error('Invalid camera for surface reconstruction.');
  const settings={windowsHide:true,encoding:'buffer',maxBuffer:16e6};
  const probe=await execute('ffprobe',['-v','error','-show_entries','stream=pix_fmt,width,height','-of','json',range],settings);
  const desc=JSON.parse(probe.stdout).streams[0],fmt=desc.pix_fmt;
  if(!['grayf16le','grayf32le'].includes(fmt)||desc.width!==k.width||desc.height!==k.height)throw Error('Unaligned geometry depth.');
  const [decoded,picture,pixels]=await Promise.all([
    execute('ffmpeg',['-v','error','-i',range,'-pix_fmt',fmt,'-f','rawvideo','pipe:1'],settings),
    execute('ffmpeg',['-v','error','-i',image,'-vf',`scale=${k.width}:${k.height}`,'-frames:v','1','-q:v','2','-f','mjpeg','pipe:1'],settings),
    execute('ffmpeg',['-v','error','-i',image,'-vf',`scale=${k.width}:${k.height}`,'-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],settings)
  ]);
  const raw=decoded.stdout,depth=new Float32Array(k.width*k.height);
  for(let j=0;j<depth.length;j++){
    if(fmt==='grayf32le'){depth[j]=raw.readFloatLE(4*j);continue;}
    const bits=raw.readUInt16LE(2*j),ex=(bits>>10)&31,fr=bits&1023;
    if(!(bits&32768)&&ex!==31)depth[j]=ex?(1+fr/1024)*2**(ex-15):fr*2**-24;
  }
  const rot=rotationMatrix(e.quaternion);
  return {k,rot,eye:e.position,quaternion:e.quaternion,depth,rgb:pixels.stdout,texture:picture.stdout};
}
function rotationMatrix([x,y,z,w]){
  return [1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
}
function subjectRegion(anchor){
  if(!anchor?.focus)return ()=>false;
  const f=anchor.focus,mask=Buffer.from(f.mask,'base64'),{intrinsics:k,extrinsics:e}=anchor.frame.camera;
  const view={k,eye:e.position,rot:rotationMatrix(e.quaternion)};
  return p=>{
    const pixel=cameraPixel(view,p);
    if(!pixel||Math.abs(pixel[2]+f.pivot[2])>f.thickness)return false;
    const x=Math.round(pixel[0]/f.step),y=Math.round(pixel[1]/f.step);
    return x<f.cols&&y<f.rows&&mask[y*f.cols+x]===1;
  };
}

// All tests are in the other camera's forward-depth units. Reject samples
// across depth boundaries instead of stretching a triangle across empty space.
function cameraPixel(view,p){
  const {eye,rot:r,k}=view,x=p[0]-eye[0],y=p[1]-eye[1],z=p[2]-eye[2];
  const d=-(r[2]*x+r[5]*y+r[8]*z);
  if(!(d>0))return null;
  const u=k.cx+k.fx*(r[0]*x+r[3]*y+r[6]*z)/d,v=k.cy-k.fy*(r[1]*x+r[4]*y+r[7]*z)/d;
  if(u<0||u>=k.width-1||v<0||v>=k.height-1)return null;
  return [u,v,d];
}
function project(view,p){
  const xy=cameraPixel(view,p);
  if(!xy)return null;
  const [u,v,d]=xy,match=view.depth[Math.round(v)*view.k.width+Math.round(u)];
  return Math.abs(match-d)<=Math.max(.025,d*.022)?xy:null;
}
function fillMissingDepth(view,others){
  const {depth,rgb,k}=view,projected=new Float32Array(depth.length);
  for(const other of others){
    const {k:l,rot:r,eye}=other;
    for(let v=0;v<l.height;v++)for(let u=0;u<l.width;u++){
      const i=v*l.width+u,d=other.depth[i];if(!Number.isFinite(d)||d<=0)continue;
      const a=(u-l.cx)*d/l.fx,b=(l.cy-v)*d/l.fy;
      const xy=cameraPixel(view,[eye[0]+r[0]*a+r[1]*b-r[2]*d,eye[1]+r[3]*a+r[4]*b-r[5]*d,eye[2]+r[6]*a+r[7]*b-r[8]*d]);
      if(!xy)continue;
      const j=Math.round(xy[1])*k.width+Math.round(xy[0]);
      if(depth[j]>0||(projected[j]>0&&projected[j]<=xy[2]))continue;
      let diff=0;for(let c=0;c<3;c++)diff+=Math.abs(rgb[j*3+c]-other.rgb[i*3+c]);
      if(diff<=60)projected[j]=xy[2];
    }
  }
  const result=depth.slice();
  for(let i=0;i<result.length;i++)if(!(depth[i]>0)&&projected[i])result[i]=projected[i];
  // Bridge narrow EXR holes only when opposing observations agree in both
  // color and distance. Leave unbounded gaps to the splat.
  const pairs=[[1,0],[0,1],[1,1],[1,-1]];
  for(const radius of [1,2,4,8]){
    const previous=result.slice();
    for(let y=radius;y<k.height-radius;y++)for(let x=radius;x<k.width-radius;x++){
      const i=y*k.width+x;if(result[i]>0)continue;
      for(const [dx,dy] of pairs){
        const offset=radius*(dx+dy*k.width),a=i-offset,b=i+offset,da=previous[a],db=previous[b];
        if(!(da>0&&db>0)||Math.abs(da-db)>Math.max(.04,.05*Math.min(da,db)))continue;
        let diff=0;for(let c=0;c<3;c++)diff+=Math.abs(rgb[3*i+c]-(rgb[3*a+c]+rgb[3*b+c])/2);
        if(diff<72){result[i]=(da+db)/2;break;}
      }
    }
  }
  return {...view,depth:result};
}
function surface(view,views,earlier,insideSubject,doorway=false){
  const {k,eye,rot:r,depth}=view,points=[],uv=[],ds=[],indices=[],labels=[];
  const stride=doorway?2:3,cols=Math.ceil(k.width/stride),rows=Math.ceil(k.height/stride);
  const grid=new Int32Array(cols*rows).fill(-1);
  const occupied=new Uint8Array(cols*rows);
  const cells=[];
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const u=x*stride,v=y*stride,d=depth[v*k.width+u];
    if(!Number.isFinite(d)||d<=0)continue;
    const a=(u-k.cx)*d/k.fx,b=(k.cy-v)*d/k.fy;
    const p=[eye[0]+r[0]*a+r[1]*b-r[2]*d,eye[1]+r[3]*a+r[4]*b-r[5]*d,eye[2]+r[6]*a+r[7]*b-r[8]*d];
    const subject=insideSubject(p),required=subject?1:2;
    let support=0;
    const pixel=(v*k.width+u)*3;
    if(!doorway)for(const other of views){
      if(other===view)continue;
      const xy=project(other,p);
      if(!xy)continue;
      const j=3*(Math.round(xy[1])*other.k.width+Math.round(xy[0]));
      const mismatch=Math.abs(view.rgb[pixel]-other.rgb[j])+Math.abs(view.rgb[pixel+1]-other.rgb[j+1])+Math.abs(view.rgb[pixel+2]-other.rgb[j+2]);
      if(mismatch<=84&&++support===required)break;
    }
    if(!doorway&&support<required)continue;
    grid[y*cols+x]=ds.length;ds.push(d);labels.push(subject);points.push(...p);uv.push((u+.5)/k.width,(v+.5)/k.height);
  }
  function triangle(a,b,c,cell){
    if(Math.min(a,b,c)<0)return false;
    const near=Math.min(ds[a],ds[b],ds[c]);
    if(Math.max(ds[a],ds[b],ds[c])-near>Math.max(.025,near*(doorway?.08:.035)))return false;
    const p=[0,1,2].map(n=>(points[a*3+n]+points[b*3+n]+points[c*3+n])/3);
    for(const part of earlier){
      const xy=project(part.view,p);
      if(xy&&part.occupied[Math.floor(xy[1]/part.stride)*part.cols+Math.floor(xy[0]/part.stride)]===3)return false;
    }
    cells.push(cell);indices.push(a,b,c);return true;
  }
  for(let y=0;y<rows-1;y++)for(let x=0;x<cols-1;x++){
    const i=y*cols+x,a=grid[i],b=grid[i+1],c=grid[i+cols],d=grid[i+cols+1];
    if(a>=0&&d>=0&&(b<0||c<0||Math.abs(ds[a]-ds[d])<Math.abs(ds[b]-ds[c]))){
      triangle(a,d,b,i*2);triangle(a,c,d,i*2+1);
    }else{triangle(a,c,b,i*2);triangle(b,c,d,i*2+1);}
  }
  // An isolated patch of agreement in glass or foliage can float in space.
  // Keep only connected surface patches with enough supporting triangles.
  const parent=Int32Array.from({length:ds.length},(_,i)=>i);
  function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
  for(let i=0;i<indices.length;i+=3){
    const a=root(indices[i]);parent[root(indices[i+1])]=a;parent[root(indices[i+2])]=a;
  }
  const sizes=new Uint32Array(ds.length),retained=[],subjectIndices=[];
  for(let i=0;i<indices.length;i+=3)sizes[root(indices[i])]++;
  for(let i=0;i<indices.length;i+=3){
    if(sizes[root(indices[i])]<(doorway?4:32))continue;
    const cell=cells[i/3];occupied[cell>>1]|=1<<(cell&1);
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const group=Number(labels[a])+Number(labels[b])+Number(labels[c])>=2?subjectIndices:retained;
    group.push(a,b,c);
  }
  return {view,occupied,stride,cols,points:new Float32Array(points),uv:new Float32Array(uv),indices:new Uint32Array(retained),subjectIndices:new Uint32Array(subjectIndices),texture:view.texture};
}

// A standard GLB keeps the observed surfaces inspectable in ordinary 3D tools.
function glb(parts,subjectName){
  const j={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[]}],extensionsUsed:['KHR_materials_unlit'],materials:[],textures:[],images:[],bufferViews:[],accessors:[],buffers:[]};
  const chunks=[];let offset=0;
  function buffer(bytes){
    const index=j.bufferViews.length;j.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.byteLength});
    chunks.push(bytes);offset+=bytes.byteLength;
    const pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad;}return index;
  }
  function accessor(values,type,width,componentType,bounds={}){
    const i=j.accessors.length;j.accessors.push({bufferView:buffer(Buffer.from(values.buffer,values.byteOffset,values.byteLength)),componentType,count:values.length/width,type,...bounds});return i;
  }
  const subjectPrimitives=[];
  for(const {points,uv,indices,subjectIndices,texture} of parts){
    if(!indices.length&&!subjectIndices.length)continue;
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<points.length;i++){const n=i%3;min[n]=Math.min(min[n],points[i]);max[n]=Math.max(max[n],points[i]);}
    const index=j.materials.length;
    j.images.push({mimeType:'image/jpeg',bufferView:buffer(texture)});j.textures.push({source:index});
    j.materials.push({pbrMetallicRoughness:{baseColorTexture:{index},metallicFactor:0,roughnessFactor:1},extensions:{KHR_materials_unlit:{}}});
    const attributes={POSITION:accessor(points,'VEC3',3,5126,{min,max}),TEXCOORD_0:accessor(uv,'VEC2',2,5126)};
    for(const [group,target] of [[indices,j.meshes[0].primitives],[subjectIndices,subjectPrimitives]]){
      if(group.length)target.push({attributes,indices:accessor(group,'SCALAR',1,5125),material:index});
    }
  }
  if(!j.meshes[0].primitives.length){j.meshes=[];j.nodes=[];j.scenes[0].nodes=[];}
  if(subjectPrimitives.length){
    j.scenes[0].nodes.push(j.nodes.length);j.nodes.push({name:subjectName,mesh:j.meshes.length});
    j.meshes.push({name:subjectName,primitives:subjectPrimitives});
  }
  j.scenes[0].extras={doorwayPosition:parts[0].view.eye,doorwayQuaternion:parts[0].view.quaternion};
  j.buffers.push({byteLength:offset});const json=Buffer.from(JSON.stringify(j)),jsonLen=Math.ceil(json.length/4)*4;
  const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+jsonLen+offset,8);header.writeUInt32LE(jsonLen,12);header.write('JSON',16);
  const bin=Buffer.alloc(8);bin.writeUInt32LE(offset);bin.write('BIN\0',4);
  return Buffer.concat([header,json,Buffer.alloc(jsonLen-json.length,32),bin,...chunks]);
}
export async function buildRoomGeometry(folder,frames,home,anchor){
  const cache=join(folder,'geometry-views');await mkdir(cache,{recursive:true});
  const views=[];
  for(let i=0;i<frames.length;i++)views.push(await loadView(frames[i],cache,i));
  await writeFile(join(cache,'cameras.json'),JSON.stringify(frames.map(f=>f.camera)));
  views.sort((a,b)=>Math.hypot(...a.eye.map((v,i)=>v-home[i]))-Math.hypot(...b.eye.map((v,i)=>v-home[i])));
  const parts=[],file=join(folder,'room-surfaces.glb');
  // The nearest generated camera supplies a continuous depth surface for
  // its own sightline. Extra cameras may fill disocclusions only by consensus.
  const insideSubject=subjectRegion(anchor);
  if(views.length)parts.push(surface(fillMissingDepth(views[0],views.slice(1)),views,[],insideSubject,true));
  for(const view of views.slice(1))parts.push(surface(view,views,parts,insideSubject));
  const triangles=parts.reduce((sum,p)=>sum+(p.indices.length+p.subjectIndices.length)/3,0);
  if(!triangles)return 0;
  const temporary=file+'.'+randomUUID()+'.tmp';await writeFile(temporary,glb(parts,anchor?.focus?.name));await rename(temporary,file);
  return triangles;
}
