import {readFile} from 'node:fs/promises';
import {parseEnv} from 'node:util';
import {portrait, referencedScenePrompt} from './vision.mjs';

export const sceneReferences=[
  new URL('../docs/film-references.jpg',import.meta.url),
];

export const winterGardenBrief='A winter garden after rain. Inside a vast glass conservatory, arching jade leaves and slender flowering camellias frame a wet stone path, leading to a small pool in warm morning light. The view is open at the sides. The central subject is a red camellia tree. Botanical architecture, no telescope or observatory.';

// The comparison page picks up a newly saved key without restarting the door server.
export async function openAISettings() {
  let local={};
  try {local=parseEnv(await readFile(new URL('./.env',import.meta.url),'utf8'));}
  catch(error){if(error.code!=='ENOENT')throw error;}
  return {
    key:local.OPENAI_API_KEY ?? process.env.OPENAI_API_KEY ?? '',
    model:local.OPENAI_IMAGE_MODEL || process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-sunburst',
    promptModel:local.OPENAI_PROMPT_MODEL || process.env.OPENAI_PROMPT_MODEL || 'gpt-5.4-nano',
    quality:local.OPENAI_IMAGE_QUALITY || process.env.OPENAI_IMAGE_QUALITY || 'high',
  };
}

export async function requestScene(place,settings,references,signal) {
  if(!settings.key)throw Error('Add OPENAI_API_KEY to pc-controller/.env and refresh.');
  const fields=new FormData();
  fields.set('model',settings.model);
  fields.set('prompt',referencedScenePrompt(place));
  fields.set('size',portrait.width+'x'+portrait.height);
  fields.set('quality',settings.quality);
  fields.set('output_format','png');
  fields.set('n','1');
  for(let i=0;i<references.length;i++){
    fields.append('image[]',new Blob([references[i]],{type:'image/jpeg'}),sceneReferences[i].pathname.split('/').pop());
  }
  const response=await fetch('https://api.openai.com/v1/images/edits',{
    method:'POST',headers:{Authorization:'Bearer '+settings.key},body:fields,signal,redirect:'error',
  });
  if(!response.ok){
    const reason={401:'Check OPENAI_API_KEY.',403:'Check model access for your API project.',429:'Check API quota and rate limits.'}[response.status];
    throw Error('OpenAI returned HTTP '+response.status+'. '+(reason||'Check the image model and request settings.'));
  }
  const data=await response.json();
  const encoded=data.data?.[0]?.b64_json;
  if(typeof encoded!=='string')throw Error('OpenAI returned no image.');
  const png=Buffer.from(encoded,'base64');
  if(png.length<33 || !png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) ||
    png.toString('ascii',12,16)!=='IHDR' || png.readUInt32BE(16)!==portrait.width || png.readUInt32BE(20)!==portrait.height){
    throw Error(`OpenAI returned an image outside the requested ${portrait.width} × ${portrait.height} PNG format.`);
  }
  return png;
}
