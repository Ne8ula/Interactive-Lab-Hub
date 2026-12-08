import {readFile,writeFile,rename,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {setTimeout as delay} from 'node:timers/promises';
import {execute} from './live.mjs';
import {buildRoomGeometry} from './room-geometry.mjs';
import {reconstructionPrompt} from './scene-brief.mjs';
import {cloudStep} from './vision.mjs';
import {fetchAtlas} from './atlas-fetch.mjs';

const api='https://api.atlas.worldlabs.ai/api/v2';
// Atlas Studio rate card, 2026-11-30. One multi-target RGBD task and one draft.
const viewCount=12, credits=50+(viewCount-1)*10+500;
export const fullRoomCredits=()=>credits+Number(process.env.ATLAS_RGBD_CREDITS);
const operations=new Map(), anchors=new Map();
async function save(file,data){
  const temporary=file+'.'+randomUUID()+'.tmp';
  await writeFile(temporary,data);await rename(temporary,file);
}
async function atlas(path,body,key){
  const headers={'WLT-Api-Key':process.env.WLT_API_KEY};
  if(body){headers['Content-Type']='application/json';headers['Idempotency-Key']=key;}
  const r=await fetchAtlas(api+path,{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,redirect:'error'});
  if(!r.ok)throw Error('Atlas returned HTTP '+r.status+'.');
  return r.json();
}
function posed(frame){
  if(!frame?.imageAsset?.assetId||!frame.depth?.depthAsset?.assetId||!frame.camera)throw Error('Atlas did not return a complete posed RGBD view.');
  return {camera:frame.camera,imageAsset:{assetId:frame.imageAsset.assetId},depth:{depthAsset:{assetId:frame.depth.depthAsset.assetId}}};
}
// Grow a depth-connected silhouette from a point inside the identified object.
// The bounding box limits the search; the calibrated distances select the surface.
function locateSubject(subject,camera,depthAt){
  if(!subject)return null;
  const {intrinsics:k,extrinsics:e}=camera;
  const step=5,cols=Math.ceil(k.width/step),rows=Math.ceil(k.height/step);
  const depths=new Float32Array(cols*rows),mask=Buffer.alloc(depths.length);
  const [qx,qy,qz,qw]=e.quaternion;
  function height(x,y,d){
    return d*(2*(qx*qy+qz*qw)*(x-k.cx)/k.fx+(1-2*(qx*qx+qz*qz))*(k.cy-y)/k.fy-2*(qy*qz-qx*qw));
  }
  // A physical support surface often connects to the object's feet in RGBD.
  // Infer its height from the lower field, independent of the predicted box.
  const bins=new Map();let votes=0,peak=0,level=null;
  if(subject.raised!==false)for(let y=Math.floor(k.height*.78);y<k.height;y+=10)for(let x=10;x<k.width-10;x+=10){
    const d=depthAt(y*k.width+x);if(!Number.isFinite(d)||d<=0||d>5000)continue;
    const h=height(x,y,d),bin=Math.round(h/.04),n=(bins.get(bin)||0)+1;
    bins.set(bin,n);votes++;if(n>peak){peak=n;level=bin*.04;}
  }
  const floor=peak>votes*.2&&peak>40?level:null;
  const marginX=(subject.right-subject.left)*.18,marginY=(subject.bottom-subject.top)*.12;
  let seed=-1,best=Infinity;
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const u=x*step/k.width,v=y*step/k.height;
    if(u<subject.left-marginX||u>subject.right+marginX||v<subject.top-marginY||v>subject.bottom+marginY)continue;
    const d=depthAt(y*step*k.width+x*step);
    if(!Number.isFinite(d)||d<=0||d>5000)continue;
    if(floor!==null&&height(x*step,y*step,d)<floor+.055)continue;
    const i=y*cols+x;depths[i]=d;
    const delta=(u-subject.x)**2+(v-subject.y)**2;
    if(delta<best){best=delta;seed=i;}
  }
  if(seed<0||best>.015)return null;
  const z=depths[seed],width=(subject.right-subject.left)*k.width*z/k.fx;
  const thickness=Math.min(.55*z,Math.max(.06*z,width*1.25));
  const queue=[seed];mask[seed]=1;
  for(let at=0;at<queue.length;at++){
    const i=queue[at];
    for(const j of [i-cols,i+cols,i%cols?i-1:-1,i%cols<cols-1?i+1:-1]){
      if(!depths[j]||mask[j]||Math.abs(depths[j]-z)>thickness||Math.abs(depths[j]-depths[i])>Math.max(.035,.045*depths[i]))continue;
      mask[j]=1;queue.push(j);
    }
  }
  if(queue.length<12)return null;
  const u=seed%cols*step,v=Math.floor(seed/cols)*step;
  return {name:subject.name,pivot:[(u-k.cx)*z/k.fx,(k.cy-v)*z/k.fy,-z],thickness,step,cols,rows,mask:mask.toString('base64')};
}
export async function prepareAnchor(folder,{refreshSubject=false}={}){
  const file=join(folder,'room-anchor.json');
  if(!refreshSubject)try{const saved=JSON.parse(await readFile(file,'utf8'));if(saved.version===2)return saved;}catch(e){if(e.code!=='ENOENT')throw e;}
  const id=(await readFile(join(folder,'operation.txt'),'utf8')).trim();
  if(!/^[\w-]{1,128}$/.test(id))throw Error('Invalid source operation.');
  let frame;
  try{frame=posed(JSON.parse(await readFile(join(folder,'posed-frame.json'),'utf8')));}
  catch(error){if(error.code!=='ENOENT')throw error;frame=posed((await atlas('/operations/'+id)).response?.frames?.[0]);}
  const {intrinsics:k,extrinsics:e}=frame.camera;
  if(e.coordinateSystem!=='rub'||k.width!==720||k.height!==1280)throw Error('Unexpected room camera calibration.');
  const decode=async(name,format)=> (await execute('ffmpeg',['-v','error','-i',join(folder,name),'-frames:v','1','-pix_fmt',format,'-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:8e6,windowsHide:true})).stdout;
  const {stdout:format}=await execute('ffprobe',['-v','error','-show_entries','stream=pix_fmt','-of','csv=p=0',join(folder,'depth.exr')],{windowsHide:true});
  const native=format.trim();
  if(!['grayf16le','grayf32le'].includes(native))throw Error('Unsupported Atlas depth precision.');
  // A same-format decode preserves distances above one metre through FFmpeg.
  const [rgb,raw]=await Promise.all([decode('atlas-color','rgb24'),decode('depth.exr',native)]);
  function depthAt(i){
    if(native==='grayf32le')return raw.readFloatLE(i*4);
    const b=raw.readUInt16LE(i*2),ex=(b>>10)&31,fr=b&1023;
    if(b&32768||ex===31)return NaN;
    return ex===0?fr*2**-24:(1+fr/1024)*2**(ex-15);
  }
  const points=[],depths=[];
  for(let y=3;y<k.height;y+=cloudStep)for(let x=3;x<k.width;x+=cloudStep){
    const i=y*k.width+x,z=depthAt(i);
    if(!Number.isFinite(z)||z<=0||z>5000)continue;
    points.push((x-k.cx)*z/k.fx,(k.cy-y)*z/k.fy,-z,rgb[i*3]/255,rgb[i*3+1]/255,rgb[i*3+2]/255);depths.push(z);
  }
  if(!depths.length)throw Error('Source depth is empty.');
  depths.sort((a,b)=>a-b);
  let brief;
  try{brief=JSON.parse(await readFile(join(folder,'scene-brief.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const focus=locateSubject(brief?.subject,frame.camera,depthAt);
  const distance=depths[Math.floor(depths.length*.45)];
  const travelScale=Math.min(distance,focus?-focus.pivot[2]:distance,depths[Math.floor(depths.length*.12)]*1.65);
  const anchor={version:2,frame,distance,focus,travelScale,overscan:brief?.overscan};
  await save(join(folder,'rough-cloud.bin'),Buffer.from(new Float32Array(points).buffer));
  await save(file,JSON.stringify(anchor));return anchor;
}
function getAnchor(folder){
  if(!anchors.has(folder))anchors.set(folder,prepareAnchor(folder).catch(e=>{anchors.delete(folder);throw e;}));
  return anchors.get(folder);
}
function rotate(q,v){
  const [x,y,z,w]=q,[a,b,c]=v;
  const tx=2*(y*c-z*b),ty=2*(z*a-x*c),tz=2*(x*b-y*a);
  return [a+w*tx+y*tz-z*ty,b+w*ty+z*tx-x*tz,c+w*tz+x*ty-y*tx];
}
function multiply([x,y,z,w],[a,b,c,d]){
  return [w*a+x*d+y*c-z*b,w*b-x*c+y*d+z*a,w*c+x*b-y*a+z*d,w*d-x*a-y*b-z*c];
}
export function roomViews({frame,distance,focus,travelScale},count=viewCount){
  const {camera}=frame;
  const offsets=count===6
    ? [[-.08,0,0],[-.09,.012,-.065],[-.035,.02,-.13],[.035,.015,-.13],[.09,.005,-.065],[.08,0,0]]
    : [[0,0,-.022],[-.065,0,-.035],[-.13,.012,-.06],[-.095,.055,-.10],[-.04,.06,-.13],[.03,.045,-.15],[.095,.025,-.11],[.13,0,-.06],[.08,-.04,-.055],[.02,-.055,-.09],[-.055,-.04,-.09],[0,0,-.15]];
  return offsets.map(offset=>{
    if(count!==6&&travelScale){
      const target=focus?.pivot??[0,0,-distance];
      const [x,y,z]=offset.map((n,i)=>n*travelScale*[1.85,1.55,1.5][i]);
      const q=camera.extrinsics.quaternion,v=rotate(q,[x,y,z]);
      // Partly turn into the main subject, keeping the doorway view recognizable.
      const dx=x-target[0]*.55,dy=y-target[1]*.55,dz=z-target[2];
      const yaw=Math.atan2(dx,dz)/2,pitch=Math.atan2(-dy,Math.hypot(dx,dz))/2;
      const quaternion=multiply(multiply(q,[0,Math.sin(yaw),0,Math.cos(yaw)]),[Math.sin(pitch),0,0,Math.cos(pitch)]);
      return {...camera,extrinsics:{...camera.extrinsics,quaternion,position:camera.extrinsics.position.map((n,i)=>n+v[i])}};
    }
    const [x,y,z]=offset,q=camera.extrinsics.quaternion,v=rotate(q,offset.map(n=>n*distance));
    const yaw=Math.atan2(x,1+z)/2,pitch=Math.atan2(-y,Math.hypot(x,1+z))/2;
    const quaternion=count===6?q:multiply(multiply(q,[0,Math.sin(yaw),0,Math.cos(yaw)]),[Math.sin(pitch),0,0,Math.cos(pitch)]);
    return {...camera,extrinsics:{...camera.extrinsics,quaternion,position:camera.extrinsics.position.map((n,i)=>n+v[i])}};
  });
}
export async function roomMedia(folder){
  const modified=file=>stat(join(folder,file)).then(s=>s.mtimeMs,e=>{if(e.code==='ENOENT')return 0;throw e;});
  const mesh=await modified('room-surfaces.glb'),base=mesh?'room-surfaces':'room';
  const output=base+'-parallax.gif',legacy=base+'.gif';
  const time=await modified(output),gifCurrent=time>0&&time>=mesh;
  const legacyTime=gifCurrent?0:await modified(legacy);
  return {hasGeometry:!!mesh,output,gif:gifCurrent?output:legacy,gifCurrent,hasGif:gifCurrent||(legacyTime>0&&legacyTime>=mesh)};
}
export function roomHandler(db,directory,{readOnly=false}={}){
  if (!readOnly) {
    db.exec("CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, credits INTEGER NOT NULL, stage TEXT NOT NULL, views TEXT, splats TEXT, error TEXT)");
    if(!db.prepare('PRAGMA table_info(rooms)').all().some(c=>c.name==='view_count'))db.exec('ALTER TABLE rooms ADD COLUMN view_count INTEGER NOT NULL DEFAULT 6');
    if(!db.prepare('PRAGMA table_info(rooms)').all().some(c=>c.name==='depth_credits'))db.exec('ALTER TABLE rooms ADD COLUMN depth_credits INTEGER NOT NULL DEFAULT 0');
    db.exec("UPDATE rooms SET credits=CASE WHEN stage='depth' THEN depth_credits ELSE 0 END,stage='failed' WHERE stage IN ('reference','depth') AND id IN (SELECT id FROM visits WHERE status='failed')");
  }
  const lookup=id=>db.prepare('SELECT * FROM rooms WHERE id=?').get(id);
  async function run(id,folder,title){
    const prompt=await reconstructionPrompt(folder,title);
    const a=await getAnchor(folder);
    async function task(column,endpoint,body){
      let opId=lookup(id)[column];
      if(!opId){
        const result=await atlas('/tasks:'+endpoint,body,'door-room-v1-'+id+'-'+column);
        if(!/^[\w-]{1,128}$/.test(result.id))throw Error('Invalid Atlas operation.');
        opId=result.id;db.prepare('UPDATE rooms SET '+column+'=? WHERE id=?').run(opId,id);
      }
      for(;;){
        const op=await atlas('/operations/'+opId);
        if(op.done){
          if(op.error)throw Error('Atlas could not complete '+endpoint+'.');
          return op.response;
        }
        await delay(2400);
      }
    }
    const count=lookup(id).view_count;
    const views=await task('views','atlasGenerate',{contextFrames:[a.frame],targetCameras:roomViews(a,count),returnDepth:true,prompt,enhancePrompt:false});
    if(views.frames?.length!==count)throw Error('Atlas returned an incomplete set of room views.');
    db.prepare("UPDATE rooms SET stage='splats' WHERE id=?").run(id);
    async function surfaces(){
      try {await stat(join(folder,'room-surfaces.glb'));}
      catch(e){
        if(e.code!=='ENOENT')throw e;
        await buildRoomGeometry(folder,views.frames,a.frame.camera.extrinsics.position,a);
      }
    }
    const [splat,geometry]=await Promise.allSettled([
      task('splats','posedImages2Splats',{posedFrames:[a.frame,...views.frames.map(posed)],refine:false,prompt,enhancePrompt:false}),surfaces()
    ]);
    if(splat.status==='rejected')throw splat.reason;
    if(geometry.status==='rejected')throw geometry.reason;
    const result=splat.value;
    const url=new URL(result.draftSplat.url);
    if(url.origin!=='https://storage.googleapis.com')throw Error('Unexpected Atlas splat location.');
    const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(120000)});
    if(!r.ok)throw Error('Could not download the Atlas splat.');
    const bytes=Buffer.from(await r.arrayBuffer()),head=gunzipSync(bytes,{maxOutputLength:160*1024*1024});
    if(head.length<16||head.readUInt32LE(0)!==0x5053474e||!head.readUInt32LE(8))throw Error('Invalid Atlas SPZ.');
    await save(join(folder,'room.spz'),bytes);
    db.prepare("UPDATE rooms SET stage='ready',error=NULL WHERE id=?").run(id);
  }
  function resume(id,folder,title){
    if(operations.has(id))return operations.get(id);
    db.prepare("UPDATE rooms SET stage=CASE WHEN splats IS NULL THEN 'views' ELSE 'splats' END,error=NULL WHERE id=? AND stage='paused'").run(id);
    const job=run(id,folder,title).catch(e=>{
      db.prepare("UPDATE rooms SET stage='paused',error=? WHERE id=?").run(e.message.startsWith('Atlas')?e.message:'Room processing paused. Resume the existing job to reconnect.',id);
    }).finally(()=>operations.delete(id));operations.set(id,job);
    return job;
  }
  function reserveVisit(id){
    const depth=Number(process.env.ATLAS_RGBD_CREDITS),budget=Number(process.env.ATLAS_ROOM_BUDGET_CREDITS);
    if(!Number.isSafeInteger(budget)||!Number.isSafeInteger(depth)||depth<=0)return false;
    return !!db.prepare("INSERT INTO rooms(id,credits,stage,view_count,depth_credits) SELECT ?,?,'reference',?,? WHERE (SELECT COALESCE(SUM(credits),0) FROM rooms)+?<=?").run(id,credits+depth,viewCount,depth,credits+depth,budget).changes;
  }
  function beginRoom(id,place){
    db.exec('BEGIN IMMEDIATE');
    try{
      db.prepare("UPDATE visits SET status='ready',message='' WHERE id=?").run(id);
      db.prepare("UPDATE rooms SET stage='views' WHERE id=?").run(id);
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
    resume(id,join(directory,id),place);
  }
  function failVisit(id,message){
    db.exec('BEGIN IMMEDIATE');
    try{
      db.prepare("UPDATE visits SET status='failed',message=? WHERE id=? AND status='preparing'").run(message,id);
      db.prepare("UPDATE rooms SET credits=CASE WHEN stage='depth' THEN depth_credits ELSE 0 END,stage='failed' WHERE id=? AND stage IN ('reference','depth')").run(id);
      db.exec('COMMIT');
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  if (!readOnly) for(const row of db.prepare("SELECT rooms.id,visits.place FROM rooms JOIN visits ON rooms.id=visits.id WHERE visits.status='ready' AND rooms.stage IN ('views','splats')").all())resume(row.id,join(directory,row.id),row.place);
  async function handle(method,path,send){
    const visit=db.prepare("SELECT id,place FROM visits WHERE mode='live' AND status='ready' ORDER BY started DESC LIMIT 1").get();
    if(path==='/api/room')return send(visit?200:404,visit||{error:'No generated reference visit available.'});
    const m=path.match(/^\/api\/rooms\/([a-f0-9-]{36})(?:\/(cloud|room\.spz|surfaces\.glb|start|gif))?$/);
    if(!m)return send(404,{error:'Unknown room.'});
    const [,id,action]=m,source=db.prepare("SELECT place FROM visits WHERE id=? AND mode='live' AND status='ready'").get(id);
    if(!source)return send(404,{error:'Reference visit unavailable.'});
    const folder=join(directory,id),row=lookup(id);
    const {hasGeometry,hasGif,gif,gifCurrent}=await roomMedia(folder);
    if(method==='GET'&&['room.spz','surfaces.glb','gif'].includes(action)){
      if(row?.stage!=='ready')return send(409,{error:'Room is still generating.'});
      if((action==='gif'&&!hasGif)||(action==='surfaces.glb'&&!hasGeometry))return send(404,{error:'Room asset is not available yet.'});
      const file=action==='gif'?gif:action==='surfaces.glb'?'room-surfaces.glb':'room.spz';
      return send(200,await readFile(join(folder,file)),action==='gif'?'image/gif':'application/octet-stream');
    }
    const a=readOnly ? JSON.parse(await readFile(join(folder,'room-anchor.json'),'utf8')) : await getAnchor(folder);
    if(action==='cloud'&&method==='GET')return send(200,await readFile(join(folder,'rough-cloud.bin')),'application/octet-stream');
    if(action==='start'&&method==='POST'){
      const budget=Number(process.env.ATLAS_ROOM_BUDGET_CREDITS||0);
      if(!row && (!Number.isSafeInteger(budget)||!db.prepare("INSERT OR IGNORE INTO rooms(id,credits,stage,view_count) SELECT ?,?,'views',? WHERE (SELECT COALESCE(SUM(credits),0) FROM rooms)+?<=?").run(id,credits,viewCount,credits,budget).changes))return send(409,{error:'The authorized 3D room allowance is exhausted.'});
      if(row?.stage!=='ready')resume(id,folder,source.place);
      return send(202,{accepted:true});
    }
    if(!action&&method==='GET'){
      if(!readOnly && ['views','splats'].includes(row?.stage))resume(id,folder,source.place);
      return send(200,{stage:row?.stage||'idle',error:row?.error,camera:a.frame.camera,overscan:a.overscan,distance:a.distance,travelScale:a.travelScale,focus:a.focus?.pivot,credits:row?.credits??credits,viewCount:row?.view_count??viewCount,hasGeometry,hasGif,gifCurrent});
    }
    return send(405,{error:'Unsupported room request.'});
  }
  return {handle,reserveVisit,beginRoom,failVisit,resume};
}
