import { W,H } from './scene.js';
import { createPassage, passageSeconds } from './point-passage.js';
import { loadSample, sampleName, atlasSampleName, gardenName } from './sample.js';
import { panel } from './vision.mjs';
import { recordCard } from './card-client.js';
import {doorLeaf,doorPlants,plantScale} from './door-finish.js';
const $=id=>document.getElementById(id);
const screen=$('screen'),ctx=screen.getContext('2d');
const crop=[panel.left/panel.width*W,panel.top/panel.height*H,panel.openingWidth/panel.width*W,panel.openingHeight/panel.height*H];
for(const [name,val] of Object.entries({left:crop[0]/W,right:(crop[0]+crop[2])/W,top:crop[1]/H,bottom:(crop[1]+crop[3])/H})){
  document.documentElement.style.setProperty('--'+name,val*100+'%');
}
let current=null;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const json=async(url,options)=>{const response=await fetch(url,options),data=await response.json();if(!response.ok)throw Error(data.error||'Request failed.');return data;};
const post=(url,data)=>json(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
const placeField=$('place'), confirm=$('confirm'), door=$('door');
const paintPassage=createPassage();
let sample;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const query=new URLSearchParams(location.search);
const samples=[sampleName,gardenName,atlasSampleName];
const initialName=({atlas:atlasSampleName,'1':sampleName,observatory:sampleName})[query.get('sample')]||atlasSampleName;
let live=false;
function showError(message){
  placeField.setCustomValidity(message);
  placeField.reportValidity();
  placeField.setCustomValidity('');
}
const status=$('generation-status');
async function waitForReference(v){
  confirm.disabled=true;
  for(;;){
    const info=await json('/api/visits/'+v.id);
    if(info.status==='failed')throw Error(info.message);
    if(info.status==='ready'){location.replace('/room?visit='+v.id);return;}
    status.textContent=info.message;
    await sleep(850);
  }
}
Promise.all([json('/api/config'),loadSample(initialName)]).then(async ([config,world])=>{
  sample=world;
  live=config.live && !query.has('sample');
  if(live){
    confirm.textContent='Generate room';
    status.textContent=config.roomCredits+' Atlas credits per room, plus OpenAI usage.';
    const existing=query.get('visit');
    if(existing&&/^[a-f0-9-]{36}$/.test(existing)){
      const visit=await json('/api/visits/'+existing);
      if(visit.mode==='live'&&visit.status!=='failed'){
        placeField.value=visit.place;current=visit;visit.opened=performance.now();
        await waitForReference(visit);return;
      }
    }
  }
  if(!live)placeField.value=initialName;
  confirm.disabled=false;
}).catch(error=>{current=null;confirm.disabled=false;status.textContent=error.message;});
async function keepsake(v){
  const png=await recordCard(v.world);
  await json('/api/visits/'+v.id+'/strip',{method:'POST',body:png});
  if(current===v){
    door.href='/v/'+v.id;
    door.target='_blank';
    door.rel='noopener';
    door.setAttribute('aria-label','Open this destination’s GIF');
  }
}
$('operator').onsubmit=async event=>{
  event.preventDefault();
  if(confirm.disabled)return;
  const place=placeField.value.trim();
  if(!place){showError('Enter a destination.');return;}
  if(!live && place.toLowerCase()===gardenName.toLowerCase()){location.assign('/room');return;}
  if(!live && !samples.some(name=>name.toLowerCase()===place.toLowerCase())){
    showError('Choose The mountain observatory, The tidal hall or The winter garden for an offline visit.');return;
  }
  confirm.disabled=true;
  let visit;
  try{
    if(current)await post('/api/visits/'+current.id+'/close',{hasView:!!current.world});
    visit=await post('/api/visits',{place,mode:live?'live':'study'});
    door.removeAttribute('href');
    door.removeAttribute('aria-label');
    current=visit;
    visit.opened=performance.now();
    if(visit.mode==='live'){
      history.replaceState(null,'','/new?visit='+visit.id);
      await waitForReference(visit);return;
    }
    const name=samples.find(name=>name.toLowerCase()===visit.place.toLowerCase());
    visit.world=name===initialName?sample:await loadSample(name);
    visit.ready=performance.now();
    keepsake(visit).catch(error=>console.error('GIF export failed:',error));
  } catch(error){
    if(visit===current)current=null;
    status.textContent=error.message;
    showError(error.message);
    confirm.disabled=false;
  }
};
const leaf=doorLeaf(),plants=doorPlants();
plants.className='frame-plants';plants.setAttribute('aria-hidden','true');
plants.style.width=plantScale[0]*100+'%';plants.style.height=plantScale[1]*100+'%';
document.querySelector('.frame').append(plants);
function shut(){
  ctx.save();ctx.scale(screen.width/W,screen.height/H);
  ctx.fillStyle='#e6e6da';ctx.fillRect(0,0,W,H);ctx.drawImage(leaf,...crop);ctx.restore();
}
let last=-100,closedPainted=false;
function draw(now){
  requestAnimationFrame(draw);if(now-last<32)return;last=now;
  const v=current;
  if(!v?.opened){if(!closedPainted){shut();closedPainted=true;}return;}closedPainted=false;
  const openTime=(now-v.opened)/1000;
  const start=Math.max(v.opened+(reducedMotion.matches?0:passageSeconds*1000),v.ready??Infinity);
  const reveal=Math.min(1,Math.max(0,(now-start)/(reducedMotion.matches?400:1250)));
  if(!v.shown)paintPassage(ctx,v.world||sample,openTime,reveal,reducedMotion.matches);
  if(reveal===1&&!v.shown){
    v.shown=true;
    confirm.disabled=false;
    console.info('Door reveal completed in %s s',((Date.now()-v.started)/1000).toFixed(1));
  }
}
requestAnimationFrame(draw);
