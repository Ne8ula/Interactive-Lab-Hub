import {createRoot} from 'react-dom/client';
import {DarkSoulsHoloCard} from '@designcodeio/threeui';
import '@designcodeio/threeui/style.css';
import {loadSample,sampleName,atlasSampleName,gardenName} from '../sample.js';
import {serveCard} from '../card-client.js';

const host=document.getElementById('door-card');
const saved=document.getElementById('saved-card');
async function loadWorld(){
  if(host.dataset.sample){
    const name=[sampleName,atlasSampleName,gardenName].find(n=>n.toLowerCase()===host.dataset.sample.toLowerCase());
    if(!name)throw Error('Unknown saved sample.');
    return loadSample(name);
  }
  const [photo,range]=await Promise.all(['color.jpg','depth.bin'].map(f=>fetch(location.pathname+'/'+f)));
  if(!photo.ok||!range.ok)throw Error('The visit artwork could not be loaded.');
  const plate=await createImageBitmap(await photo.blob()),raw=new Uint8Array(await range.arrayBuffer());
  const depth=Uint8Array.from({length:360*640},(_,i)=>raw[Math.floor(i/360)*1440+(i%360)*2]);
  return {plate,depth};
}
let world;
const root=createRoot(host);
serveCard(()=>host.querySelector('iframe'),()=>world??=loadWorld(),{
  onResult:()=>{saved.hidden=true;host.dataset.loaded='true';},
  onError:()=>{root.unmount();host.hidden=true;saved.hidden=false;},
});
root.render(<div className="shader-frame"><DarkSoulsHoloCard variant="cindermane" /></div>);
