import * as THREE from 'three';
import {cloudStep} from '../vision.mjs';

// Project the first RGBD cloud back onto its original sampling grid. Use depth
// discontinuities, rather than dark pixels, to identify hidden background.
export function buildBackdrop(cloud, camera) {
  const step=cloudStep, first=3;
  const cols=Math.ceil((camera.width-first)/step), rows=Math.ceil((camera.height-first)/step);
  const count=cols*rows, depth=new Float32Array(count), rgb=new Float32Array(count*3);
  const queue=new Int32Array(count), donor=new Int32Array(count).fill(-1);
  let tail=0;
  for(let i=0;i<cloud.length;i+=6){
    const z=-cloud[i+2];
    if(!(z>0&&Number.isFinite(z)))continue;
    const x=Math.round((camera.cx+camera.fx*cloud[i]/z-first)/step);
    const y=Math.round((camera.cy-camera.fy*cloud[i+1]/z-first)/step);
    if(x<0||y<0||x>=cols||y>=rows)continue;
    const p=y*cols+x;
    if(donor[p]<0)queue[tail++]=p;
    donor[p]=p;depth[p]=z;
    rgb.set(cloud.subarray(i+3,i+6),p*3);
  }
  if(!tail)throw Error('The reference cloud has no visible samples.');

  // Missing depth pixels borrow a valid neighbour for the backing only.
  function visit(p,from){
    if(donor[p]>=0)return;
    donor[p]=donor[from];queue[tail++]=p;
  }
  for(let head=0;head<tail;head++){
    const p=queue[head],x=p%cols;
    if(x>0)visit(p-1,p);
    if(x+1<cols)visit(p+1,p);
    if(p>=cols)visit(p-cols,p);
    if(p+cols<count)visit(p+cols,p);
  }

  const material=()=>new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const frontPosition=[],frontColor=[],frontFaces=[],backPosition=[],backColor=[],backFaces=[];
  const linear=new THREE.Color();
  function vertex(positions,colors,x,y,z,r,g,b){
    positions.push((first+x*step-camera.cx)*z/camera.fx,(camera.cy-first-y*step)*z/camera.fy,-z);
    linear.setRGB(r,g,b,THREE.SRGBColorSpace);
    colors.push(linear.r,linear.g,linear.b);
  }
  function frontTriangle(a,b,c){
    const da=depth[a],db=depth[b],dc=depth[c],near=Math.min(da,db,dc);
    if(near>0&&Math.max(da,db,dc)-near<=Math.max(.015,near*.06))frontFaces.push(a,b,c);
  }
  const rays=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
  const rearDepth=new Float32Array(count),rearColor=new Float32Array(count*3);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const p=y*cols+x,src=donor[p],z=depth[src];
    vertex(frontPosition,frontColor,x,y,z,...rgb.subarray(3*src,3*src+3));
    if(x&&y){
      frontTriangle(p-cols-1,p-1,p-cols);
      frontTriangle(p-cols,p-1,p);
    }
    // Look past the nearest silhouette in each direction. Sample texture on
    // its far side, mirrored into the hidden strip, without crossing back
    // onto foreground geometry. Nearby edges have the strongest influence.
    let total=0,r=0,g=0,b=0,inverseZ=0;
    for(const [dx,dy] of rays){
      let prev=z;
      for(let n=1;n<=32;n++){
        const u=x+dx*n,v=y+dy*n;
        if(u<0||u>=cols||v<0||v>=rows)break;
        const j=v*cols+u,d=depth[j];
        if(!d)continue;
        if(d>z*1.10&&d-prev>Math.max(.018,prev*.055)){
          let sample=j;
          for(let k=1;k<=Math.min(n,8);k++){
            const a=u+k*dx,c=v+k*dy;
            if(a<0||a>=cols||c<0||c>=rows)break;
            const s=c*cols+a;
            if(Math.abs(depth[s]-d)>d*.09)break;
            sample=s;
          }
          const w=1/(n*n*(dx*dx+dy*dy));
          total+=w;inverseZ+=w/d;
          r+=rgb[3*sample]*w;g+=rgb[3*sample+1]*w;b+=rgb[3*sample+2]*w;
          break;
        }
        prev=d;
      }
    }
    rearDepth[p]=(total?total/inverseZ:z)*1.008;
    rearColor.set(total?[r/total,g/total,b/total]:rgb.subarray(3*src,3*src+3),p*3);
  }
  // Carry local background texture beyond old narrow captures in two
  // dimensions. A single stretched edge row creates streaks during parallax.
  const padX=Math.ceil(cols*.45),padY=Math.ceil(rows*.35),stride=cols+2*padX;
  for(let y=-padY;y<rows+padY;y++)for(let x=-padX;x<cols+padX;x++){
    const sx=Math.max(0,Math.min(cols-1,x)),sy=Math.max(0,Math.min(rows-1,y));
    const edge=sy*cols+sx,sample=(2*sy-y)*cols+(2*sx-x);
    const i=(y+padY)*stride+x+padX;
    // Keep the extension behind the true silhouette when an inward patch
    // contains a nearer object. It must never protrude into the doorway.
    const z=Math.max(rearDepth[edge],rearDepth[sample]);
    vertex(backPosition,backColor,x,y,z,...rearColor.subarray(3*sample,3*sample+3));
    if(x>-padX&&y>-padY)backFaces.push(i-stride-1,i-1,i-stride,i-stride,i-1,i);
  }
  function mesh(vertices,colors,faces){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.setIndex(faces);
    return new THREE.Mesh(geometry,material());
  }
  const group=new THREE.Group();
  group.add(mesh(backPosition,backColor,backFaces),mesh(frontPosition,frontColor,frontFaces));
  return group;
}
