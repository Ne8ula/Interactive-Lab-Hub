import {roomFilm} from './vision.mjs';
// The registered component intentionally uses an opaque, scripts-only iframe.
// Transfer a copy of this visit's pixels over a private port.
export function serveCard(getFrame,loadWorld,{record=false,onResult,onError}={}){
  const ports=new Set();
  async function mounted(event){
    const frame=getFrame();
    if(!frame || event.source!==frame.contentWindow || event.origin!=='null' || event.data?.type!=='door-card-mounted')return;
    try{
      const world=await loadWorld();
      const plate=await createImageBitmap(world.plate);
      if(!frame.isConnected){plate.close();return;}
      const range=world.depth.slice();
      const film=world.film?await createImageBitmap(world.film):null;
      const channel=new MessageChannel();
      ports.add(channel.port1);
      channel.port1.onmessage=({data})=>{
        channel.port1.close();ports.delete(channel.port1);
        if(data.error)onError?.(new Error(data.error));else onResult?.(data);
      };
      frame.contentWindow.postMessage({type:'door-art',record,plate,range,film,width:360,height:640},'*',[channel.port2,plate,range.buffer,...(film?[film]:[])]);
    }catch(error){onError?.(error);}
  }
  addEventListener('message',mounted);
  return ()=>{removeEventListener('message',mounted);for(const p of ports)p.close();ports.clear();};
}

export async function recordCard(world){
  const frame=document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.tabIndex=-1;frame.setAttribute('aria-hidden','true');frame.title='Recording the door keepsake';
  frame.style.cssText='position:fixed;left:-1000px;top:0;width:240px;height:429px;border:0;pointer-events:none';
  if(world.film){frame.style.width=world.film.width/roomFilm.columns+'px';frame.style.height=world.film.height/roomFilm.rows+'px';}
  let dispose,timer;
  try{
    return await new Promise((resolve,reject)=>{
      dispose=serveCard(()=>frame,()=>world,{record:true,onResult:async({sheet})=>{
        if(!sheet)return reject(Error('No frames returned.'));
        // Take ownership of the PNG before removing the sandboxed recorder.
        // Chromium may release an iframe-backed Blob while fetch is uploading it.
        try{resolve(new Blob([await sheet.arrayBuffer()],{type:'image/png'}));}
        catch(error){reject(error);}
      },onError:reject});
      timer=setTimeout(()=>reject(Error('The holographic card recorder timed out.')),150000);
      frame.src='/landing-pages/dark-souls-holo-card-cindermane.html';
      document.body.append(frame);
    });
  }finally{clearTimeout(timer);dispose?.();frame.remove();}
}
