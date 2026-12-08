import {createHash,randomUUID} from 'node:crypto';
import {readFile,rename,stat,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {openAISettings,requestScene,sceneReferences,winterGardenBrief} from './openai-image.mjs';
import {portrait,referencedScenePrompt} from './vision.mjs';

const active=new Map();

export async function compare(method,path,send,directory) {
  const settings=await openAISettings();
  const prompt=referencedScenePrompt(winterGardenBrief);
  const refs=await Promise.all(sceneReferences.map(ref=>readFile(ref)));
  const size=portrait.width+'x'+portrait.height;
  const hash=createHash('sha256').update(JSON.stringify([prompt,settings.model,settings.quality,size,'png']));
  for(const ref of refs)hash.update(createHash('sha256').update(ref).digest());
  const file=join(directory,'comparison-'+hash.digest('hex')+'.png');
  const ready=await stat(file).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;});
  if(method==='GET' && path==='/api/comparison'){
    return send(200,{model:settings.model,quality:settings.quality,size,prompt,configured:Boolean(settings.key),ready});
  }
  if(method==='GET' && path==='/api/comparison/image'){
    if(!ready)return send(404,{error:'Generate the OpenAI image first.'});
    return send(200,await readFile(file),'image/png');
  }
  if(method!=='POST' || path!=='/api/comparison')return send(404,{error:'Page not found.'});
  if(ready)return send(200,{ready:true});
  if(!settings.key)return send(503,{error:'Add OPENAI_API_KEY to pc-controller/.env and refresh.'});
  if(!active.has(file)){
    const job=async()=>{
      const png=await requestScene(winterGardenBrief,settings,refs,AbortSignal.timeout(300000));
      const tmp=file+'.'+randomUUID()+'.tmp';
      await writeFile(tmp,png);
      await rename(tmp,file);
    };
    active.set(file,job().finally(()=>active.delete(file)));
  }
  try{await active.get(file);return send(200,{ready:true});}
  catch(error){
    const message=error.name==='TimeoutError'?'OpenAI did not respond within five minutes. Check your project activity before retrying.':
      error.message.startsWith('OpenAI returned')?error.message:'The comparison could not finish. Check the connection and local output folder.';
    return send(502,{error:message});
  }
}
