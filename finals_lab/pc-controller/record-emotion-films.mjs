import {createRequire} from 'node:module';
import {link,mkdtemp,mkdir,rm,rmdir,stat,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {execute} from './live.mjs';
import scenes from './emotion-scenes.json' with {type:'json'};

const base='http://127.0.0.1:'+Number(process.env.DOOR_PREVIEW_PORT||4317);
const output=fileURLToPath(new URL('../output/anywhere-door-films/',import.meta.url));
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.DOOR_PLAYWRIGHT_MODULE||'playwright-core');
const labels=process.argv.slice(2);
if(labels.some(label=>!scenes.some(scene=>scene.label===label)))throw Error('Unknown room label.');

// Record only the portrait drawing surface. Start on its first painted frame
// and measure the reveal from the viewer's own completion event.
function installCapture(){
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(...args){
    const result=draw.apply(this,args);
    if(this.canvas.id!=='view')return result;
    CanvasRenderingContext2D.prototype.drawImage=draw;
    const canvas=this.canvas,stream=canvas.captureStream(24);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:6000000});
    const chunks=[];
    recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    recorder.onstop=()=>{
      stream.getTracks().forEach(track=>track.stop());
      const reader=new FileReader();
      reader.onload=()=>{window.doorFilmPayload=reader.result.split(',')[1];};
      reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));
    };
    recorder.start(1000);
    const start=performance.now();
    const observer=new MutationObserver(()=>{
      if(canvas.dataset.revealed!=='true')return;
      observer.disconnect();
      window.doorFilmRoomAt=(performance.now()-start)/1000;
      setTimeout(()=>recorder.stop(),15250);
    });
    observer.observe(canvas,{attributes:true,attributeFilter:['data-revealed']});
    return result;
  };
}

async function record(browser,room){
  const page=await browser.newPage({reducedMotion:'no-preference'});
  const scratch=await mkdtemp(join(tmpdir(),'anywhere-door-film-'));
  const pending=join(output,'.'+room.label+'-'+randomUUID()+'.pending.mp4');
  try {
    await page.addInitScript(installCapture);
    await page.goto(base+room.viewer+'&entrance='+room.label+'&film=1');
    await page.waitForFunction(()=>!!window.doorFilmPayload,null,{timeout:180000});
    const {payload,roomAt}=await page.evaluate(()=>({payload:window.doorFilmPayload,roomAt:window.doorFilmRoomAt}));
    if(!Number.isFinite(roomAt)||roomAt<23)throw Error('The full entrance and reveal were not captured.');
    const raw=join(scratch,'canvas.webm');
    await writeFile(raw,Buffer.from(payload,'base64'));
    const metadata=JSON.stringify({kind:'anywhere-door-source',room:room.label,room_at:Number(roomAt.toFixed(3))});
    await execute('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',raw,'-an','-vf','fps=24,format=yuv420p','-c:v','libx264','-preset','veryfast','-crf','18','-movflags','+faststart','-metadata','comment='+metadata,pending],{windowsHide:true});
    const probe=await execute('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height:format=duration','-of','json',pending],{windowsHide:true});
    const {streams:[stream],format}=JSON.parse(probe.stdout);
    if(stream.codec_name!=='h264'||stream.width!==720||stream.height!==1280||Number(format.duration)<roomAt+14.9)
      throw Error('Portrait film timing or format differs from the viewer.');
    try{await link(pending,join(output,room.label+'.mp4'));}
    catch(error){if(error.code!=='EEXIST')throw error;}
    console.log(room.label,'· H.264 · room fully revealed at',roomAt.toFixed(3),'s');
  } finally {
    await page.close();
    await rm(join(scratch,'canvas.webm'),{force:true});
    await rmdir(scratch);
    await rm(pending,{force:true});
  }
}

await mkdir(output,{recursive:true});
const remaining=new Set(labels.length?labels:scenes.map(s=>s.label));
for(const label of remaining){
  try{if((await stat(join(output,label+'.mp4'))).size)remaining.delete(label);}
  catch(error){if(error.code!=='ENOENT')throw error;}
}
const browser=await chromium.launch({executablePath:process.env.DOOR_CHROME_PATH||undefined,
  args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
try{
  while(remaining.size){
    const response=await fetch(base+'/api/emotion-scenes');
    if(!response.ok)throw Error('The emotion room collection is unavailable.');
    const catalog=await response.json();
    const next=catalog.find(r=>remaining.has(r.label)&&r.stage==='ready');
    if(!next){
      if(catalog.some(r=>remaining.has(r.label)&&r.stage==='paused'&&r.error))throw Error('Resume the paused Atlas build before recording.');
      await sleep(5000);continue;
    }
    await record(browser,next);remaining.delete(next.label);
  }
}finally{await browser.close();}
