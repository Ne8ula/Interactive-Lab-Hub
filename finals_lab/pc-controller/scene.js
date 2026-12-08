// A hand-drawn rehearsal plate and matching disparity. The live camera uses the same renderer.
export const W=360,H=640;
export function surface(w=W,h=H){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
export function garden(seed){
  let bits=seed>>>0;
  function rand(){bits=(Math.imul(bits,1664525)+1013904223)>>>0;return bits/4294967296;}
  const plate=surface(), c=plate.getContext('2d'), depth=surface(), d=depth.getContext('2d');
  const gray=k=>'rgb('+k+','+k+','+k+')';
  function gradient(y1,y2,stops){const g=c.createLinearGradient(0,y1,0,y2);stops.forEach(([p,v])=>g.addColorStop(p,v));return g;}
  function line(x,y,X,Y,width,color,near){
    for(const [ctx,stroke] of [[c,color],[d,gray(near)]]){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();
    }
  }
  c.fillStyle=gradient(0,H,[[0,'#506d77'],[.25,'#bdc4a7'],[.48,'#f7deb0'],[.64,'#b8ad89'],[1,'#344c48']]);c.fillRect(0,0,W,H);
  d.fillStyle=gray(5);d.fillRect(0,0,W,H);
  const light=c.createRadialGradient(234,243,0,234,243,155);light.addColorStop(0,'#fff4c7');light.addColorStop(.3,'#fbe8b4c0');light.addColorStop(1,'#edf1be00');c.fillStyle=light;c.fillRect(0,30,W,420);
  for(let ridge=0;ridge<4;ridge++){
    c.beginPath();c.moveTo(0,380);
    for(let x=0;x<=W;x+=3)c.lineTo(x,273+ridge*18+22*Math.sin(x/63+ridge)+15*Math.sin(x/24+ridge*1.7)+rand()*3);
    c.lineTo(W,390);c.closePath();c.fillStyle=['#a6ad96','#929e86','#81927f','#738572'][ridge];c.fill();
  }
  const waterline=363;
  // Old iron rafters diminish towards the far end of the glasshouse.
  const scales=[.16,.21,.28,.37,.49,.65,.85,1.12,1.48];
  for(const s of scales){
    const x=174, y=330, w=164*s, top=y-274*s, base=y+216*s, side=y-131*s, k=Math.round(22+s*108);
    for(const sign of [-1,1]){
      const col=s>.6?'#465953':'#758577';
      line(x+sign*w,base,x+sign*w,side,1+s*3,col,k);
      line(x+sign*w,side,x,top,1+s*3,col,k);
      line(x+sign*w,side+22*s,x+sign*w*.75,side-37*s,1+s,col,k);
      line(x+sign*w,side,x,top,.75,'#c3bf9c',k);
    }
  }
  // Overhanging vines occupy the upper glass and frame a small opening to the sky.
  for(const side of [-1,1])for(let branch=0;branch<24;branch++){
    const base=side<0?-8:W+8, reach=34+rand()*116, drop=35+rand()*114;
    const start=rand()*82-33;
    for(let i=0;i<=42;i++){
      const t=i/42,x=base-side*reach*t,y=start+drop*(t*t-.45*t);
      if(i>0)line(x,y,x+side*reach/42,y-1,Math.max(.6,2.3*(1-t)),'#495747',160);
      for(let n=0;n<3;n++){const xx=x+(rand()-.5)*17,yy=y+(rand()-.5)*19;
        c.fillStyle=['#56634e','#687559','#929474','#7c8867'][Math.floor(rand()*4)];
        c.beginPath();c.ellipse(xx,yy,2+rand()*3,1.1+rand()*2,side*(.4+rand()),0,Math.PI*2);c.fill();
        d.fillStyle=gray(160);d.fillRect(xx-2,yy-2,5,4);}
    }
  }
  function tree(x,y,len,a,lev,near){
    const ex=x+Math.sin(a)*len,ey=y-Math.cos(a)*len;
    line(x,y,ex,ey,Math.max(.55,lev*lev*.23),'#4f5041',near);
    if(lev<=2){
      for(let i=0;i<9;i++){const xx=ex+(rand()-.5)*13,yy=ey+(rand()-.5)*9;
        c.fillStyle=['#a4a46d','#c1bb7c','#808953','#d6c78a'][Math.floor(rand()*4)];c.fillRect(xx,yy,1+rand()*3,1+rand()*2);
        d.fillStyle=gray(near);d.fillRect(xx,yy,3,2);}
    }
    if(lev>0){tree(ex,ey,len*(.63+rand()*.16),a-.18-rand()*.47,lev-1,near);tree(ex,ey,len*(.63+rand()*.17),a+.12+rand()*.5,lev-1,near);}
  }
  tree(197,waterline,40,-.14,7,76);
  const reflection=surface();reflection.getContext('2d').drawImage(plate,0,0);
  c.fillStyle=gradient(waterline,H,[[0,'#909e88'],[.45,'#627d70'],[1,'#344f4c']]);c.fillRect(0,waterline,W,H-waterline);
  for(let y=waterline;y<H;y++){
    const t=(y-waterline)/(H-waterline),xoff=Math.sin(t*121+t*t*37)*(1+t*6);
    c.globalAlpha=.46*(1-t*.7);c.drawImage(reflection,0,Math.max(0,waterline-1-(y-waterline)*.91),W,1,xoff-3,y,W+6,1);
    d.fillStyle=gray(Math.round(45+195*t));d.fillRect(0,y,W,1);
  }
  c.globalAlpha=1;
  for(let i=0;i<1500;i++){const t=rand(),y=waterline+t*(H-waterline),x=rand()*W;
    c.fillStyle=rand()>.55?'#eee7ae55':'#3b5f5950';c.fillRect(x,y,1+t*t*rand()*14,.45+t*.8);}
  for(let side of [-1,1])for(let i=0;i<270;i++){
    const t=rand(),base=365+t*t*306, edge=side<0?142-t*171:218+t*171, x=edge+side*rand()*32;
    const stem=(4+rand()*24)*(t+.35),near=70+t*175;
    line(x,base,x+side*stem*.4,base-stem,.5+t*1.4,rand()>.6?'#afa674':'#526552',Math.floor(near));
  }
  const pixels=c.getImageData(0,0,W,H);
  for(let i=0;i<pixels.data.length;i+=4){const n=(rand()-.5)*7;for(let j=0;j<3;j++)pixels.data[i+j]+=n;}
  const depths=d.getImageData(0,0,W,H).data;
  return {color:pixels,depth:Uint8Array.from({length:W*H},(_,i)=>depths[i*4])};
}

export function camera(world,sway,target){
  const src=world.color.data, dest=target.data, depth=world.depth;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x;
    const source=Math.min(W-1,Math.max(0,x+sway*2.8*depth[i]/255));
    const n=Math.floor(source),a=source-n,j=(y*W+n)*4,k=(y*W+Math.min(W-1,n+1))*4;
    for(let channel=0;channel<3;channel++)dest[i*4+channel]=src[j+channel]*(1-a)+src[k+channel]*a;
    dest[i*4+3]=255;
  }
}

export function threshold(ctx,seconds,reveal,world){
  const t=seconds;
  if(reveal>=1)return;
  const veil=surface(),v=veil.getContext('2d');
  const field=v.createRadialGradient(180,324,0,174,320,380);
  field.addColorStop(0,'#53655b');field.addColorStop(.44,'#283e3b');field.addColorStop(1,'#0c191d');
  v.fillStyle=field;v.fillRect(0,0,W,H);
  v.save();v.translate(180,328);
  for(let j=0;j<6;j++){
    const phase=(t*.13+j/6)%1,scale=.15+phase*.92;
    v.strokeStyle='rgba(225,196,131,'+(.37*Math.sin(phase*Math.PI))+')';v.lineWidth=.6+scale;
    v.strokeRect(-143*scale,-260*scale,286*scale,520*scale);
  }
  v.restore();
  const corners=[[18,619],[18,36],[342,36],[342,619],[18,619]];
  let remaining=Math.min(1,t/1.8)*1814;
  v.strokeStyle='#eed19a';v.lineWidth=1.5;v.shadowColor='#ffcf85';v.shadowBlur=9;
  for(let i=1;i<corners.length&&remaining>0;i++){
    const [x,y]=corners[i-1],[X,Y]=corners[i],length=Math.hypot(X-x,Y-y),step=Math.min(1,remaining/length);
    v.beginPath();v.moveTo(x,y);v.lineTo(x+(X-x)*step,y+(Y-y)*step);v.stroke();remaining-=length;
  }
  v.shadowBlur=0;
  // Sample the incoming image in screen coordinates so its grains register with the final surfaces.
  if(world&&reveal>0){
    const pixels=world.color.data;
    v.globalAlpha=Math.sin(Math.PI*reveal);
    for(let y=3;y<H;y+=6)for(let x=3;x<W;x+=6){
      const r=Math.hypot(x-180,y-328),front=430*reveal;
      if(r<front-12||r>front+76)continue;
      const j=(y*W+x)*4;v.fillStyle='rgb('+pixels[j]+','+pixels[j+1]+','+pixels[j+2]+')';
      v.fillRect(x,y,1.6,1.6);
    }
    v.globalAlpha=1;
  }
  for(let i=0;i<175;i++){
    const z=(i*.6180339+t*.035)%1, angle=i*2.39996;
    const x=180+Math.cos(angle)*z*230,y=328+Math.sin(angle)*z*390;
    v.fillStyle='rgba(248,213,146,'+(.18+.68*z)+')';v.fillRect(x,y,.65+z*1.4,.65+z*1.4);
  }
  // A single continuous membrane uncovers the live view, including when the visitor opens late.
  if(reveal>0){
    v.globalCompositeOperation='destination-out';
    const rad=430*reveal;
    const hole=v.createRadialGradient(180,328,Math.max(0,rad-34),180,328,rad+2);
    hole.addColorStop(0,'#000');hole.addColorStop(1,'transparent');
    v.fillStyle=hole;v.fillRect(0,0,W,H);
    v.globalCompositeOperation='source-over';
    const rim=v.createRadialGradient(180,328,Math.max(0,rad-23),180,328,rad+8);
    rim.addColorStop(0,'transparent');rim.addColorStop(.62,'rgba(241,210,147,'+(.48*(1-reveal))+')');rim.addColorStop(1,'transparent');v.fillStyle=rim;v.fillRect(0,0,W,H);
  }
  ctx.drawImage(veil,0,0);
}
