"use client";

import {useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {Html,RoundedBox,useTexture} from "@react-three/drei";
import {useFrame,useThree} from "@react-three/fiber";
import * as THREE from "three";
import {SWING_PIVOT_HEIGHT, SWING_X, SWING_Z, type SwingRef} from "./swingMotion";
import {SurfaceMaterial} from "./MuseumSurfaces";
import {MUSEUM_STORY, EXPLORE_POINTS, MEMORY_POINTS, type CinemaState,type StoryState,type MuseumZone,type ExplorePoint} from "@/lib/museumStory";

export function CinemaVideo({cinema, sound, onEnded}:{cinema:CinemaState;sound:boolean;onEnded:()=>void}){
 const [video,setVideo]=useState<HTMLVideoElement|null>(null);
 const [texture,setTexture]=useState<THREE.VideoTexture|null>(null);
 const [ready,setReady]=useState(false);
 const last=useRef(0);
 useEffect(()=>{
  if(!MUSEUM_STORY.video)return;
  const v=document.createElement("video");
  v.src=MUSEUM_STORY.video;v.preload="metadata";v.playsInline=true;v.muted=true;
  const t=new THREE.VideoTexture(v);t.colorSpace=THREE.SRGBColorSpace;
  const loaded=()=>setReady(true);
  const error=()=>setReady(false);
  v.addEventListener("loadeddata",loaded);v.addEventListener("error",error);v.addEventListener("ended",onEnded);
  setVideo(v);setTexture(t);
  return()=>{v.pause();v.removeEventListener("loadeddata",loaded);v.removeEventListener("error",error);v.removeEventListener("ended",onEnded);v.removeAttribute("src");v.load();t.dispose();};
 },[onEnded]);
 useEffect(()=>{
  if(!video)return;
  const direct=(event:Event)=>{video.muted=!(event as CustomEvent<boolean>).detail;if(cinema.playing)video.play().catch(()=>{});};
  window.addEventListener("museum-sound",direct);
  return()=>window.removeEventListener("museum-sound",direct);
 },[video,cinema.playing]);
 useEffect(()=>{
  if(!video)return;
  video.muted=!sound;
  const desired=Math.max(0,cinema.offset+(cinema.playing?Math.max(0,Date.now()-cinema.startedAt)/1000:0));
  if(Number.isFinite(video.duration)&&Math.abs(video.currentTime-desired)>.35)video.currentTime=Math.min(desired,video.duration);
  if(cinema.playing)video.play().catch(()=>{});else video.pause();
 },[video,cinema,sound,ready]);
 useFrame((_,dt)=>{
  if(!video||!ready||!cinema.playing)return;
  last.current+=dt;if(last.current<.8)return;last.current=0;
  const desired=Math.min(video.duration||Infinity,Math.max(0,cinema.offset+Math.max(0,Date.now()-cinema.startedAt)/1000));
  if(Number.isFinite(desired)&&Math.abs(video.currentTime-desired)>.65)video.currentTime=desired;
 });
 if(!texture||!ready)return null;
 return <mesh position={[0,1.615,.066]}><planeGeometry args={[2.68,1.51]}/><meshBasicMaterial map={texture} toneMapped={false}/></mesh>;
}

export function CinemaSlideshow({cinema,onEnded}:{cinema:CinemaState;onEnded:()=>void}){
 const photos=useTexture(MUSEUM_STORY.memories.map(m=>m.photo));
 const mat=useRef<THREE.MeshBasicMaterial>(null);
 const plane=useRef<THREE.Mesh>(null);
 const ended=useRef(false);
 const prev=useRef(-1);
 useFrame(()=>{
   if(!mat.current||!plane.current)return;
   const elapsed=Math.max(0,cinema.offset+(cinema.playing?Math.max(0,Date.now()-cinema.startedAt)/1000:0));
   const index=Math.min(photos.length-1,Math.floor(elapsed/5));
   if(index!==prev.current){
    prev.current=index;const tex=photos[index];tex.colorSpace=THREE.SRGBColorSpace;mat.current.map=tex;mat.current.needsUpdate=true;
    const image=tex.image as {width:number;height:number};
    const aspect=image.width/Math.max(1,image.height);
    const width=Math.min(2.68,1.51*aspect);plane.current.scale.set(width,width/aspect,1);
   }
   if(elapsed<2)ended.current=false;
   if(!MUSEUM_STORY.video&&elapsed>=photos.length*5&&!ended.current){ended.current=true;onEnded();}
 });
 return <mesh ref={plane} position={[0,1.615,.063]}><planeGeometry args={[1,1]}/><meshBasicMaterial ref={mat} toneMapped={false}/></mesh>;
}

// Quiet, original ambient progression when a personal song has not been added.
export function createAmbientMusic(){
 const AudioCtor=window.AudioContext??(window as unknown as {webkitAudioContext:typeof AudioContext}).webkitAudioContext;
 if(!AudioCtor)return null;
 const ac=new AudioCtor();const master=ac.createGain();master.gain.value=.045;master.connect(ac.destination);void ac.resume();
 const chords=[[261.63,329.63,392],[220,261.63,329.63],[174.61,261.63,349.23],[196,293.66,392]];
 let index=0,next=ac.currentTime+.05,stopped=false,volume=.045;
 const play=()=>{
  if(stopped)return;
  while(next<ac.currentTime+1.5){
   for(const [i,f] of chords[index++%chords.length].entries()){
    const o=ac.createOscillator(),g=ac.createGain();o.type="sine";o.frequency.value=f/2;o.connect(g);g.connect(master);
    g.gain.setValueAtTime(0,next+i*.32);g.gain.linearRampToValueAtTime(.27,next+i*.32+.8);g.gain.exponentialRampToValueAtTime(.001,next+i*.32+3.8);
    o.start(next+i*.32);o.stop(next+i*.32+4);
   }next+=4;
  }
 };
 play();const timer=window.setInterval(play,400);
 return {stop:()=>{stopped=true;window.clearInterval(timer);void ac.close();},volume:(v:number)=>{volume=v;master.gain.setTargetAtTime(volume,ac.currentTime,.15);}};
}

type ViewerPosition={current:THREE.Vector3|null};
function Plaque({label,position,detail,onClick,viewerPosition}:{label:string;position:[number,number,number];detail?:string;onClick?:()=>void;viewerPosition?:ViewerPosition}){
 const anchor=useRef<THREE.Group>(null);
 const world=useMemo(()=>new THREE.Vector3(),[]);
 const [near,setNear]=useState(!viewerPosition);
 const shown=useRef(!viewerPosition);
 useFrame(()=>{
  if(!viewerPosition||!anchor.current)return;
  anchor.current.getWorldPosition(world);
  const p=viewerPosition.current;
  const next=!!p&&Math.hypot(p.x-world.x,p.z-world.z)<=1.8;
  if(next!==shown.current){shown.current=next;setNear(next);}
 });
 // Normal HTML overlays ignore the depth buffer. Raycast occlusion
 // hides even an in-range plaque if the camera is on the other side.
 return <group ref={anchor} position={position}>
  {near&&<Html center occlude distanceFactor={7} transform={false} style={{pointerEvents:onClick?"auto":"none"}}>
   <button type="button" onClick={onClick} disabled={!onClick} className="whitespace-nowrap rounded bg-[#35291e]/90 px-2.5 py-1.5 text-center text-[11px] text-[#fff7e8] shadow-lg">
    {label}{detail&&<small className="block text-[9px] text-[#e7caaa]">{detail}</small>}
   </button>
  </Html>}
 </group>;
}

// Physical sign mounted on the facade, instead of a floating billboard.
function DoorSign({label,detail}:{label:string;detail:string}){
 const map=useMemo(()=>{
  const c=document.createElement("canvas");c.width=1024;c.height=256;
  const ctx=c.getContext("2d")!;
  ctx.fillStyle="#352e29";ctx.fillRect(0,0,1024,256);
  ctx.strokeStyle="#c8aa7f";ctx.lineWidth=8;ctx.strokeRect(11,11,1002,234);
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff5e5";
  ctx.font="54px Georgia, serif";ctx.fillText(label,512,91,960);
  ctx.font="28px Arial, sans-serif";ctx.fillStyle="#e6c99c";ctx.fillText(detail,512,175,960);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
 },[label,detail]);
 useEffect(()=>()=>map.dispose(),[map]);
 return <mesh position={[0,3.10,.225]}><planeGeometry args={[2.14,.52]}/><meshBasicMaterial map={map} toneMapped={false}/></mesh>;
}

// Full-depth enclosed frontage. The rear reaches the adjoining wall/railing,
// so there is no walkable void behind this architectural element.
function Portal({
 position,label,locked=false,onClick,rotation=0,depth=1.98,height=4.78,elevator=false,
}:{position:[number,number,number];label:string;locked?:boolean;onClick:()=>void;rotation?:number;depth?:number;height?:number;elevator?:boolean}){
 const left=useRef<THREE.Group>(null),right=useRef<THREE.Group>(null);
 const stone=elevator?"#e2d6c3":"#c5a98d";
 const trim="#97794f",door=elevator?"#b5a18b":"#805e49";
 // Elevator remains closed while waiting for E. The secret door opens as the
 // memory lock is released, with its sliders tucked behind the side jambs.
 useFrame((_,dt)=>{
  if(!left.current||!right.current)return;
  const opening=elevator||locked?0:.62;
  left.current.position.x=THREE.MathUtils.damp(left.current.position.x,-.515-opening,7,dt);
  right.current.position.x=THREE.MathUtils.damp(right.current.position.x,.515+opening,7,dt);
 });
 return <group position={position} rotation={[0,rotation,0]} onClick={e=>{e.stopPropagation();onClick();}}>
  {/* Solid housing, capped on both sides and above. Back face at -depth. */}
  <mesh castShadow receiveShadow position={[0,height/2,-depth/2]}>
   <boxGeometry args={[3.24,height,depth]}/><SurfaceMaterial kind="stone" color={stone} roughness={.74}/>
  </mesh>
  {/* Side-wall skirting and full-depth crown. */}
  {[-1.635,1.635].map(x=><group key={x}>
   <mesh castShadow receiveShadow position={[x,.12,-depth/2]}><boxGeometry args={[.045,.24,depth]}/><meshStandardMaterial color="#b7a187"/></mesh>
   <mesh castShadow receiveShadow position={[x,height-.13,-depth/2]}><boxGeometry args={[.045,.21,depth]}/><meshStandardMaterial color="#f4e9d8"/></mesh>
  </group>)}
  {/* Dark interior revealed by the secret room sliders. */}
  <mesh castShadow receiveShadow position={[0,1.39,.018]}><boxGeometry args={[2.12,2.76,.028]}/><meshStandardMaterial color={elevator?"#42382e":"#452b35"} roughness={1}/></mesh>
  {!elevator&&!locked&&<mesh position={[0,1.39,.036]}><planeGeometry args={[1.8,2.55]}/><meshBasicMaterial color="#8a565e" toneMapped={false}/></mesh>}
  {/* Door leaves run in the track behind the front trim. */}
  {([left,right] as const).map((ref,i)=><group key={i} ref={ref} position={[i===0?-.515:.515,1.38,.080]}>
   <mesh castShadow receiveShadow><boxGeometry args={[1.018,2.64,.07]}/>{elevator?<meshStandardMaterial color={door} metalness={.72} roughness={.34}/>:<SurfaceMaterial kind="wood" color={door} roughness={.48}/>}</mesh>
   <mesh castShadow receiveShadow position={[0,.0,.04]}><boxGeometry args={[.014,2.50,.012]}/><meshStandardMaterial color={elevator?"#d9c6ad":"#9d7a59"} metalness={.3} roughness={.5}/></mesh>
   {!elevator&&<mesh castShadow receiveShadow position={[i===0?.36:-.36,-.06,.064]}><boxGeometry args={[.075,.22,.045]}/><meshStandardMaterial color="#d6b574" metalness={.6} roughness={.35}/></mesh>}
  </group>)}
  {/* Deep jambs cover the door pockets and make a believable entrance. */}
  {[-1.345,1.345].map(x=><mesh castShadow receiveShadow key={x} position={[x,1.40,.12]}><boxGeometry args={[.55,2.80,.24]}/><SurfaceMaterial kind="stone" color={stone} roughness={.70}/></mesh>)}
  {[-1.075,1.075].map(x=><mesh castShadow receiveShadow key={x} position={[x,1.39,.19]}><boxGeometry args={[.12,2.78,.20]}/><meshStandardMaterial color={trim} metalness={.38} roughness={.42}/></mesh>)}
  <mesh castShadow receiveShadow position={[0,2.79,.16]}><boxGeometry args={[2.27,.14,.24]}/><meshStandardMaterial color={trim} metalness={.35} roughness={.42}/></mesh>
  <mesh castShadow receiveShadow position={[0,.025,.105]}><boxGeometry args={[2.18,.05,.28]}/><meshStandardMaterial color="#9b8b75" metalness={.48} roughness={.42}/></mesh>
  <mesh castShadow receiveShadow position={[0,height-.09,.025]}><boxGeometry args={[3.30,.18,.11]}/><meshStandardMaterial color="#f4e9d8" roughness={.82}/></mesh>
  <mesh castShadow receiveShadow position={[0,3.10,.17]}><boxGeometry args={[2.22,.60,.11]}/><meshStandardMaterial color="#6b5541" roughness={.55}/></mesh>
  <DoorSign label={label} detail={locked?"DISCOVER ALL FIVE MEMORIES":elevator?"ELEVATOR  ·  PRESS E":"PRESS E TO ENTER"}/>
  {/* Working call-panel click target, light indicates available / locked. */}
  <group position={[1.37,1.25,.276]}>
   <RoundedBox castShadow receiveShadow args={[.22,.40,.065]} radius={.025}><meshStandardMaterial color="#4d4740" roughness={.48} metalness={.35}/></RoundedBox>
   <mesh position={[0,.075,.04]}><circleGeometry args={[.047,24]}/><meshBasicMaterial color={locked?"#d08768":"#c5e6bd"}/></mesh>
   <mesh castShadow receiveShadow position={[0,-.065,.04]}><circleGeometry args={[.061,24]}/><meshStandardMaterial color="#c3a77c" metalness={.45} roughness={.4}/></mesh>
   <mesh castShadow receiveShadow position={[0,-.065,.05]} rotation={[0,0,Math.PI/4]}><boxGeometry args={[.039,.039,.012]}/><meshBasicMaterial color="#fff4d2"/></mesh>
  </group>
 </group>;
}

export function GalleryDetails({onPoint,nearId}:{onPoint:(p:ExplorePoint)=>void;nearId:string|null}){
 return <>
 {MEMORY_POINTS.map(([x,z],i)=>{
  const point=EXPLORE_POINTS.find(p=>p.id==="memory-"+i)!;
  const letter=EXPLORE_POINTS.find(p=>p.id==="letter-"+i)!;
  const nearWallX=Math.abs(x)>10;
  return <group key={i}>
   {nearId===point.id&&<Plaque label={MUSEUM_STORY.memories[i].title} position={[x,1.45,z]} detail="E · Open memory" onClick={()=>onPoint(point)}/>}
   <group position={[letter.x,.95,letter.z]} rotation={[0,nearWallX?Math.PI/2:0,0]} onClick={e=>{e.stopPropagation();onPoint(letter);}}>
    <mesh castShadow receiveShadow position={[0,-.44,0]}><cylinderGeometry args={[.22,.27,.8,18]}/><SurfaceMaterial kind="stone" color="#b9a58a"/></mesh>
    <mesh castShadow receiveShadow rotation={[-.48,0,0]}><boxGeometry args={[.48,.30,.055]}/><meshStandardMaterial color="#fff0d2"/></mesh>
    <mesh castShadow receiveShadow position={[0,.015,.04]}><sphereGeometry args={[.055,10,8]}/><meshStandardMaterial color="#a84959"/></mesh>
   </group>
   {nearId===letter.id&&<Plaque label="Love letter" position={[letter.x,1.47,letter.z]} detail="E · Read" onClick={()=>onPoint(letter)}/>}
  </group>;
 })}
 <Portal position={[0,0,-9.9]} depth={1.99} height={4.78} elevator label="Rooftop garden" onClick={()=>onPoint(EXPLORE_POINTS.find(p=>p.id==="lift")!)}/>
 </>;
}

const seeded=(i:number)=>{const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x);};
function Starfield(){
 const positions=useMemo(()=>{
  const data=new Float32Array(340*3);
  for(let i=0;i<340;i++){data[i*3]=(seeded(i*3)-.5)*110;data[i*3+1]=8+seeded(i*3+1)*44;data[i*3+2]=(seeded(i*3+2)-.5)*110;}
  return data;
 },[]);
 const star=useRef<THREE.Mesh>(null);
 useFrame(({clock})=>{if(star.current){const t=clock.elapsedTime%18;star.current.visible=t<2.8;star.current.position.set(-15+t*12,19-t*2.5,-17);}});
 return <group>
  <points><bufferGeometry><bufferAttribute attach="attributes-position" args={[positions,3]}/></bufferGeometry><pointsMaterial color="#fff5d6" size={.095} sizeAttenuation transparent opacity={.88}/></points>
  <mesh position={[12,18,-25]}><sphereGeometry args={[2.3,28,20]}/><meshBasicMaterial color="#fff1c7"/></mesh>
  <mesh ref={star} rotation={[0,0,-.23]}><boxGeometry args={[2.7,.04,.04]}/><meshBasicMaterial color="#ffeaca" transparent opacity={.9}/></mesh>
 </group>;
}

function FallingPetals({count=90,celebrate=false}:{count?:number;celebrate?:boolean}){
 const ref=useRef<THREE.InstancedMesh>(null);
 const dummy=useMemo(()=>new THREE.Object3D(),[]);
 useFrame(({clock})=>{
  if(!ref.current)return;
  const t=clock.elapsedTime;
  for(let i=0;i<count;i++){
   const d=seeded(i*5), span=celebrate?10:15;
   dummy.position.set((d-.5)*span+.45*Math.sin(t+i), 5-((t*(.42+seeded(i)*.35)+seeded(i*7)*5)%5), (seeded(i*11)-.5)*span+.25*Math.cos(t+i));
   dummy.rotation.set(t*.5+i,t*.3+i,i+t*.4);dummy.scale.setScalar(.06+seeded(i*4)*.045);dummy.updateMatrix();ref.current.setMatrixAt(i,dummy.matrix);
  }ref.current.instanceMatrix.needsUpdate=true;
 });
 return <instancedMesh ref={ref} args={[undefined,undefined,count]}><sphereGeometry args={[1,5,4]}/><meshBasicMaterial color={celebrate?"#ff8aa4":"#d98b9a"}/></instancedMesh>;
}

function FloatingHearts(){
 const ref=useRef<THREE.InstancedMesh>(null);
 const dummy=useMemo(()=>new THREE.Object3D(),[]);
 const geometry=useMemo(()=>{
  const heart=new THREE.Shape();
  heart.moveTo(0,-.65);heart.bezierCurveTo(-1.25,.1,-.75,.95,0,.42);heart.bezierCurveTo(.75,.95,1.25,.1,0,-.65);
  return new THREE.ExtrudeGeometry(heart,{depth:.18,bevelEnabled:true,bevelSegments:1,bevelSize:.045,bevelThickness:.035,steps:1});
 },[]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 useFrame(({clock})=>{
  if(!ref.current)return;
  for(let i=0;i<26;i++){const t=(clock.elapsedTime*.30+seeded(i))%1;dummy.position.set((seeded(i*9)-.5)*6+t*.15*Math.sin(i),.4+t*5,(seeded(i*4)-.5)*5);dummy.rotation.set(.18,t*Math.PI*2,0);dummy.scale.setScalar(.08+.14*Math.sin(Math.PI*t));dummy.updateMatrix();ref.current.setMatrixAt(i,dummy.matrix);}
  ref.current.instanceMatrix.needsUpdate=true;
 });
 return <instancedMesh ref={ref} args={[geometry,undefined,26]}><meshBasicMaterial color="#ff8baf" toneMapped={false}/></instancedMesh>;
}
function Fireworks(){
 const ref=useRef<THREE.InstancedMesh>(null);
 const dummy=useMemo(()=>new THREE.Object3D(),[]);
 useFrame(({clock})=>{
  if(!ref.current)return;
  for(let i=0;i<160;i++){
   const group=Math.floor(i/40),phase=(clock.elapsedTime*.7+group*.37)%1;
   const theta=seeded(i*3)*Math.PI*2,phi=Math.acos(seeded(i*7)*2-1),r=phase*3.2;
   dummy.position.set((group-1.5)*3+r*Math.sin(phi)*Math.cos(theta),3.7+r*Math.cos(phi)-phase*phase,-3+r*Math.sin(phi)*Math.sin(theta));
   dummy.scale.setScalar(.045*Math.max(.15,1-phase));dummy.updateMatrix();ref.current.setMatrixAt(i,dummy.matrix);
  }ref.current.instanceMatrix.needsUpdate=true;
 });
 return <instancedMesh ref={ref} args={[undefined,undefined,160]}><sphereGeometry args={[1,6,5]}/><meshBasicMaterial color="#ffcb75" toneMapped={false}/></instancedMesh>;
}
// Detailed blossoms, leaves and stems are instanced: four drawing calls
// per bed rather than hundreds of independent petal meshes.
function FlowerBed({x,z}:{x:number;z:number}){
 const stems=useRef<THREE.InstancedMesh>(null),leaves=useRef<THREE.InstancedMesh>(null);
 const petals=useRef<THREE.InstancedMesh>(null),centers=useRef<THREE.InstancedMesh>(null);
 useLayoutEffect(()=>{
  if(!stems.current||!leaves.current||!petals.current||!centers.current)return;
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  const colors=["#f1d8ca","#ad465d","#e8a3b1","#f8e8d4"];
  const set=(mesh:THREE.InstancedMesh,index:number,position:[number,number,number],scale:[number,number,number],rotation:[number,number,number],hex:string)=>{
    dummy.position.set(...position);dummy.scale.set(...scale);dummy.rotation.set(...rotation);dummy.updateMatrix();
    mesh.setMatrixAt(index,dummy.matrix);mesh.setColorAt(index,color.set(hex));
  };
  for(let i=0;i<9;i++){
    const xx=seeded(i*13+x*11)*.82-.41,zz=seeded(i*19+z*5)*1.24-.62,h=.30+seeded(i*7+x-z)*.37;
    const y=.45+h,turn=seeded(i*23+z)*Math.PI*2;
    set(stems.current,i,[xx,.45+h/2,zz],[.017,h,.017],[0,0,0],"#4f7447");
    for(let j=0;j<2;j++){
      const sign=j?1:-1;
      set(leaves.current,i*2+j,[xx+sign*.065,.45+h*(.30+j*.24),zz],[.10,.017,.046],[0,turn+Math.PI*j,sign*.35],"#648b4f");
    }
    for(let j=0;j<6;j++){
      const a=turn+j*Math.PI/3;
      set(petals.current,i*6+j,[xx+Math.cos(a)*.063,y+.016,zz+Math.sin(a)*.063],
        [.077,.026,.047],[0,-a,.13],colors[(i+Math.floor(Math.abs(x)))%colors.length]);
    }
    set(centers.current,i,[xx,y+.035,zz],[.039,.025,.039],[0,0,0],i%3===1?"#bc8146":"#d8ae65");
  }
  for(const mesh of [stems.current,leaves.current,petals.current,centers.current]){
    mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  }
 },[x,z]);
 return <group position={[x,0,z]}>
  <RoundedBox castShadow receiveShadow args={[1.15,.42,1.65]} radius={.065} position={[0,.21,0]}>
    <SurfaceMaterial kind="stone" color="#917a64" roughness={.8}/>
  </RoundedBox>
  <RoundedBox receiveShadow args={[1.02,.055,1.52]} radius={.022} position={[0,.43,0]}>
    <SurfaceMaterial kind="grass" color="#594431" roughness={1} bumpScale={.018}/>
  </RoundedBox>
  <instancedMesh ref={stems} args={[undefined,undefined,9]} receiveShadow>
    <cylinderGeometry args={[1,1,1,6]}/><meshStandardMaterial color="#ffffff" roughness={.87}/>
  </instancedMesh>
  <instancedMesh ref={leaves} args={[undefined,undefined,18]} receiveShadow>
    <sphereGeometry args={[1,8,5]}/><meshStandardMaterial color="#ffffff" roughness={.84}/>
  </instancedMesh>
  <instancedMesh ref={petals} args={[undefined,undefined,54]} castShadow receiveShadow>
    <sphereGeometry args={[1,8,6]}/><meshStandardMaterial color="#ffffff" roughness={.82}/>
  </instancedMesh>
  <instancedMesh ref={centers} args={[undefined,undefined,9]} receiveShadow>
    <sphereGeometry args={[1,8,5]}/><meshStandardMaterial color="#ffffff" roughness={.8}/>
  </instancedMesh>
 </group>;
}
function Lanterns(){
 const ref=useRef<THREE.Group>(null);
 useFrame(({clock})=>{ref.current?.children.forEach((child,i)=>{child.position.y=3.1+seeded(i)*2+.16*Math.sin(clock.elapsedTime*.6+i);});});
 return <group ref={ref}>{Array.from({length:22},(_,i)=><group key={i} position={[(seeded(i*3)-.5)*14,3.2,(seeded(i*3+1)-.5)*14]}>
  <mesh><cylinderGeometry args={[.135,.205,.35,12]}/><meshStandardMaterial color="#f3c995" emissive="#ffae4f" emissiveIntensity={1.4} roughness={.88}/></mesh>
  {[-.166,.166].map(y=><mesh key={y} position={[0,y,0]}><torusGeometry args={[y>0?.135:.195,.013,6,16]}/><meshStandardMaterial color="#98754b" metalness={.44} roughness={.55}/></mesh>)}
  <mesh position={[0,-.19,0]}><sphereGeometry args={[.043,8,6]}/><meshBasicMaterial color="#fff0ac" toneMapped={false}/></mesh>
 </group>)}</group>;
}
function MoonSky(){
 // A quiet graduated night sky, rendered behind the rooftop geometry.
 const material=useMemo(()=>new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,
  vertexShader:"varying vec3 d; void main(){d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
  fragmentShader:"varying vec3 d; void main(){float h=smoothstep(-0.12,0.67,normalize(d).y); vec3 c=mix(vec3(0.079,0.095,0.155),vec3(0.009,0.018,0.055),h); gl_FragColor=vec4(c,1.0);}"
 }),[]);
 useEffect(()=>()=>material.dispose(),[material]);
 return <>
  <mesh material={material} renderOrder={-100}><sphereGeometry args={[63,32,16]}/></mesh>
  <mesh position={[-17,23,-21]}>
    <sphereGeometry args={[1.28,24,16]}/><meshBasicMaterial color="#fff4db" toneMapped={false}/>
  </mesh>
 </>;
}
function PathLantern({position}:{position:[number,number,number]}){
 return <group position={position}>
  <mesh castShadow receiveShadow position={[0,.12,0]}><cylinderGeometry args={[.12,.15,.24,10]}/><meshStandardMaterial color="#6b5944" metalness={.56} roughness={.6}/></mesh>
  <mesh position={[0,.31,0]}><cylinderGeometry args={[.085,.085,.19,12]}/><meshStandardMaterial color="#ffe7b3" emissive="#ffbb66" emissiveIntensity={1.8} roughness={.56}/></mesh>
  <mesh castShadow position={[0,.43,0]}><coneGeometry args={[.135,.10,10]}/><meshStandardMaterial color="#6b5944" metalness={.56} roughness={.58}/></mesh>
 </group>;
}
function GardenSwing({motion,viewerPosition}:{motion:SwingRef;viewerPosition:ViewerPosition}){
 const moving=useRef<THREE.Group>(null);
 useFrame(()=>{if(moving.current)moving.current.rotation.x=motion.current.angle;});
 return <group position={[SWING_X,0,SWING_Z-32]}>
  {/* Posts and crossbar remain fixed. */}
  {[-1.24,1.24].map(x=><mesh castShadow receiveShadow key={x} position={[x,1.4,0]}><cylinderGeometry args={[.06,.07,2.8,10]}/><SurfaceMaterial kind="wood" color="#805d42"/></mesh>)}
  <mesh castShadow receiveShadow position={[0,SWING_PIVOT_HEIGHT,0]}><boxGeometry args={[2.65,.13,.13]}/><SurfaceMaterial kind="wood" color="#805d42"/></mesh>
  {/* Hang both ropes and the complete bench from the overhead pivot. */}
  <group ref={moving} position={[0,SWING_PIVOT_HEIGHT,0]}>
   {[-1,1].map(x=><mesh castShadow receiveShadow key={x} position={[x,-(SWING_PIVOT_HEIGHT-.46)/2,0]}>
    <cylinderGeometry args={[.014,.014,SWING_PIVOT_HEIGHT-.46,8]}/><SurfaceMaterial kind="fabric" color="#c4a46f"/>
   </mesh>)}
   <RoundedBox castShadow receiveShadow args={[2.22,.15,.64]} radius={.06} position={[0,.46-SWING_PIVOT_HEIGHT,0]}><SurfaceMaterial kind="fabric" color="#d4bda2"/></RoundedBox>
   <RoundedBox castShadow receiveShadow args={[2.22,.45,.12]} radius={.05} position={[0,.71-SWING_PIVOT_HEIGHT,.27]}><SurfaceMaterial kind="wood" color="#987b5c"/></RoundedBox>
  </group>
  <Plaque viewerPosition={viewerPosition} label="Sit together" detail="E · Garden swing" position={[0,3,0]}/>
 </group>;
}

export function RooftopGarden({story,onPoint,viewerPosition,swingMotion}:{story:StoryState;onPoint:(p:ExplorePoint)=>void;viewerPosition:ViewerPosition;swingMotion:SwingRef}){
 return <group position={[0,5.2,32]}>
  <mesh receiveShadow position={[0,-.10,0]}><boxGeometry args={[18,.2,18]}/><SurfaceMaterial kind="grass" color="#74865a"/></mesh>
  <mesh receiveShadow position={[0,.014,0]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[4.7,17]}/><SurfaceMaterial kind="paving" color="#c8b99e"/></mesh>
  <mesh receiveShadow position={[0,.028,0]} rotation={[-Math.PI/2,0,0]}><circleGeometry args={[3.7,60]}/><SurfaceMaterial kind="stone" color="#d7c6a8" roughness={.68}/></mesh>
  {[-8.8,8.8].map(edge=><group key={edge}>
   <mesh castShadow receiveShadow position={[edge,.62,0]}><boxGeometry args={[.16,1.24,17.7]}/><SurfaceMaterial kind="stone" color="#aa9980" roughness={.74}/></mesh>
   <mesh castShadow receiveShadow position={[0,.62,edge]}><boxGeometry args={[17.7,1.24,.16]}/><SurfaceMaterial kind="stone" color="#aa9980" roughness={.74}/></mesh>
   <mesh castShadow receiveShadow position={[edge,1.27,0]}><boxGeometry args={[.23,.12,17.9]}/><SurfaceMaterial kind="stone" color="#c7baa4"/></mesh>
   <mesh castShadow receiveShadow position={[0,1.27,edge]}><boxGeometry args={[17.9,.12,.23]}/><SurfaceMaterial kind="stone" color="#c7baa4"/></mesh>
  </group>)}
  {[-7.1,7.1].flatMap(x=>[-5.9,-2.7,.7,5.7].map(z=><FlowerBed key={x+":"+z} x={x} z={z}/>))}
  <GardenSwing motion={swingMotion} viewerPosition={viewerPosition}/>
  <MoonSky/><Starfield/><Lanterns/><FallingPetals/>
  {/* Lanterns stay in the planting strip, so no walking/collision changes. */}
  {[-7.95,7.95].flatMap(x=>[-6.5,-2.2,2.2,6.5].map(z=><PathLantern key={x+":"+z} position={[x,0,z]}/>))}
  {[-7.0,7.0].map(x=><pointLight key={x} position={[x,1.0,.2]} intensity={6} color="#ffc98c" distance={5} decay={2}/>)}
  <Plaque viewerPosition={viewerPosition} label="Dance beneath the stars" position={[0,2.1,0]}/>
  <Portal position={[0,0,7.78]} rotation={Math.PI} depth={.95} height={3.52} elevator label="Museum elevator" onClick={()=>onPoint(EXPLORE_POINTS.find(p=>p.id==="return")!)}/>
  <Portal position={[0,0,-7.78]} depth={.95} height={3.52} label="One last surprise" locked={!story.unlocked} onClick={()=>onPoint(EXPLORE_POINTS.find(p=>p.id==="final")!)}/>
 </group>;
}
export function ProposalRoom({story,onPoint,viewerPosition}:{story:StoryState;onPoint:(p:ExplorePoint)=>void;viewerPosition:ViewerPosition}){
 const celebration=!!story.celebration&&Date.now()-story.celebration.startedAt<18000;
 return <group position={[32,0,0]}>
  <mesh receiveShadow position={[0,-.08,0]}><boxGeometry args={[14,.16,14]}/><SurfaceMaterial kind="stone" color="#bc9e8f" roughness={.48}/></mesh>
  {[-6.9,6.9].map(x=><mesh castShadow receiveShadow key={x} position={[x,2,0]}><boxGeometry args={[.22,4,14]}/><SurfaceMaterial kind="plaster" color="#65434a"/></mesh>)}
  {[-6.9,6.9].map(z=><mesh castShadow receiveShadow key={z} position={[0,2,z]}><boxGeometry args={[14,4,.22]}/><SurfaceMaterial kind="plaster" color="#65434a"/></mesh>)}
  <mesh receiveShadow rotation={[-Math.PI/2,0,0]} position={[0,.013,0]}><planeGeometry args={[3.3,12]}/><SurfaceMaterial kind="fabric" color="#a05a6d"/></mesh>
  {/* Wood wainscot and brass rails give the secret room real depth.
      Everything is mounted to the outer walls, not the walking route. */}
  {[-6.76,6.76].map(edge=><group key={edge}>
    <mesh castShadow receiveShadow position={[edge,.53,0]}><boxGeometry args={[.09,1.06,13.55]}/><SurfaceMaterial kind="wood" color="#704b41"/></mesh>
    <mesh receiveShadow position={[0,.53,edge]}><boxGeometry args={[13.55,1.06,.09]}/><SurfaceMaterial kind="wood" color="#704b41"/></mesh>
    <mesh receiveShadow position={[edge,1.07,0]}><boxGeometry args={[.10,.055,13.55]}/><meshStandardMaterial color="#c5a572" metalness={.63} roughness={.42}/></mesh>
    <mesh receiveShadow position={[0,1.07,edge]}><boxGeometry args={[13.55,.055,.10]}/><meshStandardMaterial color="#c5a572" metalness={.63} roughness={.42}/></mesh>
  </group>)}
  <mesh receiveShadow position={[0,4.04,0]}><boxGeometry args={[14,.08,14]}/><SurfaceMaterial kind="plaster" color="#89636a"/></mesh>
  {[-1.57,1.57].map(x=><mesh key={x} receiveShadow rotation={[-Math.PI/2,0,0]} position={[x,.018,0]}><planeGeometry args={[.035,12]}/><meshStandardMaterial color="#c5a575" metalness={.4} roughness={.65}/></mesh>)}
  {[-1.9,1.9].flatMap(x=>Array.from({length:10},(_,i)=><group key={x+":"+i} position={[x,0,5-i*1.12]}>
    <mesh castShadow receiveShadow position={[0,.16,0]}><cylinderGeometry args={[.09,.09,.32,10]}/><meshStandardMaterial color="#fff4d5"/></mesh>
    <mesh position={[0,.36,0]} scale={[.75,1.6,.75]}><sphereGeometry args={[.035,8,6]}/><meshBasicMaterial color="#ffce7d" toneMapped={false}/></mesh>
  </group>))}
  {[-3.8,3.8].flatMap(x=>[-4.7,-1.3,2.1].map(z=><FlowerBed key={x+":"+z} x={x} z={z}/>))}
  <group position={[0,2,-4.8]}>
   <mesh><torusGeometry args={[2.05,.038,12,80,Math.PI]}/><meshStandardMaterial color="#f8cd8a" metalness={.7}/></mesh>
   {Array.from({length:30},(_,i)=><mesh key={i} position={[Math.cos(i*Math.PI/29)*2.05,Math.sin(i*Math.PI/29)*2.05,0]}><sphereGeometry args={[.10,10,8]}/><meshBasicMaterial color={i%2?"#f8b0bc":"#ffe2ae"}/></mesh>)}
   <Plaque viewerPosition={viewerPosition} label={MUSEUM_STORY.proposalTitle} position={[0,.65,.2]}/>
  </group>
  {/* Three warm pools of light along the rose-colored runner. */}
  <pointLight position={[0,1.35,-2.0]} color="#ffc58a" intensity={7} distance={5} decay={2}/>
  <FallingPetals celebrate={celebration}/>
  {celebration&&<><Fireworks/><FloatingHearts/><Plaque viewerPosition={viewerPosition} label="A new chapter begins ♥" position={[0,3.5,0]}/></>}
  <Portal position={[0,0,6.65]} rotation={Math.PI} depth={.15} height={3.98} elevator label="Back to the garden" onClick={()=>onPoint(EXPLORE_POINTS.find(p=>p.id==="garden-return")!)}/>
 </group>;
}

export function SceneCapture({capture}:{capture:{current:(()=>void)|null}}){
 const {gl,scene,camera}=useThree();
 useEffect(()=>{
  const save=()=>{gl.render(scene,camera);gl.domElement.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="our-museum-memory.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},"image/png");};
  capture.current=save;return()=>{capture.current=null;};
 },[gl,scene,camera,capture]);
 return null;
}
