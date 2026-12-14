import {createHash, randomUUID} from 'node:crypto';
import {link, mkdir, readFile, rename, rm, stat} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import gallery from '../output/anywhere-door-atlas/gallery.json' with {type:'json'};
import scenes from './emotion-scenes.json' with {type:'json'};
import {mapReference} from './live.mjs';
import {roomMedia} from './atlas-room.mjs';

const art = new URL('../output/anywhere-door/', import.meta.url);
const artwork = label => new URL(label + '.png', art);
const models = new URL('../output/anywhere-door-atlas/', import.meta.url);
const keepsakes = new URL('../output/atlas-school-pi/keepsakes/', import.meta.url);
const saved = new Map(Object.entries(gallery).map(([label, room]) => [room.id, label]));
const readPoints = async (label, kind) =>
  gunzipSync(await readFile(new URL(label + '.' + kind + '.gz', models)));

export function emotionCollection(db, directory, rooms) {
  db?.exec('CREATE TABLE IF NOT EXISTS emotion_scenes (label TEXT PRIMARY KEY, visit TEXT UNIQUE NOT NULL, source_hash TEXT NOT NULL)');
  const find = db?.prepare(`SELECT e.visit, e.source_hash, r.stage, r.error FROM emotion_scenes e
    JOIN rooms r ON r.id=e.visit WHERE e.label=?`);

  // The exhibit gallery contains only public assets. Live visits stay in the local database.
  function isSaved(path) {
    return saved.has(path.split('/')[3]);
  }

  async function serveSaved(method, path, send) {
    if (method !== 'GET') return send(405, {error:'Saved rooms are read-only.'});
    const [, , , id, action, ...rest] = path.split('/');
    const label = saved.get(id);
    if (rest.length || !label) return send(404, {error:'Unknown room.'});
    const binary = 'application/octet-stream';
    switch (action) {
      case undefined: {
        const {camera, distance, travelScale, overscan, focus} = gallery[label];
        return send(200, {stage:'ready', camera, distance, travelScale, overscan, focus,
          hasGeometry:true, hasGif:true, gifCurrent:true});
      }
      case 'cloud': return send(200, await readPoints(label, 'cloud'), binary);
      case 'room.spz': return send(200, await readFile(new URL(label+'.spz', models)), binary);
      case 'surfaces.glb': return send(200, await readFile(new URL(label+'.glb', models)), binary);
      case 'gif': return send(200, await readFile(new URL(label+'.gif', keepsakes)), 'image/gif');
      default: return send(404, {error:'Unknown room asset.'});
    }
  }

  async function exportKeepsake(id) {
    const row=db.prepare('SELECT label FROM emotion_scenes WHERE visit=?').get(id);
    if(!row)return;
    const folder=join(directory,id), media=await roomMedia(folder);
    if(!media.gifCurrent)return;
    await mkdir(keepsakes,{recursive:true});
    const target=new URL(row.label+'.gif',keepsakes), source=join(folder,media.gif);
    try {await link(source,target);}
    catch(error){
      if(error.code!=='EEXIST')throw error;
      const [a,b]=await Promise.all([stat(source,{bigint:true}),stat(target,{bigint:true})]);
      if(a.ino===b.ino&&a.dev===b.dev)return;
      const temp=new URL(randomUUID()+'.tmp',keepsakes);
      await link(source,temp);
      try {await rename(temp,target);} finally {await rm(temp,{force:true});}
    }
  }

  function catalog() {
    return scenes.map(({label, sector}) => {
      const row = find?.get(label) ?? (gallery[label] && {stage:'ready', visit:gallery[label].id});
      return {label, sector, stage:row?.stage ?? 'artwork', error:row?.error ?? null,
        image:'/rooms/art/' + label + '.png', viewer:row?.stage === 'ready' ? '/room?visit=' + row.visit : null};
    });
  }

  async function handle(path, send, redirect) {
    const list = catalog();
    if (path === '/api/emotion-scenes') return send(200, list);
    if (path === '/rooms') {
      const stages={artwork:'Illustration',reference:'Preparing reference',depth:'Estimating depth',
        views:'Generating views',splats:'Reconstructing splats',paused:'Paused',ready:'Explore in 3D'};
      const cards = list.map(room => `<a href="/rooms/${room.label}"><img src="${room.image}" loading="lazy" width="126" height="224" alt=""><strong>${room.label}</strong><small>${stages[room.stage]||room.stage}</small></a>`).join('');
      const ready = list.filter(room=>room.viewer).length;
      return send(200, galleryPage('Anywhere Door', `<p>${ready} of ${list.length} rooms ready</p><section>${cards}</section>`), 'text/html; charset=utf-8');
    }
    const depth = list.find(r => path === '/rooms/'+r.label+'/depth.bin');
    if (depth) {
      if (!depth.viewer) return send(409,{error:'Room depth is still preparing.'});
      const local = find?.get(depth.label);
      const bytes = local ? await readFile(join(directory,local.visit,'depth.bin')) : await readPoints(depth.label,'depth');
      return send(200,bytes,'application/octet-stream');
    }
    const image = path.startsWith('/rooms/art/');
    const room = list.find(r => path === (image ? r.image : '/rooms/' + r.label));
    if (!room) return send(404, {error:'Unknown emotion room.'});
    if (image) return send(200, await readFile(artwork(room.label)), 'image/png');
    if (room.viewer) return redirect(room.viewer+'&entrance='+room.label);
    return send(200, galleryPage(room.label, `<p>Atlas stage · ${room.stage}</p><img class="portrait" src="${room.image}" alt="${room.label} room"><p><a href="/rooms">All rooms</a></p>`), 'text/html; charset=utf-8');
  }

  async function reconstruct(scene) {
    const {label,description,subject} = scene;
    const input = artwork(label);
    const hash = createHash('sha256').update(await readFile(input)).digest('hex');
    let row = find.get(label);
    if (!row && gallery[label]) {
      if (gallery[label].sourceHash !== hash) throw Error(label + ' artwork differs from the saved gallery.');
      return;
    }
    if (row && row.source_hash !== hash) throw Error(label + ' artwork differs from the reserved Atlas source.');
    if (!row) {
      const id = randomUUID();
      db.exec('BEGIN IMMEDIATE');
      try {
        if (!rooms.reserveVisit(id)) throw Error('Insufficient remaining Atlas allowance for ' + label);
        db.prepare('INSERT INTO visits VALUES(?,?,?,?,?,?)').run(id,label,'live',Date.now(),'mapping','Mapping exhibit artwork');
        db.prepare('INSERT INTO emotion_scenes VALUES(?,?,?)').run(label,id,hash);
        db.exec('COMMIT');
      } catch (error) { db.exec('ROLLBACK'); throw error; }
      row = find.get(label);
    }
    const id = row.visit, folder = join(directory,id);
    if (row.stage !== 'ready') {
      await mkdir(folder,{recursive:true});
      if (['reference','depth'].includes(row.stage)) {
        console.log(label + ' · reference depth');
        const plan = {brief:description,kind:'exhibit artwork',subject};
        try {
          await mapReference({id,place:label}, folder, fileURLToPath(input), plan, {}, AbortSignal.timeout(600000), (_message,depth) => {
            if (depth) db.prepare("UPDATE rooms SET stage='depth',error=NULL WHERE id=?").run(id);
          });
        } catch (error) {
          db.prepare('UPDATE rooms SET error=? WHERE id=?').run(error.cmd ? 'Reference conversion failed.' : error.message,id);
          throw error;
        }
        rooms.beginRoom(id,label);
      }
      console.log(label + ' · reconstructing');
      await rooms.resume(id,folder,label);
      const result = find.get(label);
      if (result.stage !== 'ready') throw Error(label + ': ' + (result.error || result.stage));
    }
    for (const filename of ['rough-cloud.bin','room-surfaces.glb','room.spz']) {
      if (!(await stat(join(folder,filename))).size) throw Error(label + ' has an empty ' + filename);
    }
    await mkdir(models,{recursive:true});
    for (const [ext,filename] of [['glb','room-surfaces.glb'],['spz','room.spz']]) {
      const source=join(folder,filename), target=new URL(label+'.'+ext,models);
      try { await link(source,target); }
      catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const [original,exported] = await Promise.all([stat(source,{bigint:true}),stat(target,{bigint:true})]);
        if (original.ino !== exported.ino || original.dev !== exported.dev) throw Error('Existing export differs: '+label+'.'+ext);
      }
    }
    await exportKeepsake(id);
    console.log(label + ' · ready · /rooms/' + label);
  }
  async function build() {
    if (!process.env.WLT_API_KEY) throw Error('Atlas key missing.');
    const queue = scenes.values();
    let failure;
    // Cap simultaneous Atlas jobs and local mesh builds on the authoring PC.
    async function worker() {
      for (const scene of queue) {
        if (failure) return;
        try { await reconstruct(scene); }
        catch (error) { failure ??= error; return; }
      }
    }
    await Promise.all([worker(),worker(),worker()]);
    if (failure) throw failure;
    console.log('All 24 Atlas rooms are ready.');
  }
  return {handle,build,catalog,exportKeepsake,isSaved,serveSaved};
}

function galleryPage(title, content) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title} · Exhibit rooms</title><style>
  *{box-sizing:border-box}body{margin:0;background:#18211f;color:#f1ebdf;font:1rem system-ui}main{max-width:1080px;margin:auto;padding:2rem 4vw}
  h1{font:2.2rem Georgia,serif}section{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:1.5rem .8rem}
  a{color:inherit}section a{display:grid;gap:.25rem;text-decoration:none}a:hover strong,a:focus-visible strong{text-decoration:underline}
  img{display:block;width:100%;height:auto}small{color:#c6d1c6}.portrait{max-width:min(55vh,100%)}strong:first-letter,h1:first-letter{text-transform:uppercase}
  </style><main><h1>${title}</h1>${content}</main></html>`;
}
