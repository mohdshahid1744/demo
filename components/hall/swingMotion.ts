import * as THREE from "three";

// Same coordinates as the existing rooftop bench and its overhead crossbar.
export const SWING_X = -5.6;
export const SWING_Z = 34;
export const SWING_PIVOT_HEIGHT = 2.75;
export const SWING_PIVOT_Y = 5.2 + SWING_PIVOT_HEIGHT;
export const SWING_FADE_MS = 1600;
const PERIOD_MS = 3800;
const AMPLITUDE = .17; // about 10 degrees, a gentle back-and-forth arc

export type SwingMotion = {
  startedAt: number;
  stoppedAt: number;
  serverOffset: number | null;
  angle: number;
};
export type SwingRef = {current:SwingMotion};

export function emptySwing():SwingMotion {
  return {startedAt:0,stoppedAt:0,serverOffset:null,angle:0};
}
function smooth(t:number) {
  const v=THREE.MathUtils.clamp(t,0,1);
  return v*v*(3-2*v);
}

export function swingAngle(startedAt:number,stoppedAt:number,now:number) {
  if(!startedAt||now<=startedAt||(stoppedAt&&now>=stoppedAt+SWING_FADE_MS))return 0;
  const elapsed=now-startedAt;
  const fadeIn=smooth(elapsed/SWING_FADE_MS);
  const fadeOut=stoppedAt?1-smooth((now-stoppedAt)/SWING_FADE_MS):1;
  return AMPLITUDE*fadeIn*fadeOut*Math.sin(2*Math.PI*elapsed/PERIOD_MS);
}

export function receiveSwing(ref:SwingRef,data:unknown,serverNow:unknown) {
  if(!data||typeof data!=="object"||typeof serverNow!=="number"||!Number.isFinite(serverNow))return;
  const {startedAt,stoppedAt}=data as Partial<SwingMotion>;
  if(typeof startedAt!=="number"||typeof stoppedAt!=="number"||
     !Number.isFinite(startedAt)||!Number.isFinite(stoppedAt))return;
  const measured=serverNow-Date.now();
  const s=ref.current;
  s.serverOffset=s.serverOffset===null?measured:THREE.MathUtils.lerp(s.serverOffset,measured,.08);
  s.startedAt=startedAt;
  s.stoppedAt=stoppedAt;
}

// Called once per animation frame before both the seat and players render.
export function updateSwing(ref:SwingRef) {
  const s=ref.current;
  s.angle=swingAngle(s.startedAt,s.stoppedAt,Date.now()+(s.serverOffset??0));
}

// Rotate the visual avatar around exactly the same world-space pivot as the
// bench. Keep its logical root still for movement, seat allocation and networking.
export function applySwingVisual(visual:THREE.Group, root:THREE.Group, motion:SwingRef, sit:number) {
  const p=root.position;
  const attached=Math.abs(p.x-SWING_X)<1.45&&Math.abs(p.z-SWING_Z)<1.45&&Math.abs(p.y-5.2)<.1;
  const angle=attached?motion.current.angle*smooth(sit):0;
  if(Math.abs(angle)<1e-7){
    visual.position.set(0,0,0);
    visual.quaternion.identity();
    return;
  }
  const c=Math.cos(angle),s=Math.sin(angle);
  const dy=p.y-SWING_PIVOT_Y,dz=p.z-SWING_Z;
  const offsetY=dy*(c-1)-dz*s;
  const offsetZ=dy*s+dz*(c-1);
  const yaw=root.rotation.y;
  const sy=Math.sin(yaw),cy=Math.cos(yaw);
  // Convert the world-space translation and X-axis rotation into local yaw.
  visual.position.set(-sy*offsetZ,offsetY,cy*offsetZ);
  visual.quaternion.set(cy*Math.sin(angle/2),0,sy*Math.sin(angle/2),Math.cos(angle/2));
}
