// Painted texture plates shared by the physical-door preview and both card faces.
const w=512,h=876,pad=48;
export const plantScale=[(w+2*pad)/w,(h+2*pad)/h];
function canvas(width,height){
  const c=document.createElement('canvas');c.width=width;c.height=height;return c;
}
function random(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
export function doorLeaf(){
  const leaf=canvas(w,h),c=leaf.getContext('2d'),r=random(416);
  const wash=c.createLinearGradient(0,0,w,h);
  wash.addColorStop(0,'#f5f3e6');wash.addColorStop(.48,'#e0e1d5');wash.addColorStop(1,'#f0ece0');
  c.fillStyle=wash;c.fillRect(0,0,w,h);
  for(const x of [48,276])for(const [y,height] of [[70,92],[215,207],[500,270]]){
    const width=184;
    for(const [inset,color] of [[0,'#f8f5e7'],[3,'#94998d'],[6,'#b1b5a9'],[10,'#faf7e9'],[15,'#c3c6ba'],[18,'#e8e7db']]){
      c.fillStyle=color;c.fillRect(x+inset,y+inset,width-2*inset,height-2*inset);
    }
  }
  for(let n=0;n<2200;n++){
    const x=r()*w,y=r()*h;
    c.fillStyle=r()<.5?'rgba(111,103,83,.10)':'rgba(255,254,242,.20)';
    c.fillRect(x,y,.4+r()*1.3,2+r()*21);
  }
  // Small breaks in the enamel expose the grain at the foot and on moulding edges.
  for(let n=0;n<320;n++){
    const x=r()*w,y=h-(r()**2)*h;
    if(x>25&&x<w-28&&y<h-48&&r()>.13)continue;
    c.fillStyle=r()>.6?'#a18b70':'#bbb29c';
    c.beginPath();c.ellipse(x,y,1+r()*2,1+r()*7,.1,0,Math.PI*2);c.fill();
  }
  c.fillStyle='#857a58';c.fillRect(20,452,14,41);
  const brass=c.createRadialGradient(23,461,1,27,467,15);
  brass.addColorStop(0,'#fff3bb');brass.addColorStop(.43,'#c9aa63');brass.addColorStop(1,'#625436');
  c.fillStyle=brass;c.beginPath();c.arc(27,467,14,0,Math.PI*2);c.fill();
  return leaf;
}
export function doorPlants(){
  const foliage=canvas(w+2*pad,h+2*pad),c=foliage.getContext('2d'),r=random(2339);
  c.translate(pad,pad);
  const colors=['#456342','#577742','#698c47','#829e51','#a1b965','#bfd077'];
  function leaf(x,y,size,angle,tone){
    c.save();c.translate(x,y);c.rotate(angle);
    c.fillStyle=colors[tone];c.beginPath();c.moveTo(0,0);
    c.quadraticCurveTo(size*.18,-size*.49,size,0);
    c.quadraticCurveTo(size*.46,size*.55,0,0);c.fill();
    if(size>8){c.strokeStyle='#cbcf887a';c.lineWidth=.7;c.beginPath();c.moveTo(1,0);c.lineTo(size*.82,0);c.stroke();}
    c.restore();
  }
  function vine(x,y,dx,dy,bend,count){
    const points=Array.from({length:count},(_,i)=>{
      const t=i/(count-1);return [x+dx*t+bend*Math.sin(t*Math.PI*1.7),y+dy*t+2*Math.sin(t*12)];
    });
    c.strokeStyle='#59653f';c.lineWidth=1.4;c.beginPath();points.forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b));c.stroke();
    points.forEach(([a,b],i)=>leaf(a,b,5+8*r(),(i%2?0:Math.PI)+(.5-r())*1.7,1+Math.floor(r()*5)));
  }
  vine(w-8,5,7,167,4,22);vine(w-21,2,-8,105,9,14);vine(w-12,4,-228,0,5,34);
  vine(7,h-4,4,-162,-10,24);vine(12,h-12,66,5,3,12);vine(9,h-35,15,-63,6,12);
  function tuft(cx,cy,rx,ry,count,growth){
    for(let i=0;i<count;i++){
      const theta=r()*Math.PI*2,rad=Math.sqrt(r()),x=cx+rx*rad*Math.cos(theta),y=cy+ry*rad*Math.sin(theta);
      const mass=2+r()*3.5;
      c.fillStyle=colors[Math.floor(r()*4)];c.beginPath();c.ellipse(x,y,mass*1.4,mass,r(),0,Math.PI*2);c.fill();
      c.fillStyle=colors[3+Math.floor(r()*3)];c.fillRect(x-mass*.5,y-mass*.7,1.6,1.1);
      if(i%5===0)leaf(x,y,5+r()*10,-r()*Math.PI,2+Math.floor(r()*4));
      if(i%4===0){
        const len=(6+23*r())*growth,lean=(r()-.5)*len*1.4;
        c.fillStyle=colors[1+Math.floor(r()*5)];c.beginPath();c.moveTo(x-1.3,y);
        c.quadraticCurveTo(x+lean*.17,y-len*.57,x+lean,y-len);
        c.quadraticCurveTo(x+lean*.24,y-len*.34,x+1.4,y);c.fill();
      }
    }
  }
  tuft(w-53,3,56,6,120,.57);tuft(w-8,30,8,32,62,.46);
  tuft(7,h-12,20,12,95,1.1);tuft(14,h-46,9,29,60,.75);tuft(38,h-2,39,4,65,.8);
  return foliage;
}
