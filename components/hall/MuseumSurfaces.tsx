"use client";

import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFrame, useThree, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";

type Surface = "marble" | "stone" | "plaster" | "wood" | "fabric" | "grass" | "paving";
type Maps = { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
type Surfaces = Record<Surface, Maps>;
const SurfaceContext = createContext<Surfaces | null>(null);

function hash(x:number,y:number,seed:number){
  let h=Math.imul(x+seed,374761393)^Math.imul(y+seed,668265263);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967295;
}
function noise(u:number,v:number,n:number,seed:number){
  const x=u*n,y=v*n,ix=Math.floor(x),iy=Math.floor(y);
  const a=x-ix,b=y-iy,tx=a*a*(3-2*a),ty=b*b*(3-2*b);
  const w=(i:number)=>((i%n)+n)%n;
  const mix=(l:number,r:number,t:number)=>l+(r-l)*t;
  return mix(
    mix(hash(w(ix),w(iy),seed),hash(w(ix+1),w(iy),seed),tx),
    mix(hash(w(ix),w(iy+1),seed),hash(w(ix+1),w(iy+1),seed),tx),ty);
}
function makeMaps(kind:Surface,anisotropy:number):Maps{
  const size=kind==="marble"?512:kind==="stone"?384:256;
  const c=document.createElement("canvas"),b=document.createElement("canvas");
  c.width=c.height=b.width=b.height=size;
  const cctx=c.getContext("2d")!,bctx=b.getContext("2d")!;
  const col=cctx.createImageData(size,size),bump=bctx.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let u=x/size,v=y/size;
    const i=(y*size+x)*4;
    // Four distinct marble slabs avoid a repetitive identical vein on
    // every floor tile, without additional material draw calls.
    let variation=0;
    if(kind==="marble"){
      variation=Math.floor(u*2)+2*Math.floor(v*2);
      u=(u*2)%1;v=(v*2)%1;
    }
    const n=noise(u,v,5,31+variation*13),m=noise(u,v,17,7+variation*11),fine=hash(x,y,15);
    let value=235,height=128,r=0,g=0,blue=0;
    if(kind==="marble"||kind==="stone"){
      const flow=2*u+v+.58*(noise(u,v,4,2+variation*7)-.5)+.22*(noise(u,v,12,8+variation*9)-.5);
      const vein=Math.exp(-Math.pow(Math.sin(Math.PI*flow*2.0)*9,2));
      const wisps=Math.exp(-Math.pow(Math.sin(Math.PI*(flow*3.4+.16*m))*17,2));
      value=244+3*(variation-1.5)+5*(n-.5)-32*vein-13*wisps-5*m;
      height=153+5*(fine-.5)-4*vein;
      const edge=Math.min(u,v,1-u,1-v);
      if(kind==="marble"&&edge<.007){value=157+10*fine;height=67;}
      else if(kind==="marble"&&edge<.012){value-=18;height-=25;}
      r=3;g=1;blue=-4;
    }else if(kind==="plaster"){
      value=239+8*(n-.5)+5*(m-.5)+7*(fine-.5);
      height=136+17*(m-.5)+12*(fine-.5);r=3;blue=-3;
    }else if(kind==="wood"){
      const warp=.025*Math.sin(2*Math.PI*u*3)+.04*(n-.5);
      const grain=Math.sin(Math.PI*2*(v*46+warp*55));
      const finegrain=Math.sin(Math.PI*2*(v*101+warp*30));
      value=210+15*(n-.5)+15*grain+5*finegrain+8*(fine-.5);
      height=140+15*grain+7*finegrain; r=8;g=1;blue=-9;
    }else if(kind==="fabric"){
      const weave=Math.cos(2*Math.PI*u*64)*Math.cos(2*Math.PI*v*64);
      value=238+10*weave+5*(fine-.5);
      height=135+44*weave+5*(fine-.5);
    }else if(kind==="grass"){
      value=214+38*(n-.5)+21*(m-.5)+22*(fine-.5);
      height=132+24*(m-.5)+34*(fine-.5);
      r=-6;g=4;blue=-11;
    }else{
      const edge=Math.min(u,v,1-u,1-v);
      value=232+12*(n-.5)+18*(fine-.5);
      height=135+22*(fine-.5)+14*(m-.5);
      if(edge<.012){value-=36;height-=43;}
      r=4;blue=-5;
    }
    const clip=(n:number)=>Math.max(0,Math.min(255,n));
    col.data[i]=clip(value+r);col.data[i+1]=clip(value+g);col.data[i+2]=clip(value+blue);col.data[i+3]=255;
    bump.data[i]=bump.data[i+1]=bump.data[i+2]=clip(height);bump.data[i+3]=255;
  }
  cctx.putImageData(col,0,0);bctx.putImageData(bump,0,0);
  const map=new THREE.CanvasTexture(c),detail=new THREE.CanvasTexture(b);
  map.colorSpace=THREE.SRGBColorSpace;
  const repeat:Record<Surface,[number,number]>={marble:[6,6],stone:[1,1],plaster:[3,2],wood:[1,2],fabric:[3,3],grass:[9,9],paving:[6,8]};
  for(const t of [map,detail]){
    t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...repeat[kind]);
    t.anisotropy=anisotropy;t.needsUpdate=true;
  }
  return {map,bump:detail};
}

export function MuseumSurfaces({children}:{children:ReactNode}){
  const gl=useThree(s=>s.gl);
  const maps=useMemo(()=>{
    const aniso=Math.max(1,Math.min(8,gl.capabilities.getMaxAnisotropy()));
    const kinds:Surface[]=["marble","stone","plaster","wood","fabric","grass","paving"];
    return Object.fromEntries(kinds.map(kind=>[kind,makeMaps(kind,aniso)])) as Surfaces;
  },[gl]);
  useEffect(()=>()=>{for(const pair of Object.values(maps)){pair.map.dispose();pair.bump.dispose();}},[maps]);
  return <SurfaceContext.Provider value={maps}>{children}</SurfaceContext.Provider>;
}

const defaults:Record<Surface,{roughness:number;bumpScale:number;metalness:number}>={
  marble:{roughness:.30,bumpScale:.025,metalness:.04},
  stone:{roughness:.44,bumpScale:.012,metalness:.01},
  plaster:{roughness:.89,bumpScale:.018,metalness:0},
  wood:{roughness:.49,bumpScale:.014,metalness:.02},
  fabric:{roughness:.98,bumpScale:.021,metalness:0},
  grass:{roughness:1,bumpScale:.055,metalness:0},
  paving:{roughness:.78,bumpScale:.035,metalness:0},
};
export function SurfaceMaterial({kind,...props}:{kind:Surface}&ThreeElements["meshStandardMaterial"]){
  const maps=useContext(SurfaceContext);
  return <meshStandardMaterial {...defaults[kind]} map={maps?.[kind].map} bumpMap={maps?.[kind].bump} {...props}/>;
}


// A tiny soft contact decal complements the real directional shadow. It
// fades off for seated avatars and for the character being carried.
export function AvatarContactShadow({scale,getSit,isLifted}:{scale:number;getSit:()=>number;isLifted:()=>boolean}){
  const material=useRef<THREE.MeshBasicMaterial>(null);
  const texture=useMemo(()=>{
    const size=64,data=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const r=Math.hypot((x+.5-size/2)/(size/2),(y+.5-size/2)/(size/2));
      const alpha=Math.pow(Math.max(0,1-r*r),2)*255;
      const i=(y*size+x)*4;data[i]=data[i+1]=data[i+2]=255;data[i+3]=alpha;
    }
    const map=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
    map.minFilter=map.magFilter=THREE.LinearFilter;
    map.needsUpdate=true;return map;
  },[]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  useFrame((_,dt)=>{
    if(material.current)material.current.opacity=THREE.MathUtils.damp(
      material.current.opacity,isLifted()?0:.26*(1-THREE.MathUtils.clamp(getSit(),0,1)),14,dt);
  },-.75);
  return <mesh position={[0,.039,0]} rotation={[-Math.PI/2,0,0]} renderOrder={2}>
    <planeGeometry args={[.94*scale,.74*scale]}/>
    <meshBasicMaterial ref={material} map={texture} color="#30251e" transparent opacity={.26} depthWrite={false} toneMapped={false}/>
  </mesh>;
}
