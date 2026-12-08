import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const root=fileURLToPath(new URL('.',import.meta.url));
const vendor=resolve(root,'vendor');
const outdir=resolve(root,'dist');
const variant='public/landing-pages/dark-souls-holo-card-cindermane.html';
const component='src/shaders/dark-souls-holo-card/DarkSoulsHoloCard.tsx';
const hashes={
  [variant]:'a34740e8810600de8e4c15bb96a4b14e177ab8735a84163521c90095403cb150',
  [component]:'8ec70d08f25b0e10d62afa3fe4cc68415acf67607041307a8e53c34153b997a5',
  'src/shaders/threeui.css':'efe4447139f1358dd8e9be68edf6fa46cbefbd1de423a4d6c439ca61d2c8eccf',
  'public/landing-pages/dark-souls-holo-card.html':'4373734e87a17720a853e4e6d36df174e0db59d668de2607f5dc9fb5927b109d',
};
for(const [path,digest] of Object.entries(hashes)){
  const bytes=await readFile(resolve(vendor,path));
  if(createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('ThreeUI revision mismatch: '+path);
}
let html=await readFile(resolve(vendor,variant),'utf8');
const script=/<script type="module">([\s\S]*?)<\/script>/;
let runtime=html.match(script)[1];
function replace(start,end,code){
  const i=runtime.indexOf(start),j=runtime.indexOf(end,i);
  if(i<0||j<0)throw Error('Missing source anchor: '+start);
  runtime=runtime.slice(0,i)+code+'\n'+runtime.slice(j);
}
// Use the visit artwork and door moulding in the original card body. The
// author's foil, bevel lighting, compositor, input and pose recorder stay in use.
replace('  const [tBg, tSubject','  const glb =',`
  const {frame:tFrame, aux:tAux, fx:tFx, back:tBack, backAux:tBackAux, art, depth} = doorTextures(THREE12,doorInput);
`);
replace('  const bu0 = -0.3','  backdrop = new',`
  plane(CARD_W,CARD_H,mat(doorPainting,{
    tArt:{value:art},tDepth:{value:depth}
  },{...STENCIL_READ}),-.025,-40);
  plane(CARD_W,CARD_H,mat(LAMINATE_FRAG,{tFrame:{value:tFrame}},
    {...STENCIL_READ,transparent:true,depthWrite:false,blending:THREE12.AdditiveBlending}),Z.laminate,8);
`);
runtime=runtime.replace('var CARD_W = 6.3;', 'var CARD_W = 5.15;')
  .replace('backLayers = buildBack(tRose, tRoseAux);','addDoorPlants(THREE12,root,CARD_W,CARD_H,CARD.t);')
  .replace('vec3 gold=vec3(1.,.74,.36)*mix(1.,.45,uDark);','vec3 gold=vec3(1.,.98,.91)*mix(1.,.45,uDark);')
  .replace('vec3 col=alb*(.55+.45*ndl);','vec3 col=alb*(.86+.24*ndl);')
  .replace('var FILL = 0.78;', 'var FILL = 0.88;')
  .replace('init().catch((err)', 'const doorInput = await receiveDoor();\ninit().then(()=>connectRecorder(window.__holo,doorInput)).catch((err)')
  .replace('console.error(err);\n  const l =','doorInput.port.postMessage({error:err.message});\n  console.error(err);\n  const l =');
html=html.replace(script,'<script type="module" src="/card-assets/runtime.js"></script>')
  .replace(/<script type="importmap">.*?<\/script>/s,'')
  .replace(/https:\/\/ublctyddhtbgaersvxxb\.supabase\.co\/storage\/v1\/object\/public\/threeui-media\/scene-images\/(?:embedded|cindermane)\/([a-f0-9]{64}\.(?:woff2|webp))/g,'/card-media/$1')
  .replace('Cindermane, a holographic monster trading card.','An illustrated doorway with holographic foil.')
  .replace(/<p class="mark".*?<\/p>/,'').replaceAll('Loading Cindermane','Loading doorway').replaceAll('>Cindermane<','>Anywhere Door<');
await mkdir(outdir,{recursive:true});
await writeFile(resolve(outdir,'cindermane.html'),html);
const options={absWorkingDir:root,bundle:true,minify:true,format:'esm',target:'es2022',legalComments:'eof'};
await build({...options,entryPoints:['room.js'],outdir});
await build({...options,stdin:{contents:"import {doorTextures,doorPainting,addDoorPlants,receiveDoor,connectRecorder} from './door-art.js';\n"+runtime,resolveDir:root},outfile:resolve(outdir,'runtime.js')});
await build({...options,entryPoints:['host.jsx'],outdir,jsx:'automatic',loader:{'.woff2':'dataurl'},alias:{
  '@designcodeio/threeui/style.css':resolve(vendor,'src/shaders/threeui.css'),
  '@designcodeio/threeui':resolve(vendor,component),
}});
