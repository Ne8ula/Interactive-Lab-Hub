import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildBackdrop} from './room-backdrop.js';
import {cloudStep, displayRaster, overscan, portrait} from '../vision.mjs';

test('a hidden strip borrows the far wall while preserving the black foreground',()=>{
  const camera={width:84,height:84,cx:42,cy:42,fx:100,fy:100};
  const cloud=[],cols=camera.width/cloudStep;
  for(let y=0;y<cols;y++)for(let x=0;x<cols;x++){
    if(x===0&&y===0)continue; // Missing source depth in one corner.
    const near=x>=4&&x<=7&&y>=3&&y<=8;
    const d=near?2:5, color=near?[0,0,0]:[.1,.4,.8];
    cloud.push((3+x*cloudStep-camera.cx)*d/camera.fx,(camera.cy-3-y*cloudStep)*d/camera.fy,-d,...color);
  }
  const [rear,front]=buildBackdrop(new Float32Array(cloud),camera).children;
  const padX=Math.ceil(cols*.45),padY=Math.ceil(cols*.35);
  const hidden=(5+padY)*(cols+padX*2)+5+padX, face=5*cols+5;
  assert.ok(rear.geometry.attributes.position.getZ(hidden)<-5);
  assert.ok(rear.geometry.attributes.color.getZ(hidden)>.5);
  assert.equal(front.geometry.attributes.position.getZ(face),-2);
  assert.equal(front.geometry.attributes.color.getZ(face),0);
  for(const layer of [front,rear]){
    assert.ok(layer.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(layer.geometry.index.array.every(i=>i<layer.geometry.attributes.position.count));
  }
  assert.ok(rear.geometry.attributes.position.getX(0)<-camera.cx*5/camera.fx);
});

test('the straight-ahead crop leaves painted margins on every side',()=>{
  assert.ok(overscan>1);
  assert.equal(portrait.width/overscan,displayRaster.width);
  assert.equal(portrait.height/overscan,displayRaster.height);
});
