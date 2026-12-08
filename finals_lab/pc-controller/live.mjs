import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { referencedScenePrompt, portrait, overscan, displayRaster } from './vision.mjs';
import {openAISettings,requestScene,sceneReferences} from './openai-image.mjs';
import {imageBrief,atlasBrief,saveBrief} from './scene-brief.mjs';
import {fetchAtlas} from './atlas-fetch.mjs';

export const execute = promisify(execFile);
const atlas = 'https://api.atlas.worldlabs.ai/api/v2';
const imageModel = 'nano-banana-2-reference';

export function shadoSceneArgs(place) {
  const style=process.env.SHADO_STYLE_GET || fileURLToPath(new URL('../docs/film-references.jpg',import.meta.url));
  return ['--model',imageModel,'--ref',style,'--prompt',
    referencedScenePrompt(place),
    '--set','aspect_ratio='+portrait.aspectRatio,'--set','resolution=2K','--watermark','off'];
}
export function liveConfig() {
  const e = process.env;
  const price = Number(e.ATLAS_RGBD_CREDITS);
  const provider=e.DOOR_IMAGE_PROVIDER || 'openai';
  const configured=provider==='openai'?e.OPENAI_API_KEY:provider==='shado'&&e.SHADO_CANVAS&&Number(e.SHADO_MAX_USD)>0;
  return Boolean(e.WLT_API_KEY && configured &&
    Number.isSafeInteger(price) && price > 0 && price <= 5000);
}

async function download(asset, path, signal) {
  const url = new URL(asset.url);
  if (url.protocol !== 'https:' || url.hostname !== 'storage.googleapis.com') throw Error('Unexpected Atlas asset host.');
  const response = await fetch(url, { signal, redirect: 'error' });
  if (!response.ok) throw Error('Atlas asset download failed.');
  await writeFile(path, Buffer.from(await response.arrayBuffer()));
}

export async function generate(visit, folder, signal, progress) {
  const e = process.env;
    const settings=await openAISettings();
    const plan=await imageBrief(visit.place,settings,signal);
    progress('Painting the reference scene…');
    if((e.DOOR_IMAGE_PROVIDER || 'openai')==='openai'){
      const refs=await Promise.all(sceneReferences.map(ref=>readFile(ref)));
      await writeFile(join(folder,'openai.png'),await requestScene(plan.brief,settings,refs,signal));
    }else{
      const args = e.SHADO_PROFILE ? ['--profile',e.SHADO_PROFILE] : [];
      await execute(e.SHADO_CLI || 'shado', [...args,'generate','--canvas',e.SHADO_CANVAS,...shadoSceneArgs(plan.brief),
        '--count','1','--max-cost',e.SHADO_MAX_USD,
        '--invocation-id',visit.id,'--wait','--out',folder,'--json'], { signal, windowsHide:true, maxBuffer:4e6 });
    }
    const files = (await readdir(folder,{recursive:true})).filter(f => /\.(png|jpe?g|webp)$/i.test(f));
    if (files.length !== 1) throw Error('The image generator did not return one destination image.');
    await mapReference(visit,folder,join(folder,files[0]),plan,settings,signal,progress);
}

// Artwork imported from the exhibit collection enters at the same calibrated
// depth pass as a freshly painted visit.
export async function mapReference(visit,folder,input,plan,settings,signal,progress) {
    const e=process.env;
    const {stdout:geometry}=await execute('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height','-of','json',input],{signal,windowsHide:true});
    const size=JSON.parse(geometry).streams?.[0];
    if(!size?.height || Math.abs(size.width/size.height-portrait.width/portrait.height)>.015)throw Error('The generated scene is outside the required portrait framing.');
    const grid=portrait.width+':'+portrait.height;
    const ff = ['-v','error','-y','-i',input,'-vf','scale='+grid+':force_original_aspect_ratio=increase,crop='+grid,'-frames:v','1',join(folder,'source.jpg')];
    await execute('ffmpeg',ff,{signal,windowsHide:true});
    const jpeg=await readFile(join(folder,'source.jpg'));
    progress('Mapping the scene for Atlas…');
    const {prompt,subject}=await atlasBrief(plan.brief,jpeg,settings,signal);
    await saveBrief(folder,{original:visit.place,...plan,atlas:prompt,subject:plan.subject??subject,overscan,model:settings.key?settings.promptModel:null});
    const base64=jpeg.toString('base64');
    const headers = {'WLT-Api-Key':e.WLT_API_KEY,'Content-Type':'application/json','Idempotency-Key':visit.id};
    async function request(path, options) {
      const r = await fetchAtlas(atlas+path,{signal,headers,redirect:'error',...options});
      if (!r.ok) throw Error('Atlas returned HTTP '+r.status+'.');
      return r.json();
    }
    signal.throwIfAborted();
    progress('Estimating the depth…',true);
    const operationFile=join(folder,'operation.txt');
    let op;
    try {
      const id=(await readFile(operationFile,'utf8')).trim();
      if(!/^[\w-]{1,128}$/.test(id))throw Error('Invalid saved Atlas operation.');
      op=await request('/operations/'+id);
    } catch(error) {
      if(error.code!=='ENOENT')throw error;
      op=await request('/tasks:images2PosedRGBD',{method:'POST',body:JSON.stringify({frames:[{imageAsset:{base64}}],targetResolution:[displayRaster.width,displayRaster.height]})});
      if (!/^[\w-]{1,128}$/.test(op.id || '')) throw Error('Invalid Atlas operation.');
      await writeFile(operationFile,op.id);
    }
    while (!op.done) {
      await delay(1000,undefined,{signal});
      op = await request('/operations/'+op.id);
    }
    const frame = op.response?.frames?.[0];
    if (!frame?.depth?.depthAsset || op.error) throw Error('Atlas did not return depth.');
    if(frame.camera&&frame.imageAsset?.assetId&&frame.depth.depthAsset.assetId){
      await writeFile(join(folder,'posed-frame.json'),JSON.stringify({camera:frame.camera,imageAsset:{assetId:frame.imageAsset.assetId},depth:{depthAsset:{assetId:frame.depth.depthAsset.assetId}}}));
    }
    await Promise.all([download(frame.imageAsset,join(folder,'atlas-color'),signal),download(frame.depth.depthAsset,join(folder,'depth.exr'),signal)]);
    const opts = {signal,windowsHide:true,maxBuffer:5e6,encoding:'buffer'};
    await execute('ffmpeg',['-v','error','-y','-i',join(folder,'atlas-color'),'-frames:v','1',join(folder,'color.jpg')],opts);
    // Preserve linear distances above one metre. FFmpeg's pixel-format conversion can clamp them.
    const {stdout:raw} = await execute('ffmpeg',['-v','error','-i',join(folder,'depth.exr'),'-frames:v','1','-pix_fmt','grayf16le','-f','rawvideo','pipe:1'],opts);
    if(raw.length !== 720*1280*2) throw Error('Unexpected Atlas depth grid.');
    function distance(i){
      const bits=raw.readUInt16LE(i), exponent=(bits>>10)&31, fraction=bits&1023;
      if((bits&0x8000)||exponent===31)return NaN;
      return exponent===0 ? fraction*2**-24 : (1+fraction/1024)*2**(exponent-15);
    }
    const near = [];
    for(let i=0;i<raw.length;i+=64) { const z=distance(i); if(Number.isFinite(z)&&z>0) near.push(1/z); }
    near.sort((a,b)=>a-b);
    if(!near.length) throw Error('No valid scene depth.');
    const scale = 255/near[Math.floor(near.length*.98)];
    const disparity = Buffer.alloc(raw.length/2);
    for(let i=0;i<disparity.length;i++) {
      const z=distance(i*2);
      disparity[i]=z>0 ? Math.min(255,Math.round(scale/z)) : 0;
    }
    await writeFile(join(folder,'depth.bin'),disparity);
}
