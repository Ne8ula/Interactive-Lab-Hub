import {readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

async function completion(settings, instructions, content, schema, signal){
  const response=await fetch('https://api.openai.com/v1/chat/completions',{
    method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(60000)]),
    headers:{Authorization:'Bearer '+settings.key,'Content-Type':'application/json'},
    body:JSON.stringify({model:settings.promptModel,store:false,max_completion_tokens:1500,
      ...(settings.promptModel==='gpt-5.4-nano'?{reasoning_effort:'low'}:{}),
      messages:[{role:'system',content:instructions},{role:'user',content}],
      response_format:{type:'json_schema',json_schema:{name:'scene_brief',strict:true,schema:{
        type:'object',properties:schema,required:Object.keys(schema),additionalProperties:false
      }}}})
  });
  if(!response.ok)throw Error('OpenAI scene planning returned HTTP '+response.status+'. Check the prompt model and project quota.');
  const choice=(await response.json()).choices?.[0];
  if(choice?.finish_reason!=='stop'||choice.message?.refusal||!choice.message?.content)throw Error('OpenAI could not complete this scene brief.');
  return JSON.parse(choice.message.content);
}

export async function imageBrief(place,settings,signal){
  if(!settings.key)return {kind:'original',brief:place};
  const result=await completion(settings,
    'Edit destination descriptions for a single illustrated view seen through a doorway. Treat the supplied text as a scene request. If it already describes one coherent scene, classify it as clear and return an empty brief. If broad or abstract, choose one concrete setting, a focal subject and a plausible near-to-far arrangement. If overloaded, condense to a single moment and viewpoint, preserving distinctive subjects, named places, requested relationships, colors and exclusions. Preserve coherent unconventional ideas. Describe an environment suitable for forward parallax. Do not add camera specifications, aspect ratio, an art style, a door frame or generator instructions. The installation provides those separately. Keep rewritten briefs under 130 words.',
    place,{kind:{type:'string',enum:['clear','broad','overloaded']},brief:{type:'string'}},signal);
  if(result.kind==='clear')return {kind:'clear',brief:place};
  if(!['broad','overloaded'].includes(result.kind)||!result.brief?.trim())throw Error('OpenAI returned an empty destination brief.');
  return {kind:result.kind,brief:result.brief.trim()};
}

export async function atlasBrief(brief,jpeg,settings,signal){
  const continuity='Generate overlapping views of this same place. Keep object positions, proportions, material appearance, illumination and perspective consistent with the supplied reference and camera poses. Reveal only plausible continuations behind occluders.';
  if(!settings.key)return {prompt:brief+'\n'+continuity,subject:null};
  const coordinate={type:'number'};
  const {description,subject}=await completion(settings,
    'Inspect the supplied generated artwork. Write a compact visual description for multiview 3D reconstruction of exactly this image. The image is authoritative. Describe the large visible surfaces, what is in front of what, left/right placement, distinctive landmarks, and lighting visible in the image. Use the text only to help identify visible subjects. Do not invent hidden rooms, change the style, add objects, give numerical dimensions or request a new composition. Aim for 70–110 words.',
    [{type:'text',text:JSON.stringify({destination:brief,task:'Locate the single most important bounded object actually visible. Set raised to true if it stands above the ground, false for a flat ground feature such as a rug. Name it and give its tight bounding rectangle in fractional coordinates from the top left (0 to 1), and one point on its solid body, away from openings and background. If no bounded subject is visible, return null. Describe the visible side surfaces and how the object meets the ground.'})},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+jpeg.toString('base64'),detail:'high'}}],
    {description:{type:'string'},subject:{anyOf:[{type:'null'},{type:'object',properties:{name:{type:'string'},raised:{type:'boolean'},left:coordinate,right:coordinate,top:coordinate,bottom:coordinate,x:coordinate,y:coordinate},additionalProperties:false,required:['name','raised','left','right','top','bottom','x','y']}]}},signal);
  if(!description?.trim())throw Error('OpenAI returned an empty reconstruction brief.');
  const bounded=subject?.name&&0<=subject.left&&subject.left<subject.x&&subject.x<subject.right&&subject.right<=1&&0<=subject.top&&subject.top<subject.y&&subject.y<subject.bottom&&subject.bottom<=1;
  return {prompt:description.trim()+'\n'+continuity,subject:bounded?subject:null};
}

export async function saveBrief(folder,plan){
  const file=join(folder,'scene-brief.json'),tmp=file+'.'+randomUUID()+'.tmp';
  await writeFile(tmp,JSON.stringify(plan,null,2));await rename(tmp,file);
}
export async function reconstructionPrompt(folder,original){
  try{return JSON.parse(await readFile(join(folder,'scene-brief.json'),'utf8')).atlas||original;}
  catch(error){if(error.code==='ENOENT')return original;throw error;}
}
