"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import type { MuseumZone } from "@/lib/museumStory";

type ViewerPosition={current:THREE.Vector3|null};
export type Accent={id:string;from:[number,number,number];to:[number,number,number];strength:number;angle:number};
let areaLightsReady=false;
function initAreaLights(){
  if(!areaLightsReady){RectAreaLightUniformsLib.init();areaLightsReady=true;}
}
function ReflectedLight(){
  const {gl,scene}=useThree();
  useEffect(()=>{
    initAreaLights();
    const previous=scene.environment;
    const pmrem=new THREE.PMREMGenerator(gl);
    const room=new RoomEnvironment();
    let env:ReturnType<typeof pmrem.fromScene>|null=null;
    try{
      env=pmrem.fromScene(room,.045,.1,100,{size:256});
      scene.environment=env.texture;
    }catch(error){
      // A device without support for these render targets can still use
      // the real direct lights and shadows.
      console.warn("[Museum] Environment reflections unavailable",error);
    }
    room.dispose();pmrem.dispose();
    return ()=>{if(env&&scene.environment===env.texture)scene.environment=previous;env?.dispose();};
  },[gl,scene]);
  return null;
}

const SCENES={
  museum:{sky:"#fff3df",ground:"#a29683",hemi:.70,ambient:.13,key:"#ffecd2",strength:1.8,offset:[-3.8,9,3.5],env:.5},
  garden:{sky:"#b8ccff",ground:"#65705a",hemi:.68,ambient:.12,key:"#c4d6ff",strength:1.2,offset:[-6,8,-3.5],env:.25},
  proposal:{sky:"#ffe1d1",ground:"#6f424c",hemi:.54,ambient:.11,key:"#ffd2a0",strength:1.35,offset:[-3.6,8,4],env:.35},
} as const;

function AccentPool({accents,viewer,lowDetail,playing}:{accents:Accent[];viewer:ViewerPosition;lowDetail:boolean;playing:boolean}){
  const count=lowDetail?3:5;
  const lights=useRef<(THREE.SpotLight|null)[]>([]);
  const targets=useMemo(()=>Array.from({length:count},()=>new THREE.Object3D()),[count]);
  const current=useRef<(Accent|null)[]>([]);
  const clock=useRef(0);
  const chosen=useRef<Accent[]>([]);
  useEffect(()=>{current.current=Array(count).fill(null);chosen.current=[];clock.current=1;},[count,accents]);
  useFrame((state,dt)=>{
    clock.current+=dt;
    if(clock.current>.18||chosen.current.length===0){
      clock.current=0;
      const p=viewer.current??state.camera.position;
      chosen.current=[...accents].sort((a,b)=>
        ((a.to[0]-p.x)**2+(a.to[2]-p.z)**2)-((b.to[0]-p.x)**2+(b.to[2]-p.z)**2)).slice(0,count);
    }
    const desiredIds=new Set(chosen.current.map(a=>a.id));
    for(let i=0;i<count;i++){
      const light=lights.current[i];if(!light)continue;
      let item=current.current[i];
      const keep=item&&desiredIds.has(item.id);
      if(!keep){
        light.intensity=THREE.MathUtils.damp(light.intensity,0,14,dt);
        if(light.intensity<.45){
          const otherIds=new Set(current.current.filter((a,j)=>j!==i&&a).map(a=>a!.id));
          const next=chosen.current.find(a=>!otherIds.has(a.id))??null;
          if(next){
            item=next;current.current[i]=next;
            light.position.set(...next.from);
            light.target.position.set(...next.to);
            light.target.updateMatrixWorld();
            light.angle=next.angle;
          }else{current.current[i]=null;item=null;}
        }
      }
      if(item&&desiredIds.has(item.id)){
        const cinema=playing&&item.to[0]>5.5&&item.to[2]>-.8&&item.to[2]<6.8;
        light.intensity=THREE.MathUtils.damp(light.intensity,item.strength*(cinema?.30:1),7,dt);
      }
    }
  });
  return <>{targets.map((target,i)=><group key={i}>
    <primitive object={target}/>
    <spotLight ref={light=>{lights.current[i]=light;}} target={target}
      color="#ffe7c7" angle={.46} penumbra={.78} intensity={0} distance={7.5} decay={2}/>
  </group>)}</>;
}

export function MuseumLighting({zone,viewer,playing,lowDetail,accents}:{zone:MuseumZone;viewer:ViewerPosition;playing:boolean;lowDetail:boolean;accents:Accent[]}){
  // RectAreaLight requires the Three.js LTC textures in the WebGL renderer.
  // Initializing once also avoids a blank area-light shader on the first frame.
  initAreaLights();
  const p=SCENES[zone];
  const size=lowDetail?1024:2048;
  const extent=lowDetail?8.5:10.5;
  const target=useMemo(()=>new THREE.Object3D(),[]);
  const key=useRef<THREE.DirectionalLight>(null);
  const hemi=useRef<THREE.HemisphereLight>(null);
  const ambient=useRef<THREE.AmbientLight>(null);
  const area=useRef<THREE.RectAreaLight>(null);
  const screen=useRef<THREE.RectAreaLight>(null);
  const offset=useMemo(()=>new THREE.Vector3(),[]);
  useFrame(({scene},dt)=>{
    const pos=viewer.current;
    const inCinema=zone==="museum"&&playing&&!!pos&&pos.x>5.35&&pos.z>-.8&&pos.z<6.9;
    const scale=inCinema?.36:1;
    if(key.current){
      const center=zone==="garden"?[0,5.2,32]:zone==="proposal"?[32,0,0]:[0,0,0];
      const step=2*extent/size;
      // A directional source keeps a constant light direction. Only its
      // shadow frustum follows the visitor, with texel snapping for stability.
      const x=pos?.x??center[0],z=pos?.z??center[2];
      target.position.set(Math.round(x/step)*step,center[1]+.7,Math.round(z/step)*step);
      key.current.position.copy(target.position).add(offset.set(p.offset[0],p.offset[1],p.offset[2]));
      target.updateMatrixWorld();key.current.updateMatrixWorld();
      key.current.intensity=THREE.MathUtils.damp(key.current.intensity,p.strength*scale,4,dt);
    }
    if(hemi.current)hemi.current.intensity=THREE.MathUtils.damp(hemi.current.intensity,p.hemi*(inCinema?.48:1),4,dt);
    if(ambient.current)ambient.current.intensity=THREE.MathUtils.damp(ambient.current.intensity,p.ambient*(inCinema?.45:1),4,dt);
    if(area.current)area.current.intensity=THREE.MathUtils.damp(area.current.intensity,inCinema?.42:2.0,5,dt);
    if(screen.current)screen.current.intensity=THREE.MathUtils.damp(screen.current.intensity,playing?1.65:0,5,dt);
    scene.environmentIntensity=THREE.MathUtils.damp(scene.environmentIntensity,p.env*(inCinema?.45:1),5,dt);
  },-2);
  return <>
    <ReflectedLight/>
    <primitive object={target}/>
    <ambientLight ref={ambient} color="#fff1e3" intensity={p.ambient}/>
    <hemisphereLight ref={hemi} args={[p.sky,p.ground,p.hemi]}/>
    <directionalLight key={size+":"+zone} ref={key} target={target} color={p.key} intensity={p.strength}
      position={[...p.offset]} castShadow shadow-mapSize={[size,size]}
      shadow-camera-near={.15} shadow-camera-far={32}
      shadow-camera-left={-extent} shadow-camera-right={extent}
      shadow-camera-top={extent} shadow-camera-bottom={-extent}
      shadow-bias={-.00012} shadow-normalBias={.025} shadow-radius={3}/>
    {zone==="museum"&&<>
      {/* Large overhead softbox and a cool light emitted by the TV screen. */}
      <rectAreaLight ref={area} position={[0,4.46,0]} rotation={[-Math.PI/2,0,0]}
        color="#fff0d7" intensity={2.0} width={7.5} height={7.5}/>
      <rectAreaLight ref={screen} position={[8.55,1.615,.68]} rotation={[0,Math.PI,0]}
        color="#c9dcff" intensity={playing?1.65:0} width={2.65} height={1.48}/>
      {([-8,8] as const).map(x=><pointLight key={x} position={[x,4.18,-5.5]}
        color="#ffe4b7" intensity={13} distance={9} decay={2}/>)}
      {!lowDetail&&<pointLight position={[-7.5,3.95,6.5]} color="#ffe5bd" intensity={11} distance={8.5} decay={2}/>}
      <AccentPool accents={accents} viewer={viewer} lowDetail={lowDetail} playing={playing}/>
    </>}
    {zone==="garden"&&<>
      <pointLight position={[-5.5,7.75,32.5]} color="#ffd49b" intensity={18} distance={7.5} decay={2}/>
      <pointLight position={[3.6,7.6,34.6]} color="#ffe1b1" intensity={13} distance={7.5} decay={2}/>
      <rectAreaLight position={[0,9.0,30]} rotation={[-Math.PI/2,0,0]}
        color="#b6c7ff" intensity={.5} width={7} height={6}/>
    </>}
    {zone==="proposal"&&<>
      <rectAreaLight position={[32,3.7,-3.2]} rotation={[-Math.PI/2,0,0]}
        color="#ffcb9c" intensity={1.75} width={4} height={3}/>
      <pointLight position={[32,2.0,-4.1]} color="#ffcc86" intensity={15} distance={7} decay={2}/>
      <pointLight position={[30.2,.85,2.2]} color="#ffc47b" intensity={7} distance={5} decay={2}/>
      <pointLight position={[33.8,.85,.3]} color="#ffba77" intensity={8} distance={5} decay={2}/>
    </>}
  </>;
}
