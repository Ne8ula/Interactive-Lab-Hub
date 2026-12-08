import {W,H,surface} from './scene.js';

export const sampleName='The mountain observatory';
export const atlasSampleName='The tidal hall';
export const gardenName='The winter garden';
export async function loadSample(name=sampleName) {
  const file=({[atlasSampleName]:'tidal-hall',[gardenName]:'sunburst-garden',[sampleName]:'observatory'})[name];
  if(!file)throw Error('Unknown sample destination.');
  const [plate,range]=await Promise.all(['/sample/'+file+'.jpg','/sample/'+file+'-depth.png'].map(async path=>{
    const r=await fetch(path);if(!r.ok)throw Error('The sample destination could not be loaded.');
    return createImageBitmap(await r.blob());
  }));
  const ctx=surface().getContext('2d',{willReadFrequently:true});
  ctx.drawImage(range,0,0,W,H);range.close();
  const gray=ctx.getImageData(0,0,W,H).data;
  const depth=Uint8Array.from({length:W*H},(_,i)=>gray[i*4]);
  ctx.drawImage(plate,0,0,W,H);
  return {plate,depth,color:ctx.getImageData(0,0,W,H)};
}
