import http from 'node:http';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { execute, generate, liveConfig } from './live.mjs';
import { compare } from './compare.mjs';
import {roomFilm} from './vision.mjs';
import {roomHandler,roomMedia,fullRoomCredits} from './atlas-room.mjs';
import {emotionCollection} from './emotion-scenes.mjs';

const root=fileURLToPath(new URL('./',import.meta.url));
const school = process.argv.includes('--school');
if (!school) try { process.loadEnvFile(join(root,'.env')); } catch (error) { if(error.code!=='ENOENT') throw error; }
const data=join(root,school && existsSync(join(root,'school-rooms')) ? 'school-rooms' : '.visits');
if (school && !existsSync(join(data,'visits.sqlite'))) throw Error('Extract the complete Anywhere-Door-School.zip to load the saved rooms.');
if (!school) await mkdir(data,{recursive:true});
const db=new DatabaseSync(join(data,'visits.sqlite'), {readOnly:school});
if (!school) {
  db.exec("CREATE TABLE IF NOT EXISTS reservations(id TEXT PRIMARY KEY, credits INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS visits(id TEXT PRIMARY KEY, place TEXT, mode TEXT, started INTEGER, status TEXT, message TEXT)");
  db.prepare("UPDATE visits SET status='failed',message='Preview server restarted. Start a new visit.' WHERE status='preparing'").run();
}
const port=Number(process.env.DOOR_PREVIEW_PORT || 4317);
const origin='http://127.0.0.1:'+port;
const rooms=roomHandler(db,data,{readOnly:school});
const collection=emotionCollection(db,data,rooms);
const schoolVisits = new Set(school ? collection.catalog().filter(r=>r.viewer).map(r=>r.viewer.split('=')[1]) : []);
if (school && schoolVisits.size !== 24) throw Error('The school gallery needs all 24 saved rooms. Extract the complete school ZIP.');
const assets=new Map([['/','index.html'],['/app.js','app.js'],['/scene.js','scene.js'],['/entrance.js','entrance.js'],['/style.css','style.css'],['/vision.mjs','vision.mjs']]);
const types={html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',css:'text/css',jpg:'image/jpeg',gif:'image/gif',bin:'application/octet-stream'};
assets.set('/card-client.js','card-client.js');
assets.set('/door-finish.js','door-finish.js');
assets.set('/room','room.html');
assets.set('/new','index.html');
assets.set('/card-assets/room.js','keepsake/dist/room.js');
assets.set('/landing-pages/dark-souls-holo-card-cindermane.html','keepsake/dist/cindermane.html');
assets.set('/landing-pages/dark-souls-holo-card.html','keepsake/vendor/public/landing-pages/dark-souls-holo-card.html');
for(const file of ['runtime.js','host.js','host.css'])assets.set('/card-assets/'+file,'keepsake/dist/'+file);
assets.set('/entrances','entrances.html');
assets.set('/compare','compare.html');
assets.set('/film-references.jpg','../docs/film-references.jpg');
for(const file of ['point-passage.js','sample.js'])assets.set('/'+file,file);
for(const name of ['tidal-hall','observatory','winter-garden','sunburst-garden']){
  for(const suffix of ['.jpg','-depth.png']){
    const file='sample/'+name+suffix;
    assets.set('/'+file,file);
  }
}
types.png='image/png';
const tasks=new Map();
const encodes=new Set();
const setStatus=(id,state,msg='')=>db.prepare('UPDATE visits SET status=?,message=? WHERE id=?').run(state,msg,id);
function escape(value) { return value.replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';'); }
async function body(req,limit) {
  const chunks=[]; let n=0;
  for await(const chunk of req){n+=chunk.length;if(n>limit)throw Error('Request too large.');chunks.push(chunk);}
  return Buffer.concat(chunks);
}
http.createServer(async(req,res)=>{
  const send=(code,value,type='application/json')=>{res.writeHead(code,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(type==='application/json'?JSON.stringify(value):value);};
  try {
    if(req.headers.host!==new URL(origin).host || (req.method==='POST' && req.headers.origin!==origin)) return send(403,{error:'Use the local preview.'});
    const requested=new URL(req.url,origin),path=requested.pathname;
    if (school) {
      if (req.method !== 'GET') return send(405,{error:'The school gallery is read-only.'});
      if (path==='/' || path==='/new') {res.writeHead(302,{Location:'/rooms'});return res.end();}
      const id=path.match(/^\/api\/rooms\/([^/]+)/)?.[1];
      const gallery=path==='/rooms'||path.startsWith('/rooms/')||path==='/api/emotion-scenes';
      if (!(gallery || (id && schoolVisits.has(id)) || ['/room','/style.css','/card-assets/room.js','/favicon.ico'].includes(path))) return send(404,{error:'Open the school gallery at /rooms.'});
    }
    if(req.method==='GET' && (path==='/rooms'||path.startsWith('/rooms/')||path==='/api/emotion-scenes'))
      return await collection.handle(path,send,url=>{res.writeHead(302,{Location:url});res.end();});
    if(path==='/api/room'||path.startsWith('/api/rooms/'))return await rooms.handle(req.method,path,send);
    if(req.method==='GET'&&path==='/'&&(!requested.searchParams.has('sample')||requested.searchParams.get('sample')==='garden'))return send(200,await readFile(join(root,'room.html')),types.html);
    if(path==='/api/comparison' || path==='/api/comparison/image')return await compare(req.method,path,send,data);
    if(req.method==='GET' && assets.has(path)){
      if(path.startsWith('/card-assets/'))res.setHeader('Access-Control-Allow-Origin','*');
      const file=assets.get(path);return send(200,await readFile(join(root,file)),types[file.split('.').pop()]);
    }
    if(req.method==='GET' && /^\/card-media\/[a-f0-9]{64}\.(webp|woff2)$/.test(path)){
      const bytes=await readFile(join(root,'keepsake/media',path.slice('/card-media/'.length)));
      res.setHeader('Access-Control-Allow-Origin','*');
      return send(200,bytes,path.endsWith('.webp')?'image/webp':'font/woff2');
    }
    if(req.method==='GET' && path==='/api/config') return send(200,{live:liveConfig(),roomCredits:fullRoomCredits()});
    if(req.method==='POST' && path==='/api/visits'){
      const {place,mode}=JSON.parse((await body(req,96*1024)).toString());
      if(!['study','live'].includes(mode) || typeof place!=='string'||!place.trim()||place.length>12000) return send(400,{error:'Enter a destination of up to 12,000 characters.'});
      if(mode==='live' && !liveConfig()) return send(503,{error:'Configure the image provider and the Atlas key and rate first.'});
      if(mode==='live' && tasks.size) return send(409,{error:'Another generation is running.'});
      const id=randomUUID(), started=Date.now(), title=place.trim();
      const folder=join(data,id);
      db.exec('BEGIN IMMEDIATE');
      try{
        if(mode==='live'&&!rooms.reserveVisit(id)){
          db.exec('ROLLBACK');return send(409,{error:'The remaining Atlas allowance cannot cover this room.'});
        }
        db.prepare('INSERT INTO visits VALUES(?,?,?,?,?,?)').run(id,title,mode,started,mode==='study'?'ready':'preparing',mode==='live'?'Preparing the scene brief…':'');
        db.exec('COMMIT');
      }catch(error){db.exec('ROLLBACK');throw error;}
      try{await mkdir(folder);}catch(error){rooms.failVisit(id,'Could not create the visit folder.');throw error;}
      if(mode==='live'){
        const stop=new AbortController(); tasks.set(id,stop);
        const timer=setTimeout(()=>stop.abort(),600000);
        generate({id,place:title},folder,stop.signal,(message,depth)=>{
          if(depth)db.prepare("UPDATE rooms SET stage='depth' WHERE id=?").run(id);
          setStatus(id,'preparing',message);
        }).then(()=>rooms.beginRoom(id,title)).catch(error=>{
          // CLI errors may contain prompts or credentials. Only expose short operational feedback.
          const msg=stop.signal.aborted?'Visit ended or the ten-minute reference deadline elapsed.':error.cmd?'The image provider or media converter failed. Check the controller settings.':error.message;
          rooms.failVisit(id,msg.slice(0,180));
        }).finally(()=>{clearTimeout(timer);tasks.delete(id);});
      }
      return send(201,{id,place:title,started,mode});
    }
    const route=path.match(/^\/(api\/visits|v)\/([a-f0-9-]{36})(?:\/(color.jpg|depth.bin|sway.gif|strip|room-strip|close))?$/);
    if(!route) return send(404,{error:'Page not found.'});
    const [,group,id,file]=route, visit=db.prepare('SELECT * FROM visits WHERE id=?').get(id);
    if(!visit)return send(404,{error:'Visit not found.'});
    const folder=join(data,id);
    if(group==='v'&&(visit.mode==='live'||visit.place.toLowerCase()==='the winter garden')){
      if(!file){res.writeHead(302,{Location:'/room'+(visit.mode==='live'?'?visit='+id:'')});return res.end();}
      if(file==='sway.gif'&&visit.mode==='live')return await rooms.handle('GET','/api/rooms/'+id+'/gif',send);
      return send(404,{error:'Open the 3D room to view its keepsake.'});
    }
    if(req.method==='GET' && !file && group==='api/visits')return send(200,visit);
    if(req.method==='POST' && group==='api/visits' && file==='close'){
      const closing=JSON.parse((await body(req,256)).toString());
      tasks.get(id)?.abort();
      if(!closing.hasView && visit.status==='preparing')rooms.failVisit(id,'Door closed before the view arrived.');
      return send(200,{closed:true});
    }
    if(req.method==='POST' && group==='api/visits' && (file==='strip'||file==='room-strip')){
      const isRoom=file==='room-strip';
      const media=isRoom?await roomMedia(folder):null,geometry=media?.hasGeometry;
      const output=media?.output??'sway.gif';
      if(visit.mode==='live'&&!isRoom)return send(409,{error:'Record the reconstructed Atlas room first.'});
      if(isRoom&&db.prepare('SELECT stage FROM rooms WHERE id=?').get(id)?.stage!=='ready')return send(409,{error:'Atlas room is not ready.'});
      if(visit.status!=='ready' || encodes.has(id)) return send(409,{error:'Keepsake is busy.'});
      if(media?.gifCurrent)return send(200,{ready:true});
      if(!isRoom){try {await stat(join(folder,output));return send(200,{ready:true});}catch(e){if(e.code!=='ENOENT')throw e;}}
      encodes.add(id);
      try {
        const {columns,rows,fps}=isRoom?roomFilm:{columns:6,rows:6,fps:10};
        const width=columns*(geometry?360:240),height=rows*(geometry?640:429);
        const png=await body(req,width*height*4+1024*1024);
        if(png.length<24 || png.readUInt32BE(0)!==0x89504e47 || png.readUInt32BE(16)!==width || png.readUInt32BE(20)!==height) return send(400,{error:'Invalid keepsake sheet.'});
        await writeFile(join(folder,'sheet.png'),png);
        const filter=`untile=${columns}x${rows},settb=1/${fps},setpts=N,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=sierra2_4a`;
        await execute('ffmpeg',['-v','error','-y','-i',join(folder,'sheet.png'),'-filter_complex',filter,'-r',String(fps),'-loop','0',join(folder,'pending.gif')],{windowsHide:true,timeout:90000});
        await rename(join(folder,'pending.gif'),join(folder,output));
        if(isRoom)await collection.exportKeepsake(id);
        return send(200,{ready:true});
      } finally {encodes.delete(id);}
    }
    if(req.method==='GET' && file && ['color.jpg','depth.bin','sway.gif'].includes(file)){
      if(visit.mode==='live')return send(404,{error:'Open the reconstructed room to view this visit.'});
      if(file==='sway.gif' && new URL(req.url,origin).searchParams.has('save'))res.setHeader('Content-Disposition','attachment; filename="anywhere-door.gif"');
      try{return send(200,await readFile(join(folder,file)),types[file.split('.').pop()]);}catch(e){if(e.code!=='ENOENT')throw e;return send(404,{error:'Still preparing.'});}
    }
    if(req.method==='GET' && group==='v' && !file){
      let ready=true;try{await stat(join(folder,'sway.gif'));}catch{ready=false;}
      const title=escape(visit.place);
      const card= `<div class="card-stage"><div id="door-card" data-sample="${visit.mode==='study'?title:''}"></div><img id="saved-card" src="/v/${id}/sway.gif" alt="Your animated door keepsake"></div>
        <a class="button" href="/v/${id}/sway.gif?save">Save GIF</a><script type="module" src="/card-assets/host.js"></script>`;
      return send(200,'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+(!ready && visit.status!=='failed'?'<meta http-equiv="refresh" content="4">':'')+'<link rel="stylesheet" href="/card-assets/host.css"><link rel="stylesheet" href="/style.css"><title>'+title+'</title><main class="souvenir"><h1>'+title+'</h1>'+(ready?card:visit.status==='failed'?'<p>This visit ended before the view was ready.</p>':'<p>Your keepsake is developing.</p>')+'</main></html>',types.html);
    }
    return send(404,{error:'Page not found.'});
  } catch(error){console.error(error.name, String(error.code||''));send(400,{error:'The preview could not complete this request.'});}
}).listen(port,'127.0.0.1',()=>{
  console.log('Door preview '+origin);
  if(school){
    console.log('School gallery '+origin+'/rooms  (Ctrl+C to stop)');
    if(process.platform==='darwin' && process.argv.includes('--open'))spawn('open',[origin+'/rooms']).on('error',()=>console.log('Open the URL above in your browser.'));
  } else if(process.argv.includes('--build-collection'))collection.build().catch(error=>{
    console.error('Collection paused:',error.cmd?'Reference media conversion failed.':error.message);
  });
});
