"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, RoundedBox, useGLTF, useTexture,useVideoTexture} from "@react-three/drei";
import RealisticRose from "@/components/hall/RealisticRose";
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import type { Look } from "@/lib/look";

import {
  MODEL_PATHS,
  toModelLook,
} from "@/components/customize/modelLook";

import { MUSEUM_STORY, EMPTY_STORY, worldZone, floorY, EXPLORE_POINTS, type CinemaState, type StoryState, type ExplorePoint, type MuseumZone } from "@/lib/museumStory";
import { CinemaVideo, CinemaSlideshow, createAmbientMusic, GalleryDetails, RooftopGarden, ProposalRoom, SceneCapture } from "./MuseumExperience";
import { applySwingVisual, emptySwing, receiveSwing, updateSwing, type SwingRef } from "./swingMotion";
import TouchJoystick, { resetJoystick, useTouchControls, type JoystickInput } from "./TouchJoystick";
import { MuseumLighting, type Accent } from "./MuseumLighting";
import { AvatarContactShadow, MuseumSurfaces, SurfaceMaterial } from "./MuseumSurfaces";
// Five frames are interactive story memories. The remaining seven are photo-only frames.
const MEMORY_PHOTOS = MUSEUM_STORY.memories.slice(0, 5).map((memory) => memory.photo);
const PHOTO_ONLY_PHOTOS = [
  "/photos/photo7.jpeg",
  "/photos/photo8.jpeg",
  "/photos/photo9.jpeg",
  "/photos/photo10.jpeg",
  "/photos/photo12.jpeg",
  "/photos/photo13.jpeg",
  "/photos/photo14.jpeg",
];
const FRAME_PHOTOS = [...MEMORY_PHOTOS, ...PHOTO_ONLY_PHOTOS];

const MOVEMENT_KEYS = [
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown",
  "ArrowLeft", "ArrowRight",
];

// PHOTO FRAME
function PhotoFrame({
  src,
  position,
  rotation,
  onSelect,
}: {
  src: string;
  position: [number, number, number];
  rotation: number;
  onSelect: (src: string) => void;
}) {
  const texture = useTexture(src);

  const photoTexture = useMemo(() => {
    const t = texture.clone();

    t.colorSpace = THREE.SRGBColorSpace;

    const image = t.image as { width: number; height: number };
    const imageAspect = image.width / Math.max(1, image.height);

    // Inner photograph area
    const photoWidth = 2.12;
    const photoHeight = 1.62;
    const frameAspect = photoWidth / photoHeight;

    // Cover the complete frame without stretching
    if (imageAspect > frameAspect) {
      const repeatX = frameAspect / imageAspect;
      t.repeat.set(repeatX, 1);
      t.offset.set((1 - repeatX) / 2, 0);
    } else {
      const repeatY = imageAspect / frameAspect;
      t.repeat.set(1, repeatY);
      t.offset.set(0, (1 - repeatY) / 2);
    }

    t.needsUpdate = true;
    return t;
  }, [texture]);

  return (
    <group
      position={position}
      rotation={[0, rotation, 0]}
      onClick={(event) => {
        if (event.button !== 0 || event.delta > 5) return;
        event.stopPropagation();
        onSelect(src);
      }}
    >
      {/* Wooden frame */}
      <RoundedBox
        args={[2.35, 1.85, 0.105]}
        radius={0.024}
        smoothness={3}
        castShadow
        receiveShadow
      >
        <SurfaceMaterial kind="wood" color="#785037" roughness={0.48} />
      </RoundedBox>

      {/* Gold frame details */}
      {[-1.105, 1.105].map(x => (
        <mesh key={x} position={[x, 0, 0.061]} receiveShadow>
          <boxGeometry args={[0.025, 1.72, 0.022]} />
          <meshStandardMaterial
            color="#b39a6c"
            metalness={0.65}
            roughness={0.37}
          />
        </mesh>
      ))}

      {[-0.855, 0.855].map(y => (
        <mesh key={y} position={[0, y, 0.061]} receiveShadow>
          <boxGeometry args={[2.23, 0.025, 0.022]} />
          <meshStandardMaterial
            color="#b39a6c"
            metalness={0.65}
            roughness={0.37}
          />
        </mesh>
      ))}

      {/* Cream backing */}
      <mesh position={[0, 0, 0.058]} receiveShadow>
        <boxGeometry args={[2.18, 1.68, 0.025]} />
        <meshStandardMaterial color="#faf3e6" />
      </mesh>

      {/* Full-size photograph */}
      <mesh position={[0, 0, 0.075]} receiveShadow>
        <planeGeometry args={[2.12, 1.62]} />
        <meshStandardMaterial
          map={photoTexture}
          roughness={0.77}
          emissiveMap={photoTexture}
          emissive="#ffffff"
          emissiveIntensity={0.13}
        />
      </mesh>
    </group>
  );
}

// SQUARE MUSEUM CONFIGURATION
type Solid = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
};

const ROOM_HALF = 12;
const PLAYER_RADIUS = 0.36;
const ROOM_HEIGHT = 4.8;

const OUTER_WALLS: Solid[] = [
  { x: -12, z: 0, w: 0.24, d: 24.24, h: ROOM_HEIGHT },
  { x: 12, z: 0, w: 0.24, d: 24.24, h: ROOM_HEIGHT },
  { x: 0, z: -12, w: 24.24, d: 0.24, h: ROOM_HEIGHT },
  { x: 0, z: 12, w: 24.24, d: 0.24, h: ROOM_HEIGHT },
];

// Eight walls make a central gallery with four wide entrances.
// Each opening is 3.2 metres across, so you can walk around
// the middle gallery and enter it from any direction.
const PARTITIONS: Solid[] = [-1, 1].flatMap((side) =>
  [-3.35, 3.35].flatMap((offset) => [
    { x: offset, z: side * 5, w: 3.5, d: 0.30, h: 3.45 },
    { x: side * 5, z: offset, w: 0.30, d: 3.5, h: 3.45 },
  ])
);

const EXHIBITS = [
  { x: 0, z: 0.35, kind: "ring" },
  { x: -2.65, z: -2.55, kind: "vase" },
  { x: 2.65, z: -2.55, kind: "gem" },
] as const;

const DISPLAY_SOLIDS: Solid[] = EXHIBITS.map(({ x, z }) => ({
  x, z, w: 1.3, d: 1.3, h: 2.01,
}));

// East-wing lounge. Keep the sofa's front and the television facing one another.
const SOFA: Solid = { x: 8.55, z: 4.9, w: 3.2, d: 1.1, h: 1.05 };
const TV_CONSOLE: Solid = { x: 8.55, z: 0.55, w: 3.15, d: 0.58, h: 2.4 };
const CINEMA_WALLS:Solid[]=[
 {x:8.55,z:-.62,w:6.6,d:.22,h:3.45},
 {x:8.55,z:6.8,w:6.6,d:.22,h:3.45},
];
// These match the real enclosed portal meshes and the server's pair-stage collision.
const MUSEUM_LIFT:Solid={x:0,z:-10.725,w:3.30,d:2.33,h:4.78};
const GARDEN_DOORS:Solid[]=[
 {x:0,z:40.095,w:3.30,d:1.29,h:3.52},
 {x:0,z:23.90,w:3.30,d:1.28,h:3.52},
];
const FINAL_LIFT:Solid={x:32,z:6.57,w:3.30,d:.46,h:3.98};
const SEAT_HEIGHT = 0.50;
const TV_PHOTO = "/photos/video.mp4";
const STAND_POINT = { x: SOFA.x, z: SOFA.z - 1.35 };
const SEAT_OFFSETS = [-0.94, 0, 0.94];
const SPAWN_X = [0, -1.35, 1.35, 2.7];

type PlayerPose = {
  x: number; z: number; yaw: number; phase: number; walk: number; sit: number;
};
type OnlinePlayer = {
  id: string; slot: number; look: Look; pose: PlayerPose;
};
type Session = {
  id: string; slot: number; hostId: string; roomId: string;
  players: OnlinePlayer[];
};
type SeatResult = { seat: number | null; reason?: string };

const REACTIONS = [
  ["wave", "Wave", "👋", false],
  ["nice", "Nice", "👍", false],
  ["agree", "Agree", "✓", false],
  ["celebrate", "Celebrate", "🎉", false],
  ["blowKiss", "Blow a kiss", "♥", false],
  ["dance", "Dance", "♫", false],
  ["surprised", "Surprised", "!", false],
  ["flower", "Flower", "🌹", false],
  ["propose", "Propose", "💍", true],
  ["holdHands", "Hold hands", "🤝", true],
  ["kiss", "Kiss", "♡", true],
  ["carry", "Carry", "↗", true],
  ["hug", "Hug", "♡", true],
  ["slowDance", "Slow dance", "♫", true],
  ["foreheadKiss", "Forehead kiss", "♥", true],
  ["piggyback", "Piggyback", "↗", true],
  ["giveRose", "Give a rose", "🌹", true],
  // ["selfie", "Couple selfie", "📷", true],
  ["walkHands", "Walk hand in hand", "🤝", true],
  ["watchHands", "Hold hands on sofa", "♡", true],
  
] as const;
type ReactionKind = typeof REACTIONS[number][0];
type Reaction = {
  id: string; kind: ReactionKind; actorId: string; targetId: string | null;
  placements: Record<string, { x: number; z: number; yaw: number }>;
  startAt: number; endAt: number | null; pending: boolean;
};
type Invitation = { id: string; kind: ReactionKind; fromId: string; fromName: string; expiresAt: number };
type ReactionRef = { current: Map<string, Reaction> };
type Joint = {
  bone: THREE.Object3D; rest: THREE.Quaternion;
  axes: THREE.Vector3[]; tracked: boolean; sign: number;
};
type GestureRig = { joints: Map<string, Joint>; scale: number };
type RigStatus = { count: number; arms: boolean };
type CarryAvatar = { root: THREE.Group; body: THREE.Group; rig: GestureRig; hipRest: THREE.Vector3 };
type CarryAvatars = { current: Map<string, CarryAvatar> };


function reactionLabel(kind: ReactionKind) {
  return REACTIONS.find(entry => entry[0] === kind)?.[1] ?? kind;
}

function makeGestureRig(object: THREE.Object3D, scale: number): GestureRig {
  const joints = new Map<string, Joint>();
  const names = ["Hips", "Head", "Neck", "Spine", "Chest", "UpperChest",
    ...["L", "R"].flatMap(side =>
      ["UpperArm", "LowerArm", "Hand", "UpperLeg", "LowerLeg", "Foot",
        "Index1", "Middle1", "Ring1", "Little1"].map(part => side + part))];
  const skinBones = new Map<string, THREE.Bone>();
  object.traverse(child => {
    const mesh = child as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) for (const bone of mesh.skeleton.bones) skinBones.set(bone.name, bone);
  });
  for (const name of names) {
    const sided = /^[LR]/.test(name);
    const vrmName = "J_Bip_" + (sided ? name[0] + "_" + name.slice(1) : "C_" + name);
    const bone = skinBones.get(vrmName) ?? object.getObjectByName(vrmName);
    if (!bone?.parent) continue;
    const inverse = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    const upper = sided ? object.getObjectByName("J_Bip_" + name[0] + "_UpperArm") : undefined;
    const lower = sided ? object.getObjectByName("J_Bip_" + name[0] + "_LowerArm") : undefined;
    const sign = upper && lower ? Math.sign(lower.getWorldPosition(new THREE.Vector3()).x - upper.getWorldPosition(new THREE.Vector3()).x) || 1 : 1;
    joints.set(name, { bone, rest: bone.quaternion.clone(),
      axes: [new THREE.Vector3(1,0,0), new THREE.Vector3(0,1,0), new THREE.Vector3(0,0,1)].map(v => v.applyQuaternion(inverse).normalize()),
      tracked: /UpperArm|LowerArm|UpperLeg|LowerLeg/.test(name), sign });
  }
  return { joints, scale };
}

function reactionAlive(reaction:Reaction|undefined,now:number){
  return !!reaction&&(reaction.endAt===null||now<reaction.endAt);
}
function mobileReaction(kind:ReactionKind|undefined){
  return kind==="walkHands"||kind==="carry";
}
function canControlReaction(reaction:Reaction|null,visitorId:string|undefined){
  return !reaction||(reaction.actorId===visitorId&&
    (reaction.kind==="walkHands"||(reaction.kind==="carry"&&reaction.endAt===null)));
}
function reactionWeight(reaction: Reaction, now: number) {
  return Math.max(0, Math.min(1, (now-reaction.startAt)/350, reaction.endAt===null?1:(reaction.endAt-now)/420));
}

// Original rig-driven gestures. These animate the actual VRoid bones, not the camera.
function applyGesture(rig: GestureRig, body: THREE.Group, reaction: Reaction | undefined, id: string) {
  for (const joint of rig.joints.values()) if (!joint.tracked) {
    joint.bone.quaternion.copy(joint.rest);
    joint.bone.updateMatrix();
  }
  body.quaternion.identity();
  body.position.x = 0;
  body.position.z = 0;
  if (!reaction) return;
  const now = Date.now();
  const w = reactionWeight(reaction, now);
  if (w <= 0) return;
  const t = Math.max(0, (now-reaction.startAt)/1000);
  // An unrigged model cannot bend its limbs. Give visible feedback rather than
  // failing silently, while the HUD reports that a rigged avatar is required.
  if (!rig.joints.size) {
    body.position.y += .065 * w * Math.abs(Math.sin(t*5)) * rig.scale;
    body.rotation.z = .075 * w * Math.sin(t*5);
    return;
  }
  const target = id === reaction.targetId;
  const q = new THREE.Quaternion();
  const pose = (name: string, x=0, y=0, z=0) => {
    const joint = rig.joints.get(name);
    if (!joint) return;
    [x,y,z].forEach((angle,i) => {
      if (angle) joint.bone.quaternion.premultiply(q.setFromAxisAngle(joint.axes[i], angle*w));
    });
    joint.bone.updateMatrix();
  };
  const arm = (side: "L"|"R", forward: number, elbow: number, out=0, elbowOut=0) => {
    const sign = rig.joints.get(side+"UpperArm")?.sign ?? 1;
    pose(side+"UpperArm", forward, 0, sign*out);
    pose(side+"LowerArm", elbow, 0, sign*elbowOut);
  };
  const both = (forward: number, elbow: number, out=0, elbowOut=0) => {
    arm("L",forward,elbow,out,elbowOut); arm("R",forward,elbow,out,elbowOut);
  };
  const legs = (l: number, lk: number, r: number, rk: number) => {
    pose("LUpperLeg",l); pose("LLowerLeg",lk); pose("RUpperLeg",r); pose("RLowerLeg",rk);
  };
  const bob = (height: number) => { body.position.y += height*w*rig.scale; };
  switch (reaction.kind) {
    case "wave":
      arm("R",-.25,-.35,1.25,1.05 + .25*Math.sin(t*9));
      pose("RHand",0,.2,.28*Math.sin(t*9)); pose("Head",0,0,-.08); break;
    case "nice":
      arm("R",-.65,-1.12,.2); pose("RHand",-.15,-.4);
      for (const f of ["Index1","Middle1","Ring1","Little1"]) pose("R"+f,0,0,.65*(rig.joints.get("RHand")?.sign??1));
      pose("Head",.11*Math.sin(t*5)); break;
    case "agree":
      pose("Head",.42*Math.sin(t*5.5)); pose("Chest",.06*Math.sin(t*5.5)); break;
    case "celebrate":
      both(-.9,-.45,1.55,.35); pose("Chest",0,.10*Math.sin(t*6)); bob(.12*Math.abs(Math.sin(t*6))); break;
    case "blowKiss": {
      const reach = .5+.5*Math.sin(t*3-1.5);
      arm("R",-.65-.70*reach,-1.45*(1-reach)-.30,.15);
      pose("Head",-.10,0,.10); break;
    }
    case "dance":
      arm("R",-.5+.5*Math.sin(t*5),-.8, .45+.28*Math.sin(t*5));
      arm("L",-.5-.5*Math.sin(t*5),-.8, .45-.28*Math.sin(t*5));
      pose("Chest",0,.3*Math.sin(t*5),.13*Math.cos(t*5)); pose("Head",0,-.2*Math.sin(t*5));
      legs(-.2*Math.sin(t*5),.25*Math.max(0,Math.sin(t*5)),.2*Math.sin(t*5),.25*Math.max(0,-Math.sin(t*5)));
      bob(.07*Math.abs(Math.sin(t*5))); break;
    case "surprised":
      both(-.65,-1.35,.55,-.32); pose("Head",-.25); pose("Chest",-.12); bob(.035*Math.abs(Math.sin(t*6))); break;
    case "flower":
      arm("R",-.85,-.95,.10); pose("Head",.12,0,.09); break;
    case "propose":
      if (!reaction.pending && t>4.1) {
        both(-1.02,-.75,.25,-.16);pose("Head",.08,0,target?.09:-.09);
      } else if (target) {
        both(-.5,-1.3,.2); pose("Head",.20,0,.13); bob(.04*Math.abs(Math.sin(t*5)));
      } else {
        legs(-1.1,1.5,.35,1.48);
        pose("Chest",.08); pose("Head",-.17); arm("R",-1.0,-.8,.08); arm("L",-.45,-.4,.12);
        bob(-.39);
      } break;
    case "holdHands": {
      // Partners face the same direction; use the arm nearest the other visitor.
      const wantSign = target ? -1 : 1;
      const side = rig.joints.get("LUpperArm")?.sign === wantSign ? "L" : "R";
      arm(side,-.16,-.24,.50); pose("Head",0,wantSign*.18); break;
    }
    case "kiss":
      both(-.55,-.7,.35); pose("Chest",.12); pose("Head",-.06,0,target?-.20:.20);
      body.rotation.x = .10*w; break;
  
    case "hug":
      both(-1.02,-.75,.25,-.16);pose("Head",.06,0,target?.10:-.10);body.rotation.x=.035*w;break;
    case "slowDance":
      both(-.75,-.82,.34);pose("Chest",0,.07*Math.sin(t*2),.055*Math.sin(t*2));
      pose("Head",.10,0,.06*Math.sin(t*2));body.rotation.z=.055*Math.sin(t*2)*w;
      legs(-.08*Math.sin(t*3),.16*Math.abs(Math.sin(t*3)),.08*Math.sin(t*3),.16*Math.abs(Math.cos(t*3)));bob(.025*Math.abs(Math.sin(t*2)));break;
    case "foreheadKiss":
      both(-.62,-.75,.28);pose("Head",target?.10:.25,0,target?-.06:.08);body.rotation.x=(target?.06:.14)*w;break;
    case "piggyback":
      if(target){legs(-1.12,1.21,-1.12,1.21);both(-1.04,-.67,.12);pose("Head",.07);pose("LUpperLeg",0,0,.42*(rig.joints.get("LUpperLeg")?.sign??1));pose("RUpperLeg",0,0,.42*(rig.joints.get("RUpperLeg")?.sign??-1));}
      else{both(-.35,-1.04,.40);pose("Chest",.06);pose("Head",.08);}break;
    case "giveRose":
      if(target){arm("R",-.62,-1.02,.20);pose("Head",.15,0,.08);}else{arm("R",-.94,-.68,.10);pose("Head",.10);}break;
    // case "selfie":{
    //   const side=target?"L":"R";arm(side,-1.3,-.24,.38);pose("Head",0,0,target?-.10:.10);break;}
    case "walkHands":
    case "watchHands":{
      const a=reaction.placements[id],b=reaction.placements[target?reaction.actorId:reaction.targetId??""];
      const direction=a&&b?Math.sign((b.x-a.x)*Math.cos(a.yaw)-(b.z-a.z)*Math.sin(a.yaw)):(target?-1:1);
      const side=rig.joints.get("LUpperArm")?.sign===direction?"L":"R";
      arm(side,reaction.kind==="watchHands"?.22:-.16,-.24,.52);pose("Head",0,direction*.10);break;}
    case "carry":
      if (target) {
        // Curl into a comfortable seated shape. The paired carry solver
        // below lifts this pose around the pelvis, not around the feet.
        legs(-.76,1.06,-.68,1.00);
        both(-.48,-1.16,.12);
        pose("Head",.20,0,-.08);
      } else {
        pose("Chest",-.035); pose("Head",.13);
      } break;
  }
}

// Rotate a bone in its parent's coordinate system toward a world-space target.
function aimCarryBone(bone: THREE.Object3D, child: THREE.Object3D, goal: THREE.Vector3) {
  if (!bone.parent) return;
  const origin = bone.getWorldPosition(new THREE.Vector3());
  const current = child.getWorldPosition(new THREE.Vector3()).sub(origin);
  const desired = goal.clone().sub(origin);
  if (current.lengthSq() < 1e-9 || desired.lengthSq() < 1e-9) return;
  const inv = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  current.normalize().applyQuaternion(inv);
  desired.normalize().applyQuaternion(inv);
  bone.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(current,desired));
  bone.updateMatrix();
  bone.updateWorldMatrix(true,true);
}

// Analytic two-bone inverse kinematics: shoulder -> elbow -> wrist.
// The elbow bends down and slightly outward like a real cradling hold.
function solveCarryArm(avatar: CarryAvatar, side: "L" | "R", contact: THREE.Vector3, weight: number, embrace=false) {
  const upper = avatar.rig.joints.get(side+"UpperArm");
  const lower = avatar.rig.joints.get(side+"LowerArm");
  const hand = avatar.rig.joints.get(side+"Hand");
  if (!upper || !lower || !hand) return;
  const u = upper.bone, l = lower.bone, h = hand.bone;
  const shoulder = u.getWorldPosition(new THREE.Vector3());
  const elbow = l.getWorldPosition(new THREE.Vector3());
  const wrist = h.getWorldPosition(new THREE.Vector3());
  const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist);
  if (a < .005 || b < .005) return;
  const direction = contact.clone().sub(shoulder);
  const distance = direction.length();
  if (distance < .001) return;
  direction.divideScalar(distance);
  const reach = THREE.MathUtils.clamp(distance,Math.abs(a-b)+.002,a+b-.003);
  const along = (a*a-b*b+reach*reach)/(2*reach);
  const height = Math.sqrt(Math.max(0,a*a-along*along));
  const carrierQ = (embrace ? avatar.body : avatar.root).getWorldQuaternion(new THREE.Quaternion());
  const pole = new THREE.Vector3(upper.sign*.55,-1,embrace ? .25 : -.18).applyQuaternion(carrierQ);
  pole.addScaledVector(direction,-pole.dot(direction));
  if (pole.lengthSq() < 1e-5) pole.set(0,0,1).addScaledVector(direction,-direction.z);
  if (pole.lengthSq() < 1e-5) pole.set(1,0,0).addScaledVector(direction,-direction.x);
  pole.normalize();
  const elbowGoal = shoulder.clone().addScaledVector(direction,along).addScaledVector(pole,height);
  const wristGoal = shoulder.clone().addScaledVector(direction,reach);
  const restUpper = u.quaternion.clone(), restLower = l.quaternion.clone();
  aimCarryBone(u,l,elbowGoal);
  aimCarryBone(l,h,wristGoal);
  if (weight < 1) {
    u.quaternion.slerpQuaternions(restUpper,u.quaternion.clone(),weight);
    l.quaternion.slerpQuaternions(restLower,l.quaternion.clone(),weight);
    u.updateMatrix(); l.updateMatrix();
  }
  // Keep the hand level, fingers reaching across and palms toward the body.
  // A hand's finger bones are optional, so leave its imported rest if absent.
  const middle = avatar.rig.joints.get(side+"Middle1")?.bone;
  if (middle) {
    h.updateWorldMatrix(true,true);
    const handPos=h.getWorldPosition(new THREE.Vector3());
    const fingerDirection=embrace ? contact.clone().sub(shoulder).normalize() : new THREE.Vector3(-upper.sign*.16,.10,1).applyQuaternion(carrierQ);
    const restHand=h.quaternion.clone();
    aimCarryBone(h,middle,handPos.add(fingerDirection));
    h.quaternion.slerpQuaternions(restHand,h.quaternion.clone(),Math.min(1,weight*.8));
    h.updateMatrix();
  }
  u.updateWorldMatrix(true,true);
}

function jointPosition(avatar: CarryAvatar, name: string, fallback: THREE.Vector3) {
  return avatar.rig.joints.get(name)?.bone.getWorldPosition(new THREE.Vector3())
    ?? avatar.body.localToWorld(fallback.clone());
}

// Position her hips in his lap-height space and rotate around that point.
// Both hands are then solved using her actual torso and knee locations.
function solveBridalCarry(carrier: CarryAvatar, passenger: CarryAvatar, weight:number, time:number) {
  if (weight <= 0) return;
  const scale=carrier.rig.scale, passengerScale=passenger.rig.scale;
  if (!carrier.rig.joints.has("LUpperArm") || !carrier.rig.joints.has("RUpperArm")
    || !passenger.rig.joints.has("LUpperLeg") || !passenger.rig.joints.has("RUpperLeg")) return;

  carrier.root.updateWorldMatrix(true,true);
  passenger.root.updateWorldMatrix(true,true);
  const carrierQ=carrier.root.getWorldQuaternion(new THREE.Quaternion());
  const parentQ=passenger.root.getWorldQuaternion(new THREE.Quaternion());
  const pelvis=jointPosition(passenger,"Hips",passenger.hipRest);
  const pelvisLocal=passenger.body.worldToLocal(pelvis.clone());
  const shoulderL=jointPosition(carrier,"LUpperArm",new THREE.Vector3(.19,1.43,0).multiplyScalar(scale));
  const shoulderR=jointPosition(carrier,"RUpperArm",new THREE.Vector3(-.19,1.43,0).multiplyScalar(scale));
  const shoulderMid=shoulderL.clone().add(shoulderR).multiplyScalar(.5);
  const shoulderLocal=carrier.root.worldToLocal(shoulderMid);
  // Head end rises ~20 degrees; her chest faces up, rather than sideways.
  const slope=.36;
  const up=new THREE.Vector3(-Math.cos(slope),Math.sin(slope),0).normalize();
  const front=new THREE.Vector3(Math.sin(slope),Math.cos(slope),0).normalize();
  const across=new THREE.Vector3().crossVectors(up,front).normalize();
  const orientation=new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(across,up,front)
  );
  orientation.premultiply(carrierQ);
  orientation.premultiply(parentQ.clone().invert());
  const desiredHip=carrier.root.localToWorld(new THREE.Vector3(
    .02*scale, shoulderLocal.y-.30*scale+.008*Math.sin(time*2), .34*scale
  ));
  const stagePelvis=passenger.root.worldToLocal(desiredHip.clone());
  const startPelvis=passenger.root.worldToLocal(pelvis);
  const eased=weight*weight*(3-2*weight);
  passenger.body.quaternion.slerp(orientation,eased);
  passenger.body.position.copy(startPelvis.lerp(stagePelvis,eased))
    .sub(pelvisLocal.applyQuaternion(passenger.body.quaternion));
  passenger.body.updateMatrix();
  passenger.body.updateWorldMatrix(true,true);

  // Back support is below the lower shoulder blades; knee support is under
  // both bent thighs. Offset toward the far side to make the wrists embrace,
  // rather than poke through, the body.
  const chest=jointPosition(passenger,"Chest",new THREE.Vector3(0,1.32*passengerScale,0));
  const spine=jointPosition(passenger,"Spine",new THREE.Vector3(0,1.12*passengerScale,0));
  const leftKnee=jointPosition(passenger,"LLowerLeg",new THREE.Vector3(.09,.50,0).multiplyScalar(passengerScale));
  const rightKnee=jointPosition(passenger,"RLowerLeg",new THREE.Vector3(-.09,.50,0).multiplyScalar(passengerScale));
  const leftHip=jointPosition(passenger,"LUpperLeg",passenger.hipRest);
  const rightHip=jointPosition(passenger,"RUpperLeg",passenger.hipRest);
  const bodyQ=passenger.body.getWorldQuaternion(new THREE.Quaternion());
  const under=new THREE.Vector3(0,0,-.105*passengerScale).applyQuaternion(bodyQ);
  const reachAcross=new THREE.Vector3(0,-.020*scale,.12*passengerScale).applyQuaternion(carrierQ);
  const back=chest.lerp(spine,.33).add(under).add(reachAcross);
  const knees=leftKnee.add(rightKnee).multiplyScalar(.5)
    .lerp(leftHip.add(rightHip).multiplyScalar(.5),.17)
    .add(new THREE.Vector3(0,-.08*passengerScale,.10*passengerScale).applyQuaternion(carrierQ));
  const leftSide=carrier.rig.joints.get("LUpperArm")?.sign ?? 1;
  // Her head is on the carrier's -X side: that arm cradles her back;
  // the arm on +X supports the knees.
  solveCarryArm(carrier,leftSide<0?"L":"R",back,eased);
  solveCarryArm(carrier,leftSide>0?"L":"R",knees,eased);

  // Her near arm drapes toward his shoulder and her other hand rests
  // close to her chest, instead of pointing stiffly into the air.
  const nearSide = passenger.rig.joints.get("LUpperArm")?.sign === 1 ? "L" : "R";
  const farSide = nearSide==="L" ? "R" : "L";
  const embrace = carrier.root.localToWorld(new THREE.Vector3(
    -.14*scale, shoulderLocal.y+.04*scale,.09*scale
  ));
  const chestRest = jointPosition(passenger,"Spine",new THREE.Vector3(0,1.12*passengerScale,0))
    .add(new THREE.Vector3(0,.12*passengerScale,.13*passengerScale).applyQuaternion(bodyQ));
  solveCarryArm(passenger,nearSide,embrace,eased*.9,true);
  solveCarryArm(passenger,farSide,chestRest,eased*.85,true);
}

// Both base avatars are posed first (-1 frame priority). Then solve the shared
// lift and hand contacts in one pass, regardless of which device owns which avatar.
function solveSharedHands(a:CarryAvatar,b:CarryAvatar,kind:ReactionKind,w:number){
  if(w<=0)return;
  const offset=new THREE.Vector3(kind==="slowDance"?.27:0,0,.12).applyQuaternion(a.root.getWorldQuaternion(new THREE.Quaternion()));
  const aPos=a.root.getWorldPosition(new THREE.Vector3()),bPos=b.root.getWorldPosition(new THREE.Vector3());
  const mid=aPos.clone().lerp(bPos,.5).add(offset);
  const shoulderA=jointPosition(a,"Chest",new THREE.Vector3(0,1.25*a.rig.scale,0));
  const shoulderB=jointPosition(b,"Chest",new THREE.Vector3(0,1.25*b.rig.scale,0));
  const nearArm=(av:CarryAvatar,goal:THREE.Vector3):"L"|"R"=>{
    const l=jointPosition(av,"LUpperArm",new THREE.Vector3(.19,1.3,0)),r=jointPosition(av,"RUpperArm",new THREE.Vector3(-.19,1.3,0));
    return l.distanceToSquared(goal)<r.distanceToSquared(goal)?"L":"R";
  };
  solveCarryArm(a,nearArm(a,mid),mid,w,true);
  solveCarryArm(b,nearArm(b,mid),mid,w,true);
}
function solvePiggyback(carrier:CarryAvatar,passenger:CarryAvatar,weight:number){
  if(weight<=0||!passenger.rig.joints.has("Hips"))return;
  const pelvis=jointPosition(passenger,"Hips",passenger.hipRest);
  const pivot=passenger.body.worldToLocal(pelvis.clone());
  const start=passenger.root.worldToLocal(pelvis);
  const desired=passenger.root.worldToLocal(carrier.root.localToWorld(new THREE.Vector3(0,1.02*carrier.rig.scale,-.31*carrier.rig.scale)));
  passenger.body.position.copy(start.lerp(desired,weight)).sub(pivot.applyQuaternion(passenger.body.quaternion));
  passenger.body.updateWorldMatrix(true,true);
  for(const side of ["L","R"] as const){
    const sign=carrier.rig.joints.get(side+"UpperArm")?.sign??1;
    const shoulder=jointPosition(carrier,side+"UpperArm",new THREE.Vector3(sign*.19,1.4,0));
    solveCarryArm(passenger,side,shoulder.add(new THREE.Vector3(0,.06,.06).applyQuaternion(carrier.root.getWorldQuaternion(new THREE.Quaternion()))),weight,true);
    const knee=jointPosition(passenger,side+"LowerLeg",new THREE.Vector3(sign*.14,.45,0));
    solveCarryArm(carrier,side,knee.add(new THREE.Vector3(0,-.07,0)),weight);
  }
}
function CarryCoordinator({avatars,reactions}: {avatars:CarryAvatars;reactions:ReactionRef}) {
  useFrame(()=>{
    const now=Date.now();
    for (const [id,reaction] of reactions.current) {
      if (id!==reaction.actorId || !reaction.targetId) continue;
      const carrier=avatars.current.get(id), passenger=avatars.current.get(reaction.targetId);
      if(!carrier||!passenger)continue;
      const weight=Math.max(0,Math.min(1,(now-reaction.startAt)/700,reaction.endAt===null?1:(reaction.endAt-now)/650));
      if(reaction.kind==="carry")solveBridalCarry(carrier,passenger,weight,(now-reaction.startAt)/1000);
      else if(reaction.kind==="piggyback")solvePiggyback(carrier,passenger,weight);
      else if(["holdHands","watchHands","walkHands","heart","slowDance"].includes(reaction.kind))solveSharedHands(carrier,passenger,reaction.kind,weight);
    }
  },-.5);
  return null;
}

function ReactionProps({rig, reactions, id}: {rig:GestureRig; reactions:ReactionRef; id:string}) {
  const root=useRef<THREE.Group>(null);
  const flower=useRef<THREE.Group>(null), ring=useRef<THREE.Group>(null), heart=useRef<THREE.Group>(null);
  const pos=useRef(new THREE.Vector3());
  const [visibleKind, setVisibleKind] = useState<ReactionKind | null>(null);
  const shownKind = useRef<ReactionKind | null>(null);
  useFrame(() => {
    if (!root.current || !flower.current || !ring.current || !heart.current) return;
    const reaction=reactions.current.get(id);
    const hand=rig.joints.get("RHand")?.bone;
    const w=reaction ? reactionWeight(reaction, Date.now()) : 0;
    const kind=reaction?.kind;
    const nextKind = w > .01 && !(kind==="carry" && reaction?.targetId===id) ? kind ?? null : null;
    if (nextKind !== shownKind.current) {
      shownKind.current = nextKind;
      setVisibleKind(nextKind);
    }
    const rosePassed=kind==="giveRose"&&reaction&&Date.now()-reaction.startAt>3300;
    const isHolder=rosePassed?reaction?.targetId===id:reaction?.actorId===id;
    const ringStillVisible=kind!=="propose"||reaction?.pending||Date.now()-(reaction?.startAt??0)<4100;
    const show=!!hand && isHolder && ringStillVisible && w>.07 && (kind==="flower"||kind==="giveRose"||kind==="propose"||kind==="blowKiss");
    root.current.visible=show;
    if(!show || !hand || !reaction || !root.current.parent)return;
    hand.getWorldPosition(pos.current);
    root.current.parent.worldToLocal(pos.current);
    root.current.position.copy(pos.current).add(new THREE.Vector3(0,.065,.07));
    root.current.scale.setScalar(rig.scale);
    flower.current.visible=kind==="flower"||kind==="giveRose";
    ring.current.visible=kind==="propose";
    heart.current.visible=kind==="blowKiss";
    if(kind==="blowKiss") {
      const t=(Date.now()-reaction.startAt)/1000;
      root.current.position.z+=.12+Math.max(0,t-.85)*.22;
      root.current.position.y+=Math.max(0,t-.85)*.12;
      heart.current.scale.setScalar(.85+.15*Math.sin(t*5));
    }
  });
  const label = REACTIONS.find(r => r[0] === visibleKind);
  return <>
  {label && <Html position={[0,2.22*rig.scale,0]} center occlude distanceFactor={5} style={{pointerEvents:"none"}}>
    <span className="whitespace-nowrap rounded-full border border-[#e2c49e] bg-[#fff8eb] px-3 py-1.5 text-sm font-semibold text-[#30271e] shadow-lg">{label[2]} {label[1]}</span>
  </Html>}
  <group ref={root} visible={false}>
  <group ref={flower}>
  <RealisticRose />
</group>
    <group ref={ring}>
      <mesh><boxGeometry args={[.135,.065,.13]}/><meshStandardMaterial color="#721e35" roughness={.8}/></mesh>
      <mesh position={[0,.077,-.065]} rotation={[-.38,0,0]}><boxGeometry args={[.135,.09,.028]}/><meshStandardMaterial color="#721e35"/></mesh>
      <mesh position={[0,.071,0]}><torusGeometry args={[.030,.006,12,32]}/><meshStandardMaterial color="#e3b855" metalness={.75} roughness={.25}/></mesh>
      <mesh position={[0,.107,0]}><octahedronGeometry args={[.015]}/><meshStandardMaterial color="#ecf9ff" metalness={.4} roughness={.1}/></mesh>
    </group>
    <group ref={heart}>
      {[-.035,.035].map(x=><mesh key={x} position={[x,.03,0]}><sphereGeometry args={[.045,12,8]}/><meshStandardMaterial color="#e84c70"/></mesh>)}
      <mesh position={[0,-.025,0]} rotation={[0,0,Math.PI/4]} scale={[.074,.074,.045]}><boxGeometry/><meshStandardMaterial color="#e84c70"/></mesh>
    </group>
  </group></>;
}

type LoungeState = "away" | "near" | "sitting" | "seated" | "standing";
type SeatTransition = {
  elapsed: number;
  fromX: number;
  fromZ: number;
  fromYaw: number;
  toX: number;
  toZ: number;
  toYaw: number;
  fromBlend: number;
  toBlend: number;
};

function canSitNear(x: number, z: number) {
  // Interact from the front of the sofa, not through its back or side.
  if(worldZone(x,z)==="garden")return Math.abs(x+5.6)<=1.45&&z>=31.9&&z<=33.2;
  return Math.abs(x - SOFA.x) <= 1.45 &&
    z >= SOFA.z - 2.15 && z <= SOFA.z - 0.65;
}

const SOLIDS = [
  ...OUTER_WALLS, ...PARTITIONS, ...CINEMA_WALLS, ...DISPLAY_SOLIDS, MUSEUM_LIFT, SOFA, TV_CONSOLE,
];

// Interaction distance is measured from the local avatar, not the camera.
const INTERACTION_RANGE = 1.8;
const INTERACTION_WALLS = [...OUTER_WALLS, ...PARTITIONS, ...CINEMA_WALLS, MUSEUM_LIFT];
function segmentHitsWall(x:number,z:number,tx:number,tz:number,wall:Solid) {
  let enter=0,exit=1;
  for (const [origin,delta,min,max] of [
    [x,tx-x,wall.x-wall.w/2,wall.x+wall.w/2],
    [z,tz-z,wall.z-wall.d/2,wall.z+wall.d/2],
  ]) {
    if(Math.abs(delta)<1e-8){if(origin<min||origin>max)return false;continue;}
    const a=(min-origin)/delta,b=(max-origin)/delta;
    enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
    if(enter>exit)return false;
  }
  return exit>1e-5&&enter<1-1e-5;
}
function canAccessPoint(x:number,z:number,p:ExplorePoint){
  const area=worldZone(x,z);
  if(area!==worldZone(p.x,p.z)||Math.hypot(x-p.x,z-p.z)>INTERACTION_RANGE)return false;
  const walls=area==="museum"?INTERACTION_WALLS:area==="garden"?GARDEN_DOORS:[FINAL_LIFT];
  return !walls.some(w=>segmentHitsWall(x,z,p.x,p.z,w));
}

function overlapsWall(x:number,z:number,wall:Solid,radius=PLAYER_RADIUS){
 const dx=x-THREE.MathUtils.clamp(x,wall.x-wall.w/2,wall.x+wall.w/2);
 const dz=z-THREE.MathUtils.clamp(z,wall.z-wall.d/2,wall.z+wall.d/2);
 return dx*dx+dz*dz<radius*radius;
}
function canStandAt(x: number, z: number, radius=PLAYER_RADIUS) {
  const area=worldZone(x,z);
  if(area==="garden")return Math.abs(x)<8.55&&Math.abs(z-32)<8.55&&!(Math.abs(x+5.6)<1.65&&Math.abs(z-34)<.65)&&!GARDEN_DOORS.some(w=>overlapsWall(x,z,w,radius));
  if(area==="proposal")return Math.abs(x-32)<6.55&&Math.abs(z)<6.55&&!overlapsWall(x,z,FINAL_LIFT,radius);
  if (
    Math.abs(x) > ROOM_HALF - 0.12 - radius ||
    Math.abs(z) > ROOM_HALF - 0.12 - radius
  ) return false;

  // Circle versus box: also prevents getting stuck at wall corners.
  return !SOLIDS.some((wall) => {
    const closestX = THREE.MathUtils.clamp(
      x, wall.x - wall.w / 2, wall.x + wall.w / 2
    );
    const closestZ = THREE.MathUtils.clamp(
      z, wall.z - wall.d / 2, wall.z + wall.d / 2
    );
    return (x - closestX) ** 2 + (z - closestZ) ** 2
      < radius ** 2;
  });
}

// Match the server's carried-body clearance. Leave space to lower the
// passenger in front even when turning around a corner.
function canCarryAt(x:number,z:number,yaw:number){
  const sn=Math.sin(yaw),cs=Math.cos(yaw);
  const area=worldZone(x,z);
  return [[0,0],[0,.58],[-.65,.32],[.65,.32]].every(([side,forward])=>{
    const px=x+cs*side+sn*forward,pz=z-sn*side+cs*forward;
    return worldZone(px,pz)===area&&canStandAt(px,pz,.40);
  });
}

// Expanded boxes keep the third-person camera inside the room
// and prevent it going through interior walls or display cases.
// The sofa seat itself is omitted from camera obstacles because the
// character's focus point enters it while sitting. Its back is not.
const CAMERA_SOLIDS: Solid[] = [
  ...OUTER_WALLS, ...PARTITIONS, ...CINEMA_WALLS, ...DISPLAY_SOLIDS, MUSEUM_LIFT, TV_CONSOLE,
  { x: SOFA.x, z: SOFA.z + 0.45, w: SOFA.w, d: 0.20, h: 1.05 },
];
const CAMERA_BOXES = CAMERA_SOLIDS.map((wall) =>
  new THREE.Box3(
    new THREE.Vector3(
      wall.x - wall.w / 2 - 0.10,
      -0.10,
      wall.z - wall.d / 2 - 0.10
    ),
    new THREE.Vector3(
      wall.x + wall.w / 2 + 0.10,
      wall.h + 0.10,
      wall.z + wall.d / 2 + 0.10
    )
  )
);

for(const [wall,y] of [...GARDEN_DOORS.map(w=>[w,5.2] as const),[FINAL_LIFT,0] as const]){
 CAMERA_BOXES.push(new THREE.Box3(
  new THREE.Vector3(wall.x-wall.w/2-.10,y-.10,wall.z-wall.d/2-.10),
  new THREE.Vector3(wall.x+wall.w/2+.10,y+wall.h+.10,wall.z+wall.d/2+.10)
 ));
}
for(const edge of [-6.9,6.9]){
  CAMERA_BOXES.push(new THREE.Box3(new THREE.Vector3(32+edge-.23,-.1,-7),new THREE.Vector3(32+edge+.23,4.1,7)));
  CAMERA_BOXES.push(new THREE.Box3(new THREE.Vector3(25,-.1,edge-.23),new THREE.Vector3(39,4.1,edge+.23)));
}
// The newly finished proposal-room ceiling is also a camera obstacle.
CAMERA_BOXES.push(new THREE.Box3(new THREE.Vector3(25,3.98,-7),new THREE.Vector3(39,4.14,7)));

const PHOTO_SLOTS: {
  position: [number, number, number];
  rotation: number;
}[] = [
  // Outer gallery: photographs on all four walls.
  { position: [-11.82, 2.25, -6.5], rotation: Math.PI / 2 },
  { position: [11.82, 2.25, -6.5], rotation: -Math.PI / 2 },
  { position: [-6.5, 2.25, -11.82], rotation: 0 },
  { position: [6.5, 2.25, -11.82], rotation: 0 },
  { position: [-11.82, 2.25, 6.5], rotation: Math.PI / 2 },
  { position: [11.82, 2.25, 4.7], rotation: -Math.PI / 2 },
  { position: [-6.5, 2.25, 11.82], rotation: Math.PI },
  { position: [6.5, 2.25, 11.82], rotation: Math.PI },
  // Photographs inside the central gallery.
  { position: [-3.35, 2.1, -4.79], rotation: 0 },
  { position: [3.35, 2.1, -4.79], rotation: 0 },
  { position: [-4.79, 2.1, 3.35], rotation: Math.PI / 2 },
  { position: [4.79, 2.1, 3.35], rotation: -Math.PI / 2 },
];

// Each frame has its own approach point on the walkable side of its wall.
const PHOTO_POINTS:ExplorePoint[]=PHOTO_SLOTS.map(({position,rotation},i)=>({
  id:"photo-"+i,
  x:position[0]+Math.sin(rotation)*.65,
  z:position[2]+Math.cos(rotation)*.65,
  ...(i < 5 ? { memory: i } : {}),
  label: i < 5 ? MUSEUM_STORY.memories[i].title : "View photo",
}));
const GALLERY_ACCENTS:Accent[]=[
  ...PHOTO_SLOTS.map(({position,rotation},i):Accent=>({
    id:"frame-"+i,
    from:[position[0]+Math.sin(rotation)*1.55,4.25,position[2]+Math.cos(rotation)*1.55],
    to:position,strength:29,angle:.52,
  })),
  ...EXHIBITS.map(({x,z,kind}):Accent=>({
    id:"case-"+kind,from:[x-.65,4.27,z+.65],to:[x,1.25,z],strength:32,angle:.36,
  })),
];
function TrackFixture({position,rotation}:{position:[number,number,number];rotation:number}){
  return <group position={[position[0]+Math.sin(rotation)*1.55,4.25,position[2]+Math.cos(rotation)*1.55]} rotation={[0,rotation,0]}>
    <mesh position={[0,.38,0]}><boxGeometry args={[.44,.075,.14]}/><meshStandardMaterial color="#53483d" metalness={.6} roughness={.45}/></mesh>
    <mesh position={[0,.19,0]}><cylinderGeometry args={[.025,.025,.32,10]}/><meshStandardMaterial color="#76644d" metalness={.7} roughness={.4}/></mesh>
    <group rotation={[.65,0,0]}>
      <mesh><cylinderGeometry args={[.09,.105,.24,18]}/><meshStandardMaterial color="#554a3e" metalness={.64} roughness={.36}/></mesh>
      <mesh position={[0,-.122,0]}><cylinderGeometry args={[.081,.081,.012,18]}/><meshBasicMaterial color="#ffecbf" toneMapped={false}/></mesh>
    </group>
  </group>;
}
const ACCESS_POINTS=[...EXPLORE_POINTS,...PHOTO_POINTS];
function nearestAccessiblePoint(x:number,z:number){
  let nearest:ExplorePoint|null=null,best=INTERACTION_RANGE+1;
  for(const p of ACCESS_POINTS){
    const d=Math.hypot(x-p.x,z-p.z);
    if(d<best&&canAccessPoint(x,z,p)){best=d;nearest=p;}
  }
  return nearest;
}

function MuseumWall({ wall }: { wall: Solid }) {
  return (
    <group position={[wall.x, 0, wall.z]}>
      <mesh castShadow receiveShadow position={[0, wall.h / 2, 0]}>
        <boxGeometry args={[wall.w, wall.h, wall.d]} />
        <SurfaceMaterial kind="plaster" color="#f3eadd" />
      </mesh>

      {/* Baseboard and decorative cornice */}
      <mesh castShadow receiveShadow position={[0, 0.145, 0]}>
        <boxGeometry args={[wall.w + 0.08, 0.29, wall.d + 0.08]} />
        <SurfaceMaterial kind="stone" color="#baaa93" roughness={.53}/>
      </mesh>
      <mesh castShadow receiveShadow position={[0, wall.h - 0.12, 0]}>
        <boxGeometry args={[wall.w + 0.14, 0.23, wall.d + 0.14]} />
        <SurfaceMaterial kind="plaster" color="#fbf5e9"/>
      </mesh>
    </group>
  );
}

const VASE_PROFILE = [
  [0, 0], [0.20, 0], [0.23, 0.05], [0.30, 0.21],
  [0.32, 0.41], [0.24, 0.61], [0.13, 0.75],
  [0.14, 0.85], [0.18, 0.88], [0.18, 0.92],
  [0.12, 0.92], [0.11, 0.82],
].map(([r, y]) => new THREE.Vector2(r, y));

function TreasureDisplay({
  x, z, kind,
}: {
  x: number;
  z: number;
  kind: "ring" | "vase" | "gem";
}) {
  return (
    <group position={[x, 0, z]}>
      {/* Pedestal */}
      <mesh castShadow receiveShadow position={[0, 0.06, 0]}>
        <boxGeometry args={[1.3, 0.12, 1.3]} />
        <meshStandardMaterial color="#a58e70" />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.49, 0]}>
        <boxGeometry args={[1.17, 0.86, 1.17]} />
        <SurfaceMaterial kind="stone" color="#e6dccb" roughness={.4}/>
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.94, 0]}>
        <boxGeometry args={[1.3, 0.10, 1.3]} />
        <SurfaceMaterial kind="wood" color="#67513b"/>
      </mesh>
      {/* Dark velvet exhibit pad */}
      <mesh castShadow receiveShadow position={[0, 1.02, 0]}>
        <boxGeometry args={[0.86, 0.08, 0.86]} />
        <SurfaceMaterial kind="fabric" color="#24443e"/>
      </mesh>

      {kind === "ring" && (
        <group position={[0, 1.36, 0]} rotation={[-0.16, 0, 0]}>
          <mesh castShadow receiveShadow>
            <torusGeometry args={[0.27, 0.034, 20, 64]} />
            <meshStandardMaterial
              color="#e3b45f" metalness={0.82} roughness={0.22}
            />
          </mesh>
          <mesh castShadow receiveShadow position={[0, 0.32, 0]}>
            <octahedronGeometry args={[0.115, 0]} />
            <meshStandardMaterial
              color="#ecf8ff" metalness={0.25} roughness={0.12}
            />
          </mesh>
        </group>
      )}

      {kind === "vase" && (
        <group position={[0, 1.06, 0]} scale={0.82}>
          <mesh castShadow receiveShadow>
            <latheGeometry args={[VASE_PROFILE, 48]} />
            <meshStandardMaterial
              color="#376c79" roughness={0.24} metalness={0.12}
              side={THREE.DoubleSide}
            />
          </mesh>
          {[0.075, 0.51, 0.88].map((y, index) => (
            <mesh
              key={y}
              position={[0, y, 0]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <torusGeometry args={[[0.24, 0.28, 0.18][index], 0.018, 12, 48]} />
              <meshStandardMaterial color="#bc9655" metalness={0.65} roughness={0.3} />
            </mesh>
          ))}
        </group>
      )}

      {kind === "gem" && (
        <mesh castShadow receiveShadow position={[0, 1.48, 0]} scale={[0.74, 1.05, 0.74]}>
          <octahedronGeometry args={[0.37, 0]} />
          <meshPhysicalMaterial color="#3caa82" metalness={.38} roughness={.14} clearcoat={1} clearcoatRoughness={.12} />
        </mesh>
      )}

      {/* Glass panels and brass trim */}
      <mesh position={[0, 1.49, 0]}>
        <boxGeometry args={[1.22, 1.03, 1.22]} />
        <meshPhysicalMaterial
          color="#dff5f6"
          transparent
          opacity={0.13}
          roughness={0.10}
          clearcoat={0.8}
          clearcoatRoughness={0.09}
          envMapIntensity={1.15}
          depthWrite={false}
        />
      </mesh>
      {[-0.61, 0.61].flatMap((cx) =>
        [-0.61, 0.61].map((cz) => (
          <mesh castShadow receiveShadow key={`${cx}-${cz}`} position={[cx, 1.49, cz]}>
            <boxGeometry args={[0.025, 1.03, 0.025]} />
            <meshStandardMaterial color="#b69353" metalness={0.6} roughness={0.3} />
          </mesh>
        ))
      )}
      <mesh castShadow receiveShadow position={[0, 2.01, 0]}>
        <boxGeometry args={[1.28, 0.035, 1.28]} />
        <meshStandardMaterial color="#b69353" metalness={0.55} roughness={0.35} />
      </mesh>
    </group>
  );
}


// LOUNGE / TV AREA
function Lounge({
  playing,
  cinema,
  sound,
  onEnded,
}: {
  playing: boolean;
  cinema: CinemaState;
  sound: boolean;
  onEnded: () => void;
}) {
  const fabric = "#b3a18a";
  const cushions = "#d2c3af";
  const walnut = "#533a2b";

  // Load the actual MP4 video for the TV screen
  const videoTexture = useVideoTexture("/photos/video.mp4", {
    muted: !sound,
    loop: true,
    start: false,
    playsInline: true,
    crossOrigin: "anonymous",
  });

  // Start and stop playback when the character sits or leaves
  useEffect(() => {
    const video = videoTexture.image as HTMLVideoElement;

    if (playing) {
      video.muted = !sound;
      video.play().catch((error) => {
        console.warn("TV video playback was blocked:", error);
      });
    } else {
      video.pause();
      video.currentTime = 0;
    }
  }, [playing, sound, videoTexture]);

  return (
    <group>
      {/* Rug underneath the lounge */}
      <mesh
        receiveShadow
        rotation={[-Math.PI / 2, 0, 0]}
        position={[SOFA.x, 0.028, 2.65]}
      >
        <planeGeometry args={[4.25, 5.85]} />
        <SurfaceMaterial kind="fabric" color="#a9977d" />
      </mesh>

      <mesh
        receiveShadow
        rotation={[-Math.PI / 2, 0, 0]}
        position={[SOFA.x, 0.031, 2.65]}
      >
        <planeGeometry args={[4.00, 5.60]} />
        <SurfaceMaterial kind="fabric" color="#e3d6c2" />
      </mesh>

      {/* Warm cinema wall wash */}
      {[6.35, 10.65].map((x) => (
        <group key={x} position={[x, 2.55, 6.61]}>
          <RoundedBox args={[0.40, 0.20, 0.14]} radius={0.035}>
            <meshStandardMaterial
              color="#ad8f62"
              metalness={0.68}
              roughness={0.38}
            />
          </RoundedBox>

          <mesh position={[0, -0.09, -0.035]}>
            <boxGeometry args={[0.31, 0.04, 0.09]} />
            <meshBasicMaterial color="#ffe5ba" toneMapped={false} />
          </mesh>

          <pointLight
            position={[0, -0.16, -0.19]}
            intensity={playing ? 1.4 : 7}
            distance={4.4}
            color="#ffd6a1"
            decay={2}
          />
        </group>
      ))}

      {/* Sofa */}
      <group position={[SOFA.x, 0, SOFA.z]}>
        <RoundedBox
          castShadow receiveShadow
          args={[3.12, 0.29, 1.04]}
          radius={0.085}
          smoothness={4}
          position={[0, 0.22, 0]}
        >
          <SurfaceMaterial kind="fabric" color={fabric} />
        </RoundedBox>

        {/* Three seat cushions */}
        {[-0.94, 0, 0.94].map((x) => (
          <RoundedBox
            castShadow receiveShadow
            key={x}
            args={[0.91, 0.15, 0.78]}
            radius={0.065}
            smoothness={4}
            position={[x, 0.425, -0.13]}
          >
            <SurfaceMaterial kind="fabric" color={cushions} />
          </RoundedBox>
        ))}

        {/* Back cushions */}
        {[-0.94, 0, 0.94].map((x) => (
          <RoundedBox
            castShadow receiveShadow
            key={x}
            args={[0.93, 0.62, 0.27]}
            radius={0.085}
            smoothness={4}
            rotation={[-0.09, 0, 0]}
            position={[x, 0.73, 0.40]}
          >
            <SurfaceMaterial kind="fabric" color={fabric} />
          </RoundedBox>
        ))}

        {/* Armrests */}
        {[-1.47, 1.47].map((x) => (
          <RoundedBox
            castShadow receiveShadow
            key={x}
            args={[0.26, 0.55, 1.07]}
            radius={0.09}
            smoothness={4}
            position={[x, 0.46, 0]}
          >
            <SurfaceMaterial kind="fabric" color={fabric} />
          </RoundedBox>
        ))}

        {/* Timber legs */}
        {[-1.32, 1.32].flatMap((x) =>
          [-0.37, 0.37].map((z) => (
            <mesh
              castShadow receiveShadow
              key={`${x}-${z}`}
              position={[x, 0.065, z]}
            >
              <boxGeometry args={[0.11, 0.13, 0.11]} />
              <SurfaceMaterial kind="wood" color={walnut} />
            </mesh>
          ))
        )}

        {/* Accent pillows */}
        {[-1.11, 1.11].map((x) => (
          <RoundedBox
            castShadow receiveShadow
            key={x}
            args={[0.40, 0.40, 0.15]}
            radius={0.065}
            smoothness={4}
            position={[x, 0.73, 0.15]}
            rotation={[-0.18, 0, x < 0 ? -0.15 : 0.15]}
          >
            <SurfaceMaterial kind="fabric" color="#53695e" />
          </RoundedBox>
        ))}
      </group>

      {/* Television and wooden media console */}
      <group position={[TV_CONSOLE.x, 0, TV_CONSOLE.z]}>
        {/* Wooden console */}
        <RoundedBox
          castShadow receiveShadow
          args={[3.15, 0.49, 0.58]}
          radius={0.035}
          smoothness={3}
          position={[0, 0.36, 0]}
        >
          <SurfaceMaterial kind="wood" color={walnut} />
        </RoundedBox>

        {/* Console doors */}
        {[-1.03, 0, 1.03].map((x) => (
          <group key={x} position={[x, 0.36, 0.302]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.98, 0.40, 0.023]} />
              <SurfaceMaterial
                kind="wood"
                color="#76533d"
                roughness={0.57}
              />
            </mesh>

            <mesh
              castShadow receiveShadow
              position={[0.34, 0.03, 0.026]}
            >
              <boxGeometry args={[0.09, 0.018, 0.022]} />
              <meshStandardMaterial
                color="#d2ad6e"
                metalness={0.6}
                roughness={0.28}
              />
            </mesh>
          </group>
        ))}

        {/* Console legs */}
        {[-1.28, 1.28].flatMap((x) =>
          [-0.21, 0.21].map((z) => (
            <mesh
              castShadow receiveShadow
              key={`${x}-${z}`}
              position={[x, 0.06, z]}
            >
              <boxGeometry args={[0.10, 0.12, 0.10]} />
              <meshStandardMaterial color="#30251d" />
            </mesh>
          ))
        )}

        {/* TV stand */}
        <mesh castShadow receiveShadow position={[0, 0.64, 0]}>
          <boxGeometry args={[0.80, 0.07, 0.34]} />
          <meshStandardMaterial
            color="#1b1b1b"
            metalness={0.28}
            roughness={0.45}
          />
        </mesh>

        <mesh castShadow receiveShadow position={[0, 0.72, 0]}>
          <boxGeometry args={[0.24, 0.19, 0.12]} />
          <meshStandardMaterial color="#222222" />
        </mesh>

        {/* TV chassis */}
        <RoundedBox
          castShadow receiveShadow
          args={[2.80, 1.63, 0.11]}
          radius={0.035}
          smoothness={4}
          position={[0, 1.615, 0]}
        >
          <meshStandardMaterial
            color="#17191a"
            roughness={0.27}
          />
        </RoundedBox>

        {/* Actual MP4 video displayed on TV */}
        <mesh position={[0, 1.615, 0.061]}>
          <planeGeometry args={[2.68, 1.51]} />
          <meshBasicMaterial
            map={videoTexture}
            toneMapped={false}
          />
        </mesh>

        {/* TV screen glow */}
        {playing && (
          <pointLight
            position={[0, 1.5, 0.65]}
            color="#bde0ff"
            intensity={2.4}
            distance={4.4}
          />
        )}

        {/* No slideshow: only video.mp4 */}
        {/* TV power indicator */}
        <mesh position={[1.28, 0.842, 0.062]}>
          <circleGeometry args={[0.013, 16]} />
          <meshBasicMaterial
            color={playing ? "#8fe1b5" : "#c65b45"}
          />
        </mesh>
      </group>
    </group>
  );
}


// 3D MUSEUM
function Museum({ onSelect, playing,cinema,sound,onEnded,onPoint,nearId }: {
  onSelect: (point:ExplorePoint) => void;
  nearId:string|null;
  playing: boolean;cinema:CinemaState;sound:boolean;onEnded:()=>void;onPoint:(p:ExplorePoint)=>void;
}) {
  return (
    <group>
      {/* Large 24-by-24 square gallery */}
      <mesh receiveShadow position={[0,-.08,0]}>
        <boxGeometry args={[24.24,.16,24.24]}/>
        <SurfaceMaterial kind="marble" color="#f5ebdc"/>
      </mesh>

      {/* Central gallery floor border */}
      {[-5, 5].map((edge) => (
        <group key={edge}>
          <mesh receiveShadow position={[edge, 0.008, 0]}>
            <boxGeometry args={[0.075, 0.013, 10]} />
            <meshStandardMaterial color="#ae925d" metalness={.50} roughness={.4}/>
          </mesh>
          <mesh receiveShadow position={[0, 0.008, edge]}>
            <boxGeometry args={[10, 0.013, 0.075]} />
            <meshStandardMaterial color="#ae925d" metalness={.50} roughness={.4}/>
          </mesh>
        </group>
      ))}

      {OUTER_WALLS.map((wall, i) => <MuseumWall key={`outer-${i}`} wall={wall} />)}
      {PARTITIONS.map((wall, i) => <MuseumWall key={`partition-${i}`} wall={wall} />)}
      {CINEMA_WALLS.map((wall,i)=><MuseumWall key={"cinema-wall"+i} wall={wall}/>)}

      <mesh receiveShadow position={[0, ROOM_HEIGHT + 0.07, 0]}>
        <boxGeometry args={[24.24, 0.14, 24.24]} />
        <SurfaceMaterial kind="plaster" color="#f6eee2"/>
      </mesh>

      {/* Narrow ceiling rails and trim break up the vast flat ceiling. */}
      {[-4,4].map(n=><group key={n}>
        <mesh position={[n,4.68,0]} receiveShadow><boxGeometry args={[.13,.13,23.8]}/><meshStandardMaterial color="#c2ad8c" metalness={.34} roughness={.56}/></mesh>
        <mesh position={[0,4.68,n]} receiveShadow><boxGeometry args={[23.8,.13,.13]}/><meshStandardMaterial color="#c2ad8c" metalness={.34} roughness={.56}/></mesh>
      </group>)}
      {/* Square skylight-style fixtures spread throughout the museum */}
      {[-8, 0, 8].flatMap((x) =>
        [-8, 0, 8].map((z) => (
          <group key={`${x}-${z}`}>
            <mesh position={[x, 4.64, z]}>
              <boxGeometry args={[2.0, 0.16, 2.0]} />
              <meshStandardMaterial color="#b69a70" metalness={.55} roughness={.43}/>
            </mesh>
            <mesh position={[x, 4.53, z]}>
              <boxGeometry args={[1.83, 0.08, 1.83]} />
              <meshStandardMaterial color="#fff2d7" emissive="#fff0d2" emissiveIntensity={playing&&x===8&&z===0?0.10:1.3} roughness={.5}/>
            </mesh>
            <mesh position={[x,4.60,z]}><boxGeometry args={[2.15,.055,2.15]}/><meshStandardMaterial color="#d7c8b3" roughness={.75}/></mesh>
          </group>
        ))
      )}

      {EXHIBITS.map((exhibit) => (
        <TreasureDisplay key={exhibit.kind} {...exhibit} />
      ))}

      <Lounge playing={playing} cinema={cinema} sound={sound} onEnded={onEnded}/>
      <GalleryDetails onPoint={onPoint} nearId={nearId}/>

      {/* Separate overhead fixtures do not extend the photo click target. */}
      {PHOTO_SLOTS.map((slot,i)=><TrackFixture key={"track-"+i} {...slot}/>)}
      {/* Five story memories followed by seven unique photo-only frames. */}
      {PHOTO_SLOTS.map((slot, i) => (
        <PhotoFrame
          key={`photo-${i}`}
          src={FRAME_PHOTOS[i]}
          position={slot.position}
          rotation={slot.rotation}
          onSelect={()=>onSelect(PHOTO_POINTS[i])}
        />
      ))}
    </group>
  );
}

// MATERIAL COLOUR MAPPING
function getMaterialKey(name: string) {
  const n = name.toLowerCase();

  if (n.includes("brow")) return "brows";
  if (n.includes("iris")) return "eyes";
  if (n.includes("hair")) return "hair";
  if (n.includes("skin")) return "skin";
  if (n.includes("shoe")) return "shoes";

  if (
    n.includes("pants") ||
    n.includes("trousers") ||
    n.includes("bottom")
  ) return "trousers";

  if (
    n.includes("top") ||
    n.includes("shirt")
  ) return "top";

  return n;
}

// RELAXED ARM POSE
function relaxArms(object: THREE.Object3D) {
  object.updateMatrixWorld(true);

  for (const side of ["L", "R"]) {
    const upper = object.getObjectByName(
      `J_Bip_${side}_UpperArm`
    );

    const lower = object.getObjectByName(
      `J_Bip_${side}_LowerArm`
    );

    if (!upper || !lower || !upper.parent) continue;

    const shoulder = upper.getWorldPosition(
      new THREE.Vector3()
    );

    const elbow = lower.getWorldPosition(
      new THREE.Vector3()
    );

    const current = elbow.sub(shoulder).normalize();

    const target = new THREE.Vector3(
      Math.sign(current.x) * 0.12,
      -1,
      0
    ).normalize();

    const inverse = upper.parent
      .getWorldQuaternion(new THREE.Quaternion())
      .invert();

    current.applyQuaternion(inverse);
    target.applyQuaternion(inverse);

    upper.quaternion.premultiply(
      new THREE.Quaternion().setFromUnitVectors(
        current,
        target
      )
    );

    object.updateMatrixWorld(true);
  }
}

// Reuse the same skinned avatar, customization and pose tracks for every visitor.
function useAvatarRig(look: Look) {
  const appearance = useMemo(
    () => toModelLook(look),
    [look]
  );

  const { scene } = useGLTF(appearance.model);

  const { model, tracks, materials, hipRest, gestureRig } = useMemo(() => {
    const object = clone(scene);

    // Remove the female avatar's cat ears
    if (appearance.model === MODEL_PATHS.her) {
      const hiddenMeshes = new Set([
        "Hair001baked",
        "Hair001baked_1",
        "Hair001baked_2",
        "Hair001baked_3",
        "Hair001baked_4",
        "Hair001baked_5",
      ]);

      object.traverse((child) => {
        if (hiddenMeshes.has(child.name)) {
          child.visible = false;
        }
      });
    }

    const colors = appearance.colors as Partial<
      Record<string, string>
    >;

    const materials: THREE.Material[] = [];

    // Keep the selected avatar's colours
    object.traverse((child) => {
      const mesh = child as THREE.Mesh;

      if (!mesh.isMesh) return;
      mesh.castShadow=true;
      mesh.receiveShadow=true;

      const copy = (source: THREE.Material) => {
        const material = source.clone();
        if(material.transparent&&/hair/i.test(material.name)&&material.alphaTest===0)material.alphaTest=.06;

        materials.push(material);

        const key = getMaterialKey(material.name);

        const selected =
          colors[key] ||
          (key === "top" ? colors.shirt : undefined);

        const colored = material as THREE.MeshStandardMaterial;

        if (selected && colored.color?.isColor) {
          colored.color.set(selected);

          // The male GLB stores trousers and shoes as very dark baked
          // base-colour textures. Multiplying a swatch by those textures
          // keeps the clothes almost black, so use the selected swatch as
          // the base colour while retaining normal/roughness maps.
          if (key === "trousers" || key === "shoes") {
            colored.map = null;
            colored.needsUpdate = true;
          }
        }

        return material;
      };

      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(copy)
        : copy(mesh.material);
    });

    relaxArms(object);

    // Normalize avatar height
    object.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(object);

    const center = box.getCenter(new THREE.Vector3());

    const height = box.getSize(new THREE.Vector3()).y;

    object.position.sub(
      new THREE.Vector3(center.x, box.min.y, center.z)
    );

    const container = new THREE.Group();

    container.add(object);

    container.scale.setScalar(
      (1.8 * appearance.scale) /
      Math.max(height, 0.01)
    );

    container.updateMatrixWorld(true);

    // VRoid walk and seated pose tracks. Negative X-angle brings
    // the thighs forward (+Z in the avatar's own coordinate system).
    const definitions = [
      ["J_Bip_L_UpperLeg", 1, 0.68, false, -1.50],
      ["J_Bip_R_UpperLeg", -1, 0.68, false, -1.50],
      ["J_Bip_L_LowerLeg", 1, 0.75, true, 1.42],
      ["J_Bip_R_LowerLeg", -1, 0.75, true, 1.42],
      ["J_Bip_L_UpperArm", -1, 0.48, false, -0.32],
      ["J_Bip_R_UpperArm", 1, 0.48, false, -0.32],
      ["J_Bip_L_LowerArm", 1, 0, false, -0.81],
      ["J_Bip_R_LowerArm", -1, 0, false, -0.81],
    ] as const;

    const tracks = definitions.flatMap(
      ([name, direction, amplitude, knee, seatedAngle]) => {
        const bone = object.getObjectByName(name);
        if (!bone || !bone.parent) return [];
        const axis = new THREE.Vector3(1, 0, 0)
          .applyQuaternion(
            bone.parent
              .getWorldQuaternion(new THREE.Quaternion())
              .invert()
          )
          .normalize();

        return [{
          bone,
          rest: bone.quaternion.clone(),
          axis, direction, amplitude, knee, seatedAngle,
        }];
      }
    );

    // Measure the avatar's hips AFTER height normalization so the
    // seat is aligned to the actual character instead of a fixed height.
    const hips = object.getObjectByName("J_Bip_C_Hips");
    const hipRest = hips
      ? hips.getWorldPosition(new THREE.Vector3())
      : new THREE.Vector3(0, 0.91 * appearance.scale, 0);

    return {
      model: container,
      tracks,
      hipRest,
      gestureRig: makeGestureRig(object, appearance.scale),
      materials,
    };
  }, [scene, appearance]);

  useEffect(() => {
    return () => {
      materials.forEach((material) => material.dispose());
    };
  }, [materials]);

  return { appearance, model, tracks, hipRest, gestureRig };
}

// WALKABLE CHARACTER
function Player({
  look,
  keys,
  joystick,
  interaction,
  onLoungeState,
  slot,
  send,
  seatResult, visitorId, reactions, onRigStatus, carryAvatars, onExplore, onZone, forcedPose, sharedPoses, viewerPosition,swingMotion,
  micEnabled
}: {
  look: Look;
  keys: { current: Set<string> };
  joystick:JoystickInput;
  interaction: { current: number };
  onLoungeState: (state: LoungeState) => void;
  slot: number;
  send: (message: object) => boolean;
  seatResult: { current: SeatResult | null };
  visitorId: string; reactions: ReactionRef;
  onRigStatus: (status: RigStatus) => void;
  carryAvatars: CarryAvatars;
  onExplore:(point:ExplorePoint|null)=>void;onZone:(zone:MuseumZone)=>void;
  forcedPose:{current:PlayerPose|null};sharedPoses:{current:Map<string,PlayerPose>};
  viewerPosition:{current:THREE.Vector3|null};
  swingMotion:SwingRef;
  micEnabled: boolean;
}) {
  const player = useRef<THREE.Group>(null);
  const swingVisual = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);

  const phase = useRef(0);
  const walkBlend = useRef(0);
  const sitBlend = useRef(0);
  const sitting = useRef(false);
  const waitingForSeat = useRef(false);
  const reservedSeat = useRef<number | null>(null);
  const sendClock = useRef(0);
  const transition = useRef<SeatTransition | null>(null);
  const processedInteraction = useRef(0);
  const reportedLoungeState = useRef<LoungeState>("away");

  const gl = useThree((state) => state.gl);
  const orbit = useRef({
    yaw: 0,
    pitch: 0.38,
    targetYaw: 0,
    targetPitch: 0.38,
    distance: 4.5,
  });
  const cameraTarget = useRef(new THREE.Vector3());
  const cameraDirection = useRef(new THREE.Vector3());
  const cameraRay = useRef(new THREE.Ray());
  const rayHit = useRef(new THREE.Vector3());
  const moveDirection = useRef(new THREE.Vector3());
  const rotation = useRef(new THREE.Quaternion());
  const carryCamera = useRef<string | null>(null);
  const lastNear=useRef<string|null>(null), lastZone=useRef<MuseumZone>("museum");
  const walkAction=useRef<string|null>(null);


  const { appearance, model, tracks, hipRest, gestureRig } = useAvatarRig(look);
  useEffect(()=>{
    if(!player.current||!body.current)return;
    const avatar={root:player.current,body:body.current,rig:gestureRig,hipRest};
    carryAvatars.current.set(visitorId,avatar);
    return ()=>{if(carryAvatars.current.get(visitorId)===avatar)carryAvatars.current.delete(visitorId);};
  },[carryAvatars,visitorId,gestureRig,hipRest]);
  useEffect(() => {
    const arms = ["LUpperArm","RUpperArm","LLowerArm","RLowerArm"].every(name => gestureRig.joints.has(name));
    const count = gestureRig.joints.size;
    onRigStatus({count, arms});
    console.info("[Museum] Avatar animation rig:", count, "matched joints; arm rig:", arms);
  }, [gestureRig, onRigStatus]);

  // Hold the right mouse button and drag to orbit the character.
  // One-finger dragging also rotates the camera on touchscreens.
  useEffect(() => {
    const canvas = gl.domElement;
    let drag: { id: number; x: number; y: number } | null = null;

    const begin = (event: PointerEvent) => {
      if (event.button !== 2 && event.pointerType !== "touch") return;
      if (drag) return;

      event.preventDefault();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    };

    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;

      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;

      orbit.current.targetYaw -= dx * 0.005;
      orbit.current.targetPitch = THREE.MathUtils.clamp(
        orbit.current.targetPitch + dy * 0.004, 0.10, 0.65
      );
    };

    const end = (event: PointerEvent) => {
      if (drag?.id === event.pointerId) drag = null;
    };

    const cancel = () => { drag = null; };
    const contextMenu = (event: MouseEvent) => event.preventDefault();
    const previousTouchAction = canvas.style.touchAction;
    canvas.style.touchAction = "none";

    canvas.addEventListener("pointerdown", begin);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("lostpointercapture", end);
    canvas.addEventListener("contextmenu", contextMenu);
    window.addEventListener("blur", cancel);

    return () => {
      canvas.removeEventListener("pointerdown", begin);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("lostpointercapture", end);
      canvas.removeEventListener("contextmenu", contextMenu);
      window.removeEventListener("blur", cancel);
      canvas.style.touchAction = previousTouchAction;
    };
  }, [gl]);

  useFrame(({ camera }, delta) => {
    if (!player.current) return;

    const dt = Math.min(delta, 0.05);
    const current = player.current;
    if(forcedPose.current){
      const p=forcedPose.current;forcedPose.current=null;
      current.position.set(p.x,floorY(p.x,p.z),p.z);current.rotation.y=p.yaw;
      keys.current.clear();resetJoystick(joystick);sitBlend.current=0;sitting.current=false;reservedSeat.current=null;transition.current=null;waitingForSeat.current=false;
    }
    const entry = reactions.current.get(visitorId);
    const reaction = reactionAlive(entry,Date.now()) ? entry : undefined;
    let placement = reaction?.placements[visitorId];
    const walkingPair=reaction?.kind==="walkHands";
    const carrying=reaction?.kind==="carry";
    const mobile=!!reaction&&mobileReaction(reaction.kind);
    const leading=mobile&&reaction?.actorId===visitorId;
    const lowering=carrying&&reaction?.endAt!==null;
    const canLead=leading&&(!carrying||(!lowering&&Date.now()>=(reaction?.startAt??0)+700));
    if(mobile&&reaction){
      if(walkAction.current!==reaction.id){
        walkAction.current=reaction.id;
        if(placement)current.position.set(placement.x,floorY(placement.x,placement.z),placement.z);
        if(placement)current.rotation.y=placement.yaw;
      }
      if(!leading&&!lowering){const synced=sharedPoses.current.get(visitorId);if(synced)placement=synced;}
    }else walkAction.current=null;
    if (reaction && placement && (!leading||lowering)) {
      current.position.x = THREE.MathUtils.damp(current.position.x, placement.x, 13, dt);
      current.position.z = THREE.MathUtils.damp(current.position.z, placement.z, 13, dt);
      current.rotation.y += Math.atan2(Math.sin(placement.yaw-current.rotation.y), Math.cos(placement.yaw-current.rotation.y))*(1-Math.exp(-13*dt));
    }

    current.position.y=floorY(current.position.x,current.position.z);
    const area=worldZone(current.position.x,current.position.z);
    if(area!==lastZone.current){lastZone.current=area;onZone(area);}
    viewerPosition.current=current.position;
    const near=nearestAccessiblePoint(current.position.x,current.position.z);
    if(lastNear.current!==(near?.id??null)){lastNear.current=near?.id??null;onExplore(near);}
    let x = joystick.current.x;
    let z = joystick.current.z;

    const pressed = keys.current;

    if (pressed.has("KeyW") || pressed.has("ArrowUp")) z -= 1;
    if (pressed.has("KeyS") || pressed.has("ArrowDown")) z += 1;
    if (pressed.has("KeyA") || pressed.has("ArrowLeft")) x -= 1;
    if (pressed.has("KeyD") || pressed.has("ArrowRight")) x += 1;

    const view = orbit.current;
    // Open on a front three-quarter view so the two-handed hold is visible.
    // Players remain free to drag the orbit camera during the reaction.
    if(reaction && ["carry","propose","selfie","slowDance","hug","foreheadKiss","piggyback"].includes(reaction.kind) && carryCamera.current!==reaction.id){
      carryCamera.current=reaction.id;
      const angle=(placement?.yaw ?? current.rotation.y)+.72;
      view.targetYaw=view.yaw+Math.atan2(Math.sin(angle-view.yaw),Math.cos(angle-view.yaw));
      view.targetPitch=.29;
    }
    if(!reaction)carryCamera.current=null;
    view.yaw = THREE.MathUtils.damp(view.yaw, view.targetYaw, 18, dt);
    view.pitch = THREE.MathUtils.damp(view.pitch, view.targetPitch, 18, dt);

    let moving = false;
    let movementStrength = 0;

    function beginSeat(next: boolean, seat: number) {
      sitting.current = next;
      keys.current.clear();resetJoystick(joystick);
      const turn = Math.atan2(
        Math.sin(Math.PI - current.rotation.y),
        Math.cos(Math.PI - current.rotation.y)
      );
      const swing=seat>=3;
      const seatX = swing ? -5.6+(seat===3?-.55:.55) : SOFA.x + SEAT_OFFSETS[seat];

      transition.current = {
        elapsed: 0,
        fromX: current.position.x, fromZ: current.position.z,
        fromYaw: current.rotation.y,
        toX: next ? seatX + hipRest.x : seatX,
        toZ: next ? (swing?34:SOFA.z) - 0.10 + hipRest.z : (swing?32.8:STAND_POINT.z),
        toYaw: current.rotation.y + turn,
        fromBlend: sitBlend.current,
        toBlend: next ? 1 : 0,
      };

      if (next) {
        const yaw = view.yaw;
        view.targetYaw = yaw + Math.atan2(Math.sin(-yaw), Math.cos(-yaw));
        view.targetPitch = 0.47;
      }
    }

    // The server reserves a free sofa seat before sitting down.
    const reply = seatResult.current;
    if (reply) {
      seatResult.current = null;
      waitingForSeat.current = false;
      if (reply.seat !== null) {
        reservedSeat.current = reply.seat;
        beginSeat(true, reply.seat);
      }
    }

    if (interaction.current !== processedInteraction.current) {
      processedInteraction.current = interaction.current;
      if (!reaction && !transition.current && !waitingForSeat.current) {
        if (sitting.current && reservedSeat.current !== null) {
          beginSeat(false, reservedSeat.current);
        } else if (canSitNear(current.position.x, current.position.z)) {
          waitingForSeat.current = send({ type: "reserveSeat" });
          keys.current.clear();resetJoystick(joystick);
        }
      }
    }

    // Blend into the seat over 0.65 seconds; stand up along the
    // reverse route. Walking input is locked until the transition ends.
    const action = transition.current;
    if (action) {
      action.elapsed += dt;
      const t = Math.min(action.elapsed / 0.65, 1);
      const eased = t * t * (3 - 2 * t);

      current.position.x = THREE.MathUtils.lerp(action.fromX, action.toX, eased);
      current.position.z = THREE.MathUtils.lerp(action.fromZ, action.toZ, eased);
      current.rotation.y = THREE.MathUtils.lerp(action.fromYaw, action.toYaw, eased);
      sitBlend.current = THREE.MathUtils.lerp(action.fromBlend, action.toBlend, eased);

      if (t >= 1) {
        transition.current = null;
        keys.current.clear();resetJoystick(joystick);
        if (!sitting.current && reservedSeat.current !== null) {
          send({ type: "releaseSeat" });
          reservedSeat.current = null;
        }
      }
    }

    if ((!reaction||canLead) && !transition.current && !waitingForSeat.current && !sitting.current && (x !== 0 || z !== 0)) {
      // Movement follows the CAMERA, not fixed world directions.
      const direction = moveDirection.current.set(
        x * Math.cos(view.yaw) + z * Math.sin(view.yaw),
        0,
        -x * Math.sin(view.yaw) + z * Math.cos(view.yaw)
      ).normalize();

      // The keyboard still runs at full speed. Partial joystick travel
      // gives a slower walk, and diagonal input never exceeds full speed.
      movementStrength = Math.min(1, Math.hypot(x,z));
      const speed = (leading ? 2.2 : 3.2) * movementStrength;
      const beforeX = current.position.x;
      const beforeZ = current.position.z;

      // Resolve each axis individually to slide along walls.
      const nextX = beforeX + direction.x * speed * dt;
      const clear=(px:number,pz:number,yaw:number)=>carrying&&leading?canCarryAt(px,pz,yaw):canStandAt(px,pz)&&(!leading||canStandAt(px+.88*Math.cos(yaw),pz-.88*Math.sin(yaw)));
      if (clear(nextX, current.position.z,current.rotation.y)) {
        current.position.x = nextX;
      }
      const nextZ = beforeZ + direction.z * speed * dt;
      if (clear(current.position.x, nextZ,current.rotation.y)) {
        current.position.z = nextZ;
      }

      moving = Math.hypot(
        current.position.x - beforeX,
        current.position.z - beforeZ
      ) > 0.0001;

      const targetYaw = Math.atan2(direction.x, direction.z);
      const difference = targetYaw - current.rotation.y;
      const shortest = Math.atan2(Math.sin(difference), Math.cos(difference));
      const nextYaw=current.rotation.y+shortest*(1-Math.exp(-12*dt));
      if(clear(current.position.x,current.position.z,nextYaw))current.rotation.y=nextYaw;

      if (moving) phase.current += dt * 14 * movementStrength;    }

    if(walkingPair&&!leading){
      const synced=sharedPoses.current.get(visitorId);
      movementStrength=synced?.walk??0;
      moving=movementStrength>.01;
      if (moving) phase.current += dt * 14 * movementStrength;    }
    // Notify the HUD only when the interaction state changes.
    const loungeState: LoungeState = waitingForSeat.current
      ? "standing"
      : transition.current
      ? (sitting.current ? "sitting" : "standing")
      : sitting.current
        ? "seated"
        : canSitNear(current.position.x, current.position.z)
          ? "near"
          : "away";
    if (reportedLoungeState.current !== loungeState) {
      reportedLoungeState.current = loungeState;
      onLoungeState(loungeState);
    }

    // Smooth transition between standing and walking
    walkBlend.current = THREE.MathUtils.damp(
      walkBlend.current,
      moving ? movementStrength : 0,
      14,
      dt
    );

    // Animate arms and legs
    tracks.forEach((track) => {
      let wave =
        Math.sin(phase.current) * track.direction;

      if (track.knee) {
        wave = Math.max(0, -wave);
      }

      const walkingAngle = wave * track.amplitude * walkBlend.current;
      const angle = THREE.MathUtils.lerp(
        walkingAngle,
        track.seatedAngle,
        sitBlend.current
      );

      rotation.current.setFromAxisAngle(
        track.axis,
        angle
      );

      track.bone.quaternion
        .copy(track.rest)
        .premultiply(rotation.current);
      track.bone.updateMatrix();
    });

    // Lower the avatar until its pelvis rests on the cushion.
    // Preserve the gentle walking bob when not sitting.
    const seatedY = (area==="garden"?.535:SEAT_HEIGHT) + 0.08 * appearance.scale - hipRest.y;
    if (body.current) {
      body.current.position.y =
        seatedY * sitBlend.current +
        Math.abs(Math.sin(phase.current)) * 0.035 *
          walkBlend.current * (1 - sitBlend.current);
      applyGesture(gestureRig, body.current, reaction, visitorId);
    }

    // Apply the swing as one rigid visual transform: pelvis and feet stay
    // attached to the same moving seat, without changing network coordinates.
    if(swingVisual.current)applySwingVisual(swingVisual.current,current,swingMotion,sitBlend.current);

    // Camera follows the actual rendered torso, including the swing motion.
    const focus = cameraTarget.current.set(
      0,1.20 * appearance.scale + (body.current?.position.y ?? 0) + 0.15 * sitBlend.current,0
    );
    if(swingVisual.current)swingVisual.current.localToWorld(focus);
    else current.localToWorld(focus);

    const offset = cameraDirection.current.set(
      Math.sin(view.yaw) * Math.cos(view.pitch),
      Math.sin(view.pitch),
      Math.cos(view.yaw) * Math.cos(view.pitch)
    ).normalize();

    cameraRay.current.set(focus, offset);

    let allowedDistance = 4.5;

    for (const box of CAMERA_BOXES) {
      if (box.containsPoint(focus)) continue;
      const hit = cameraRay.current.intersectBox(box, rayHit.current);
      if (!hit) continue;
      allowedDistance = Math.min(
        allowedDistance,
        Math.max(0.12, hit.distanceTo(focus) - 0.06)
      );
    }

    // Shrink immediately on collision; restore gradually in open areas.
    view.distance = Math.min(
      allowedDistance,
      THREE.MathUtils.damp(view.distance, allowedDistance, 8, dt)
    );

    camera.position.copy(focus).addScaledVector(offset, view.distance);
    // When seated, frame the character and the television together.
    camera.lookAt(
      focus.x,
      focus.y + 0.15 * sitBlend.current,
      focus.z - (area==="museum"?1.30:0) * sitBlend.current
    );

    // Prevent the camera from being inside the avatar near a wall.
    if (body.current) body.current.visible = view.distance > 0.68;

    // Send only small pose updates, not models or textures.
    sendClock.current += delta;
    if (sendClock.current >= 1 / 15) {
      sendClock.current = 0;
      send({
        type: "pose",
        pose: {
          x: current.position.x, z: current.position.z,
          yaw: current.rotation.y, phase: phase.current % (2 * Math.PI),
          walk: walkBlend.current, sit: sitBlend.current,
        },
      });
    }
  },-1);

  return (
    <group
      ref={player}
      position={[SPAWN_X[slot] ?? 0, 0, 7.25]}
      rotation={[0, Math.PI, 0]}
    >
      <AvatarContactShadow scale={appearance.scale} getSit={()=>sitBlend.current}
        isLifted={()=>{const r=reactions.current.get(visitorId);return !!r&&reactionAlive(r,Date.now())&&r.targetId===visitorId&&(r.kind==="carry"||r.kind==="piggyback");}}/>
      <group ref={swingVisual}>
        <group ref={body}>
          <primitive object={model} dispose={null} />
          <ReactionProps rig={gestureRig} reactions={reactions} id={visitorId} />
          <VoiceBubble muted={!micEnabled} />
        </group>
      </group>
    </group>
  );
}

// Render a remote visitor using the same model and the latest shared pose.
// No camera or local keyboard controls are attached to remote avatars.
function VoiceBubble({ muted }: { muted: boolean }) {
  return (
    <Html
      position={[0, 2.35, 0]}
      center
      distanceFactor={7}
      style={{ pointerEvents: "none" }}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white shadow-lg">
        {muted ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="#343434"/>
            <path d="m17 9 5 6m0-6-5 6" stroke="#d33" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        ) : (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="#343434"/>
            <path d="M15 9a5 5 0 0 1 0 6M18 6a9 9 0 0 1 0 12"
              stroke="#343434" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        )}
      </div>
    </Html>
  );
}
function RemotePlayer({
  visitor, poses, reactions, carryAvatars, swingMotion,micEnabled,
}: {
  visitor: OnlinePlayer;
  poses: { current: Map<string, PlayerPose> };
  reactions: ReactionRef; carryAvatars: CarryAvatars; swingMotion:SwingRef;micEnabled: boolean;
}) {
  const root = useRef<THREE.Group>(null);
  const swingVisual = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const q = useRef(new THREE.Quaternion());
  const smoothed = useRef({ ...visitor.pose });
  const { appearance, model, tracks, hipRest, gestureRig } = useAvatarRig(visitor.look);
  useEffect(()=>{
    if(!root.current||!body.current)return;
    const avatar={root:root.current,body:body.current,rig:gestureRig,hipRest};
    carryAvatars.current.set(visitor.id,avatar);
    return ()=>{if(carryAvatars.current.get(visitor.id)===avatar)carryAvatars.current.delete(visitor.id);};
  },[carryAvatars,visitor.id,gestureRig,hipRest]);

  useFrame((_, delta) => {
    if (!root.current || !body.current) return;
    const base = poses.current.get(visitor.id) || visitor.pose;
    const entry = reactions.current.get(visitor.id);
    const reaction = reactionAlive(entry,Date.now()) ? entry : undefined;
    const movingPair=mobileReaction(reaction?.kind);
    const lowering=reaction?.kind==="carry"&&reaction.endAt!==null;
    const canWalk=!!reaction&&(reaction.kind==="walkHands"||
      (reaction.kind==="carry"&&reaction.actorId===visitor.id&&!lowering));
    const target = {...base, ...(movingPair&&!lowering?{}:reaction?.placements[visitor.id]), ...(reaction&&!canWalk?{walk:0}:{})};
    const dt = Math.min(delta, 0.05);
    const pose = smoothed.current;
    const smooth = 1 - Math.exp(-14 * dt);

    if(worldZone(target.x,target.z)!==worldZone(pose.x,pose.z)){pose.x=target.x;pose.z=target.z;}
    pose.x += (target.x - pose.x) * smooth;
    pose.z += (target.z - pose.z) * smooth;
    pose.yaw += Math.atan2(
      Math.sin(target.yaw - pose.yaw), Math.cos(target.yaw - pose.yaw)
    ) * smooth;
    pose.phase += Math.atan2(
      Math.sin(target.phase - pose.phase), Math.cos(target.phase - pose.phase)
    ) * smooth;
    pose.walk += (target.walk - pose.walk) * smooth;
    pose.sit += (target.sit - pose.sit) * smooth;
    root.current.position.set(pose.x, floorY(pose.x,pose.z), pose.z);
    root.current.rotation.y = pose.yaw;

    tracks.forEach((track) => {
      let wave = Math.sin(pose.phase) * track.direction;
      if (track.knee) wave = Math.max(0, -wave);
      const angle = THREE.MathUtils.lerp(
        wave * track.amplitude * pose.walk, track.seatedAngle, pose.sit
      );
      q.current.setFromAxisAngle(track.axis, angle);
      track.bone.quaternion.copy(track.rest).premultiply(q.current);
      track.bone.updateMatrix();
    });

    const seatedY = (worldZone(pose.x,pose.z)==="garden"?.535:SEAT_HEIGHT) + 0.08 * appearance.scale - hipRest.y;
    body.current.position.y = seatedY * pose.sit +
      Math.abs(Math.sin(pose.phase)) * 0.035 * pose.walk * (1 - pose.sit);
    applyGesture(gestureRig, body.current, reaction, visitor.id);
    if(swingVisual.current)applySwingVisual(swingVisual.current,root.current,swingMotion,pose.sit);
  },-1);

  const name = visitor.look.name.trim() || (visitor.look.person === "shahid" ? "Shahid" : "Rooza");

  return (
    <group
      ref={root}
      position={[visitor.pose.x, 0, visitor.pose.z]}
      rotation={[0, visitor.pose.yaw, 0]}
    >
      <AvatarContactShadow scale={appearance.scale} getSit={()=>smoothed.current.sit}
        isLifted={()=>{const r=reactions.current.get(visitor.id);return !!r&&reactionAlive(r,Date.now())&&r.targetId===visitor.id&&(r.kind==="carry"||r.kind==="piggyback");}}/>
      <group ref={swingVisual}>
        <group ref={body}>
          <primitive object={model} dispose={null} />
          <ReactionProps rig={gestureRig} reactions={reactions} id={visitor.id} />
          <VoiceBubble muted={!micEnabled} />
        </group>
        <Html position={[0, 1.95 * appearance.scale, 0]} center occlude
          distanceFactor={6} style={{ pointerEvents: "none" }}>
          <span className="whitespace-nowrap rounded-full bg-[#30271e]/80 px-3 py-1 text-xs text-white">
            {name}
          </span>
        </Html>
      </group>
    </group>
  );
}

// Read one shared angle before the local avatar, remote avatars and geometry.
function SwingClock({motion}:{motion:SwingRef}){
  useFrame(()=>updateSwing(motion),-2);
  return null;
}

// A single server-backed room: maximum four visitors, including the host.
function useMuseumSession(look: Look) {
  const socket = useRef<WebSocket | null>(null);
  const poses = useRef(new Map<string, PlayerPose>());
  const swingMotion=useRef(emptySwing());
  const reactions = useRef(new Map<string, Reaction>());
  const [ownReaction, setOwnReaction] = useState<Reaction | null>(null);
  const [invite, setInvite] = useState<Invitation | null>(null);
  const [story,setStory]=useState<StoryState>(EMPTY_STORY);
  const [openedMemory,setOpenedMemory]=useState<{index:number;letter:boolean}|null>(null);
  const forcedPose=useRef<PlayerPose|null>(null);
  const [reactionSupport, setReactionSupport] = useState(false);
  const [reactionStatus, setReactionStatus] = useState("");
  const [waiting, setWaiting] = useState(false);
  const pending = useRef<{kind:ReactionKind;timer:number} | null>(null);
  const clearPending = useCallback(() => {
    if (pending.current) window.clearTimeout(pending.current.timer);
    pending.current = null;
    setWaiting(false);
  }, []);
  const seatResult = useRef<SeatResult | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<"connecting" | "joined" | "full" | "offline">("connecting");
  const [remoteWatching, setRemoteWatching] = useState(false);
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const lookJSON = JSON.stringify(look);
  type VoiceSignal = {
    from: string;
    signal: {
      type: "offer" | "answer" | "ice-candidate";
      sdp?: RTCSessionDescriptionInit;
      candidate?: RTCIceCandidateInit;
    };
  };
  
  const [voiceSignals, setVoiceSignals] = useState<VoiceSignal[]>([]);
  
  const clearVoiceSignals = useCallback(() => {
    setVoiceSignals([]);
  }, []);
  const send = useCallback((message: object) => {
    const ws = socket.current;
    if (ws?.readyState !== WebSocket.OPEN) return false;
    if (ws.bufferedAmount > 65536 && "type" in message && message.type === "pose") return false;
    try {
      ws.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }, []);

  const requestReaction = useCallback((kind:ReactionKind, targetId?:string) => {
    if (!reactionSupport) {
      setReactionStatus("This server does not support reactions. Replace museum-server.mjs and restart the backend.");
      return false;
    }
    if (pending.current) return false;
    if (!send({type:"react",kind,targetId})) {
      setReactionStatus("Not connected to the multiplayer server. Rejoin and try again.");
      return false;
    }
    setReactionStatus("Requesting " + reactionLabel(kind) + "…");
    setWaiting(true);
    pending.current = {kind, timer:window.setTimeout(()=>{
      pending.current = null;
      setWaiting(false);
      setReactionStatus("No reaction reply received. Check the backend terminal and NEXT_PUBLIC_MUSEUM_WS_URL.");
      console.warn("[Museum] No reaction reply from WebSocket:", kind);
    },3500)};
    return true;
  }, [reactionSupport, send]);

  const retry = useCallback(() => {
    setAttempt(n => n + 1);
  }, []);

  useEffect(() => {
    let ended = false;
    let terminal = false;
    let ownId = "";
    let ws: WebSocket;
    setStatus("connecting");
    setSession(null);
    setNotice("");
    setRemoteWatching(false);
    poses.current.clear();
    swingMotion.current=emptySwing();
    reactions.current.clear();
    setOwnReaction(null);
    setInvite(null);
    setStory(EMPTY_STORY);setOpenedMemory(null);forcedPose.current=null;
    setReactionSupport(false);
    setReactionStatus("");
    clearPending();
    seatResult.current = null;

    // NEXT_PUBLIC_MUSEUM_WS_URL must point to your running backend.
    const url = process.env.NEXT_PUBLIC_MUSEUM_WS_URL ||
      `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.hostname}:3001`;

    try {
      ws = new WebSocket(url);
    } catch {
      setStatus("offline");
      return;
    }
    socket.current = ws;

    ws.onopen = () => {
      if (!ended) ws.send(JSON.stringify({ type: "join", look: JSON.parse(lookJSON) }));
    };

    function addReaction(reaction: Reaction, serverNow: number) {
      if (!REACTIONS.some(r => r[0] === reaction?.kind) || !Number.isFinite(reaction.startAt) || !(Number.isFinite(reaction.endAt)||(reaction.kind==="carry"&&reaction.endAt===null))) {
        console.warn("[Museum] Invalid reaction received:", reaction);
        return;
      }
      const shift = Date.now() - (Number.isFinite(serverNow) ? serverNow : Date.now());
      const local = {...reaction, startAt:reaction.startAt+shift,endAt:reaction.endAt===null?null:reaction.endAt+shift};
      reactions.current.set(local.actorId,local);
      if(local.targetId) reactions.current.set(local.targetId,local);
    }
    function parseStory(state:StoryState,serverNow:number){
      if(!state)return;
      const shift=Date.now()-(Number.isFinite(serverNow)?serverNow:Date.now());
      setStory({...state,cinema:{...state.cinema,startedAt:state.cinema.startedAt?state.cinema.startedAt+shift:0},celebration:state.celebration?{...state.celebration,startedAt:state.celebration.startedAt+shift}:null});
    }
    ws.onmessage = (event) => {
      if (ended) return;
      let msg: any;
      try { msg = JSON.parse(event.data); } catch { return; }

      if (msg.type === "full" || msg.type === "rejected") {
        terminal = true;
        setStatus(msg.type === "full" ? "full" : "offline");
        setSession(null);
        return;
      }
      if (msg.type === "welcome" || msg.type === "roster") {
        if (msg.type === "welcome") ownId = msg.id;
        if (!ownId) return;
        parseStory(msg.story,msg.serverNow);
        receiveSwing(swingMotion,msg.swing,msg.serverNow);
        const players: OnlinePlayer[] = msg.players;
        const own = players.find(p => p.id === ownId);
        if (!own) return;
        const previous = poses.current;
        const next = new Map<string, PlayerPose>();
        for (const player of players) next.set(player.id, previous.get(player.id) ?? player.pose);
        poses.current = next;
        reactions.current.clear();
        const supported = Array.isArray(msg.reactions);
        setReactionSupport(supported);
        if (supported) for(const action of msg.reactions) addReaction(action,msg.serverNow);
        if (msg.type === "welcome") console.info("[Museum] Connected to", url, "reaction support:", supported, "protocol:", msg.reactionProtocol ?? 0);
        setOwnReaction(reactions.current.get(ownId) ?? null);
        setSession({
          id: ownId, slot: own.slot, roomId: msg.roomId,
          hostId: msg.hostId, players,
        });
        setStatus("joined");
      } else if(msg.type==="story"){
        parseStory(msg.story,msg.serverNow);
      } else if(msg.type==="memoryOpened"){
        if(Number.isInteger(msg.index)&&msg.index>=0&&msg.index<MUSEUM_STORY.memories.length)setOpenedMemory({index:msg.index,letter:!!msg.letter});
      } else if(msg.type==="carryCorrection"){
        forcedPose.current=msg.pose;
        poses.current.set(ownId,msg.pose);
      } else if(msg.type==="travel"){
        forcedPose.current=msg.pose;
        poses.current.set(ownId,msg.pose);
      } else if (msg.type === "voiceSignal") {
        if (typeof msg.from === "string" && msg.signal) {
          setVoiceSignals(current => [
            ...current,
            { from: msg.from, signal: msg.signal },
          ]);
        }
      } else if (msg.type === "poses") {
        receiveSwing(swingMotion,msg.swing,msg.serverNow);
        let someoneWatching = false;
        for (const entry of msg.players as { id: string; pose: PlayerPose }[]) {
          poses.current.set(entry.id, entry.pose);
          if (entry.id !== ownId && entry.pose.sit > 0.05) someoneWatching = true;
        }
        setRemoteWatching(someoneWatching);
      } else if (msg.type === "reaction") {
        addReaction(msg.reaction,msg.serverNow);
        const own = reactions.current.get(ownId) ?? null;
        setOwnReaction(own);
        if (own && own.id === msg.reaction?.id) {
          clearPending();
          setReactionStatus(own.kind==="carry"?(own.endAt!==null?"Putting down…":own.actorId===ownId?"Carrying · Walk with WASD or arrows":"Being carried · Stop Carry to get down"):"Playing " + reactionLabel(own.kind));
          console.info("[Museum] Playing reaction:", own.kind);
        }
      } else if (msg.type === "reactionEnd") {
        for (const id of msg.players) {
          if(reactions.current.get(id)?.id===msg.id) reactions.current.delete(id);
        }
        const own = reactions.current.get(ownId) ?? null;
        setOwnReaction(own);
        if (msg.players.includes(ownId) && !own) setReactionStatus("");
      } else if (msg.type === "invite") {
        setInvite(msg.invite);
      } else if (msg.type === "inviteClosed") {
        setInvite(current => current?.id===msg.id ? null : current);
      } else if (msg.type === "notice") {
        const message = String(msg.message);
        if (pending.current) clearPending();
        setReactionStatus(message);
        setNotice(message);
      } else if (msg.type === "seatResult") {
        seatResult.current = { seat: msg.seat, reason: msg.reason };
        setNotice(msg.reason || "");
      }
    };

    const timeout = window.setTimeout(() => {
      if (!ownId && !ended && !terminal) {
        terminal = true;
        ws.close();
        setStatus("offline");
      }
    }, 12000);

    ws.onclose = () => {
      if (ended || terminal) return;
      setSession(null);
      setRemoteWatching(false);
      setStatus("offline");
    };
    ws.onerror = () => {
      if (!ended && !terminal) {
        setSession(null);
        setStatus("offline");
      }
    };

    return () => {
      ended = true;
      window.clearTimeout(timeout);
      socket.current = null;
      if (pending.current) window.clearTimeout(pending.current.timer);
      pending.current = null;
      ws.close();
    };
  }, [lookJSON, attempt, clearPending]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!ownReaction||ownReaction.endAt===null) return;
    const timer = window.setTimeout(() => {
      const current = reactions.current.get(ownReaction.actorId);
      if (current?.id === ownReaction.id) {
        for (const [id, action] of reactions.current) if (action.id === ownReaction.id) reactions.current.delete(id);
      }
      setOwnReaction(old => old?.id === ownReaction.id ? null : old);
      setReactionStatus(old => old.startsWith("Playing ") ? "" : old);
    }, Math.max(0,ownReaction.endAt-Date.now())+150);
    return () => window.clearTimeout(timer);
  }, [ownReaction]);
  return { session, status,voiceSignals,clearVoiceSignals, poses, seatResult, send, retry, remoteWatching, notice, reactions, ownReaction, invite,
    reactionSupport, reactionStatus, requestReaction, waiting,story,forcedPose,openedMemory,swingMotion };
}
// ROBLOX-STYLE PROXIMITY VOICE CHAT
function useProximityVoice(
  session: Session | null,
  network: ReturnType<typeof useMuseumSession>
) {
  const [micEnabled, setMicEnabled] = useState(true);
  const [voiceStatus, setVoiceStatus] = useState<
    "starting" | "ready" | "blocked"
  >("starting");
  const [remoteMics, setRemoteMics] = useState<Record<string, boolean>>({});
  const micChannels = useRef(new Map<string, RTCDataChannel>());
  const micOn = useRef(true);
  const localStream = useRef<MediaStream | null>(null);
  const peers = useRef(new Map<string, RTCPeerConnection>());
  const pendingIce = useRef(
    new Map<string, RTCIceCandidateInit[]>()
  );

  const audioContext = useRef<AudioContext | null>(null);

  const audioNodes = useRef(
    new Map<
      string,
      {
        source: MediaStreamAudioSourceNode;
        panner: PannerNode;
      }
    >()
  );

  // Automatically request microphone access when entering the museum.
  useEffect(() => {
    if (!session) return;

    let cancelled = false;

    setVoiceStatus("starting");
    setMicEnabled(true);

    async function startMicrophone() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Microphone access is unavailable.");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });

        if (cancelled) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        stream.getAudioTracks().forEach(track => {
          track.enabled = true;
        });

        localStream.current = stream;
        setVoiceStatus("ready");
      } catch (error) {
        console.warn("[Museum Voice] Microphone permission failed:", error);
        setVoiceStatus("blocked");
      }
    }

    startMicrophone();

    return () => {
      cancelled = true;

      localStream.current?.getTracks().forEach(track => track.stop());
      localStream.current = null;
    };
  }, [session?.id]);
  useEffect(() => {
    const unlock = () => {
      audioContext.current?.resume().catch(() => {});
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);
  // Create one WebRTC connection for each other visitor.
  useEffect(() => {
    if (!session || !localStream.current) return;

    const created: RTCPeerConnection[] = [];

    function createPeer(remoteId: string) {
      const existing = peers.current.get(remoteId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
        ],
      });

      peers.current.set(remoteId, pc);
      created.push(pc);

      // Send our microphone audio.
      localStream.current?.getAudioTracks().forEach(track => {
        pc.addTrack(track, localStream.current!);
      });

      pc.onicecandidate = event => {
        if (!event.candidate) return;

        network.send({
          type: "voiceSignal",
          targetId: remoteId,
          signal: {
            type: "ice-candidate",
            candidate: event.candidate.toJSON(),
          },
        });
      };

      // Receive the other visitor's voice.
      pc.ontrack = event => {
        const stream =
          event.streams[0] ?? new MediaStream([event.track]);
          const sink = new Audio();
sink.muted = true; // Web Audio does the actual playback
sink.srcObject = stream;
sink.play().catch(() => {});

        let context = audioContext.current;

        if (!context) {
          context = new AudioContext();
          audioContext.current = context;
        }

        if (audioNodes.current.has(remoteId)) return;

        const source = context.createMediaStreamSource(stream);
        const panner = context.createPanner();

        panner.panningModel = "HRTF";
        panner.distanceModel = "inverse";
        panner.refDistance = 1;
        panner.maxDistance = 12;
        panner.rolloffFactor = 1.4;

        source.connect(panner);
        panner.connect(context.destination);

        audioNodes.current.set(remoteId, { source, panner });

        context.resume().catch(() => {});
      };
      const channel = pc.createDataChannel("mic", { negotiated: true, id: 0 });
      micChannels.current.set(remoteId, channel);
      
      channel.onopen = () => channel.send(micOn.current ? "on" : "off");
      channel.onmessage = event => {
        setRemoteMics(current => ({ ...current, [remoteId]: event.data === "on" }));
      };
      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === "failed" ||
          pc.connectionState === "closed"
        ) {
          audioNodes.current.get(remoteId)?.source.disconnect();
          audioNodes.current.get(remoteId)?.panner.disconnect();
          audioNodes.current.delete(remoteId);
        }
      };

      return pc;
    }

    const remotePlayers = session.players.filter(
      player => player.id !== session.id
    );

    for (const visitor of remotePlayers) {
      const pc = createPeer(visitor.id);

      // Only one visitor creates the initial offer.
      if (
        session.id.localeCompare(visitor.id) < 0 &&
        pc.signalingState === "stable"
      ) {
        pc.createOffer()
          .then(offer => pc.setLocalDescription(offer))
          .then(() => {
            if (!pc.localDescription) return;

            network.send({
              type: "voiceSignal",
              targetId: visitor.id,
              signal: {
                type: "offer",
                sdp: pc.localDescription.toJSON(),
              },
            });
          })
          .catch(error => {
            console.warn("[Museum Voice] Offer failed:", error);
          });
      }
    }

    return () => {
      created.forEach(pc => pc.close());

      for (const [id, pc] of peers.current) {
        if (created.includes(pc)) {
          peers.current.delete(id);
          pendingIce.current.delete(id);
        }
      }

      for (const [id, nodes] of audioNodes.current) {
        if (!peers.current.has(id)) {
          nodes.source.disconnect();
          nodes.panner.disconnect();
          audioNodes.current.delete(id);
        }
      }
    };
  }, [session?.id, session?.players, network.send, voiceStatus]);

  // Process WebRTC offers, answers and ICE candidates.
  useEffect(() => {
    if (
      !session ||
      voiceStatus !== "ready" ||
      !network.voiceSignals.length
    ) return;

    const signals = network.voiceSignals;
    network.clearVoiceSignals();

    async function processSignals() {
      for (const item of signals) {
        const pc = peers.current.get(item.from);
        if (!pc) continue;

        try {
          const signal = item.signal;

          if (signal.type === "offer" && signal.sdp) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(signal.sdp)
            );

            const queued = pendingIce.current.get(item.from) ?? [];

            for (const candidate of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            }

            pendingIce.current.delete(item.from);

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            if (pc.localDescription) {
              network.send({
                type: "voiceSignal",
                targetId: item.from,
                signal: {
                  type: "answer",
                  sdp: pc.localDescription.toJSON(),
                },
              });
            }
          } else if (signal.type === "answer" && signal.sdp) {
            await pc.setRemoteDescription(
              new RTCSessionDescription(signal.sdp)
            );

            const queued = pendingIce.current.get(item.from) ?? [];

            for (const candidate of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            }

            pendingIce.current.delete(item.from);
          } else if (
            signal.type === "ice-candidate" &&
            signal.candidate
          ) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(
                new RTCIceCandidate(signal.candidate)
              );
            } else {
              const queued = pendingIce.current.get(item.from) ?? [];
              queued.push(signal.candidate);
              pendingIce.current.set(item.from, queued);
            }
          }
        } catch (error) {
          console.warn("[Museum Voice] Signal processing failed:", error);
        }
      }
    }

    processSignals();
  }, [
    session?.id,
    voiceStatus,
    network.voiceSignals,
    network.clearVoiceSignals,
    network.send,
  ]);

  // Change the voice volume according to the distance between characters.
  useEffect(() => {
    if (!session) return;

    const timer = window.setInterval(() => {
      const own = network.poses.current.get(session.id);
      if (!own) return;

      for (const visitor of session.players) {
        if (visitor.id === session.id) continue;

        const remote = network.poses.current.get(visitor.id);
        const nodes = audioNodes.current.get(visitor.id);

        if (!remote || !nodes) continue;

        const panner = nodes.panner;

        panner.positionX.value = remote.x;
        panner.positionY.value = 1.5;
        panner.positionZ.value = remote.z;

        // Listener follows our character.
        const listener = audioContext.current?.listener;
        if (!listener) continue;

        listener.positionX.value = own.x;
        listener.positionY.value = 1.5;
        listener.positionZ.value = own.z;
      }
    }, 100);

    return () => window.clearInterval(timer);
  }, [session?.id, session?.players, network.poses]);

  // Mic button: mute/unmute without disconnecting voice chat.
  const toggleMic = useCallback(() => {
    if (voiceStatus !== "ready") return;

    const next = !micEnabled;

    localStream.current?.getAudioTracks().forEach(track => {
      track.enabled = next;
    });

    setMicEnabled(next);
    micOn.current = next;
    micChannels.current.forEach(channel => {
      if (channel.readyState === "open") channel.send(next ? "on" : "off");
    });
    audioContext.current?.resume().catch(() => {});
  }, [micEnabled, voiceStatus]);

  useEffect(() => {
    return () => {
      peers.current.forEach(pc => pc.close());
      peers.current.clear();

      audioNodes.current.forEach(nodes => {
        nodes.source.disconnect();
        nodes.panner.disconnect();
      });

      audioNodes.current.clear();

      audioContext.current?.close().catch(() => {});
      audioContext.current = null;
    };
  }, []);

  return {
    micEnabled,
    voiceStatus,
    toggleMic,
    remoteMics 
  };
}

// MAIN CANVAS
export default function HallCanvas({
  look,
}: {
  look: Look;
}) {
  const keys = useRef(new Set<string>());
  const joystick = useMemo<JoystickInput>(()=>({current:{x:0,z:0}}),[]);
  const touchControls = useTouchControls();
  const carryAvatars = useRef(new Map<string,CarryAvatar>());
  const interaction = useRef(0);
  const [loungeState, setLoungeState] = useState<LoungeState>("away");
  const network = useMuseumSession(look);
  const session = network.session;
  
  const proximityVoice = useProximityVoice(session, network);
  const [zone,setZone]=useState<MuseumZone>("museum");
  const [near,setNear]=useState<ExplorePoint|null>(null);
  const viewerPosition=useRef<THREE.Vector3|null>(null);
  const [memory,setMemory]=useState<{index:number;letter:boolean}|null>(null);
  const [sound,setSound]=useState(false);
  const [celebrating,setCelebrating]=useState(false);
  const capture=useRef<(()=>void)|null>(null);
  const music=useRef<HTMLAudioElement|null>(null);
  const voice=useRef<HTMLAudioElement|null>(null);
  const soundEnabled=useRef(false);
  const ambient=useRef<ReturnType<typeof createAmbientMusic>>(null);
  const onVideoEnd=useCallback(()=>{if(soundEnabled.current&&voice.current){voice.current.currentTime=0;voice.current.play().catch(()=>{});}},[]);
  const enableSound=()=>{
    if(sound){music.current?.pause();voice.current?.pause();ambient.current?.stop();ambient.current=null;soundEnabled.current=false;window.dispatchEvent(new CustomEvent("museum-sound",{detail:false}));setSound(false);return;}
    soundEnabled.current=true;window.dispatchEvent(new CustomEvent("museum-sound",{detail:true}));setSound(true);
    if(MUSEUM_STORY.music){music.current??=new Audio(MUSEUM_STORY.music);music.current.loop=true;music.current.volume=.30;music.current.play().catch(()=>{});}
    if(!MUSEUM_STORY.music)ambient.current=createAmbientMusic();
    if(MUSEUM_STORY.voice){voice.current??=new Audio(MUSEUM_STORY.voice);voice.current.preload="auto";}
  };
  useEffect(()=>()=>{music.current?.pause();voice.current?.pause();ambient.current?.stop();},[]);
  useEffect(()=>{if(music.current)music.current.volume=zone==="museum"&&network.story.cinema.playing?.06:.30;ambient.current?.volume(zone==="museum"&&network.story.cinema.playing?.012:.045);},[zone,network.story.cinema.playing]);
  useEffect(()=>{
    if(!network.story.celebration)return;
    setCelebrating(true);
    const timer=window.setTimeout(()=>setCelebrating(false),Math.max(0,18000-(Date.now()-network.story.celebration!.startedAt)));
    return()=>window.clearTimeout(timer);
  },[network.story.celebration?.id]);
  // Recheck at the instant of either a 3D click or the E key.
  // Never trust a stale prompt or a pointer ray passing through a wall.
  const openPoint=(p:ExplorePoint)=>{
    const pos=viewerPosition.current;
    if(!session||network.status!=="joined"||!pos||!canAccessPoint(pos.x,pos.z,p)||
       network.ownReaction||network.invite||memory||
       (loungeState!=="away"&&loungeState!=="near"))return;
    keys.current.clear();resetJoystick(joystick);
    if(p.memory!==undefined){
      network.send({type:"memory",index:p.memory,pointId:p.id});
      return;
    }
    if(p.id.startsWith("photo-")){
      const photoIndex=Number(p.id.slice("photo-".length));
      const photo=FRAME_PHOTOS[photoIndex];
      if(photo){setSelectedPhoto(photo);return;}
    }
    if(p.destination)network.send({type:"travel",zone:p.destination});
  };
  // Only open the local modal after the multiplayer server approves it.
  useEffect(()=>{
    if(network.openedMemory){keys.current.clear();resetJoystick(joystick);setMemory(network.openedMemory);}
  },[network.openedMemory]);
  const [reactionMenu, setReactionMenu] = useState(false);
  const [rigStatus, setRigStatus] = useState<RigStatus | null>(null);
  const [targetId, setTargetId] = useState("");
  const targetVisitors = session?.players.filter(p => p.id !== session.id) ?? [];
  const selectedTarget = targetVisitors.find(p => p.id === targetId) ?? targetVisitors[0];
  const busy = network.waiting || !!network.ownReaction || loungeState === "seated" || loungeState === "sitting" || loungeState === "standing";
  const joined = network.status === "joined" && session !== null;
  const tvPlaying = network.story.cinema.playing || (zone==="museum"&&(loungeState==="sitting"||loungeState==="seated"));

  useEffect(() => {
    keys.current.clear();resetJoystick(joystick);
    interaction.current = 0;
    viewerPosition.current=null;setLoungeState("away");setZone("museum");setNear(null);setMemory(null);
  }, [session?.id]);

  const [selectedPhoto, setSelectedPhoto] =
    useState<string | null>(null);
  const movementEnabled=joined&&!selectedPhoto&&!memory&&!reactionMenu&&!network.invite&&!network.waiting&&
    canControlReaction(network.ownReaction,session?.id)&&
    (loungeState==="away"||loungeState==="near");
  useEffect(()=>{
    if(!movementEnabled){keys.current.clear();resetJoystick(joystick);}
  },[movementEnabled,joystick]);
  // On touch devices keep interaction buttons clear of the left-hand joystick.
  const interactionPlacement=touchControls
    ?"absolute right-4 bottom-[max(18px,env(safe-area-inset-bottom))] z-20 max-w-[calc(100%_-_170px)]"
    :"absolute bottom-24 left-1/2 z-20 -translate-x-1/2";

  // Keyboard movement
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (selectedPhoto || memory || !joined || reactionMenu || network.invite || !canControlReaction(network.ownReaction,session?.id) || (event.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(event.target.tagName))) return;
      if (event.code === "KeyE") {
        event.preventDefault();
        if(network.ownReaction)return;
        if (!event.repeat) {if(near && loungeState!=="seated")openPoint(near);else interaction.current += 1;}
        return;
      }
      if (!MOVEMENT_KEYS.includes(event.code)) return;

      event.preventDefault();
      keys.current.add(event.code);
    };

    const up = (event: KeyboardEvent) => {
      keys.current.delete(event.code);
    };

    const reset = () => {
      keys.current.clear();resetJoystick(joystick);
    };

    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);

    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
    };
  }, [selectedPhoto,memory,joined,reactionMenu,network.invite,network.ownReaction,near,loungeState,session?.id]);

  if (!joined || !session) {
    const full = network.status === "full";
    const offline = network.status === "offline";
    return (
      <div className="absolute inset-0 grid place-items-center bg-[#e9dfcf] p-6 text-[#30271e]">
        <div className="max-w-sm rounded-2xl border border-[#d0bda2] bg-[#fffaf1] p-7 text-center shadow-lg">
          <h2 className="text-2xl font-semibold">
            {full ? "Museum is full" : offline ? "Museum connection unavailable" : "Joining the museum…"}
          </h2>
          <p className="mt-3 text-sm leading-relaxed">
            {full ? "Four visitors are already inside. Try again when someone leaves."
              : offline ? "Check that the multiplayer server is running and reachable."
              : "Connecting to the shared room."}
          </p>
          {(full || offline) && (
            <button className="mt-5 rounded-full bg-[#30271e] px-5 py-2.5 text-sm text-white"
              onClick={network.retry}>Try again</button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0">

      <Canvas
        camera={{
          position: [0, 2.85, 11.4],
          fov: 52,
          near: 0.1,
          far: 100,
        }}
        dpr={[1,touchControls?1.25:1.65]}
        shadows={{type:THREE.PCFShadowMap}}
        gl={{antialias:true,powerPreference:"high-performance",toneMapping:THREE.ACESFilmicToneMapping,toneMappingExposure:1.02}}
      >
        <color attach="background" args={[zone==="garden"?"#101b33":zone==="proposal"?"#32202c":"#e8dbca"]} />

        <MuseumLighting zone={zone} viewer={viewerPosition} playing={tvPlaying} lowDetail={touchControls} accents={GALLERY_ACCENTS}/>

        <MuseumSurfaces>
        <Suspense fallback={null}>
          {zone==="museum"&&<Museum playing={tvPlaying} cinema={network.story.cinema} sound={sound} onEnded={onVideoEnd} onPoint={openPoint} onSelect={openPoint} nearId={memory ? null : near?.id??null}/>}
          {zone==="garden"&&<RooftopGarden story={network.story} onPoint={openPoint} viewerPosition={viewerPosition} swingMotion={network.swingMotion}/>}
          {zone==="proposal"&&<ProposalRoom story={network.story} onPoint={openPoint} viewerPosition={viewerPosition}/>}
          <SceneCapture capture={capture}/>

          <Player
  key={session.id}
  look={look}
  keys={keys}
  joystick={joystick}
  interaction={interaction}
  onLoungeState={setLoungeState}
  slot={session.slot}
  send={network.send}
  seatResult={network.seatResult}
  visitorId={session.id}
  reactions={network.reactions}
  onRigStatus={setRigStatus}
  carryAvatars={carryAvatars}
  onExplore={setNear}
  onZone={setZone}
  forcedPose={network.forcedPose}
  sharedPoses={network.poses}
  viewerPosition={viewerPosition}
  swingMotion={network.swingMotion}
  micEnabled={proximityVoice.micEnabled && proximityVoice.voiceStatus === "ready"}/>

          {session.players.filter(p => p.id !== session.id).map(visitor => (
            <Suspense key={visitor.id} fallback={null}>
              <RemotePlayer visitor={visitor} poses={network.poses} reactions={network.reactions} carryAvatars={carryAvatars} swingMotion={network.swingMotion}micEnabled={proximityVoice.remoteMics[visitor.id] ?? false} />
            </Suspense>
          ))}
        </Suspense>
        <SwingClock motion={network.swingMotion}/>
        <CarryCoordinator avatars={carryAvatars} reactions={network.reactions} />
        </MuseumSurfaces>

      </Canvas>

     
      {near && !memory && !selectedPhoto && !network.ownReaction &&!network.invite &&(loungeState==="away"||loungeState==="near")&&<div className={interactionPlacement}>
        <button onClick={()=>openPoint(near)} className="rounded-full bg-[#30271e]/90 px-4 py-3 text-sm text-white shadow-lg">E · {near.label}</button>
      </div>}
      {zone==="museum"&&loungeState==="seated"&&<div className="absolute left-4 bottom-24 z-20 rounded-2xl bg-[#fff8eb] p-3 shadow-lg text-[#30271e]">
        <p className="text-xs font-semibold">Cinema</p>
        <div className="mt-2 flex gap-2">
          <button className="rounded-full bg-[#30271e] px-2 py-1 text-xs text-white" onClick={()=>network.send({type:"cinema",action:network.story.cinema.playing?"pause":"play"})}>{network.story.cinema.playing?"Pause":"Play"}</button>
          <button className="rounded-full border px-2 py-1 text-xs" onClick={()=>network.send({type:"cinema",action:"restart"})}>Restart</button>
        </div>
      </div>}
      {celebrating&&zone==="proposal"&&network.story.celebration&&[network.story.celebration.actorId,network.story.celebration.targetId].includes(session.id)&&<div className="pointer-events-none absolute inset-x-0 top-[20%] z-40 flex flex-col items-center px-4 text-center" style={{animation:"newYearWish 1s ease-out both"}}>
        <style>{'@keyframes newYearWish{from{opacity:0;transform:translateY(18px) scale(.94)}to{opacity:1;transform:translateY(0) scale(1)}}'}</style>
        <div className="mb-3 text-4xl drop-shadow-lg">✨ 🎆 💖 🎆 ✨</div>
        <h2 className="font-serif text-4xl font-semibold tracking-wide text-white drop-shadow-[0_3px_8px_rgba(0,0,0,0.8)] sm:text-5xl">Happy New Year, my love!</h2>
        <p className="mt-3 max-w-xl font-serif text-lg italic text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] sm:text-2xl">Every new year is more beautiful with you. Here's to a lifetime of us. ❤️</p>
      </div>}
      {/* Proximity voice chat */}
      {/* <div className="absolute right-5 top-4 z-30 flex max-h-[calc(100dvh-6rem)] w-[min(18rem,calc(100vw-2.5rem))] flex-col items-end">
<button
  type="button"
  onClick={proximityVoice.toggleMic}
  disabled={proximityVoice.voiceStatus !== "ready"}
  aria-pressed={proximityVoice.micEnabled}
  aria-label={proximityVoice.micEnabled ? "Mute microphone" : "Unmute microphone"}
  title={
    proximityVoice.voiceStatus === "blocked"
      ? "Microphone permission denied"
      : proximityVoice.micEnabled ? "Mute microphone" : "Unmute microphone"
  }
  className={`my-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-xl shadow-lg disabled:opacity-60 ${
    proximityVoice.voiceStatus === "ready" && proximityVoice.micEnabled
      ? "border-emerald-300 bg-emerald-100"
      : "border-red-300 bg-red-100"
  }`}
>
  <span aria-hidden="true">
    {proximityVoice.voiceStatus === "blocked"
      ? "🚫"
      : proximityVoice.voiceStatus !== "ready"
        ? "⌛"
        : proximityVoice.micEnabled ? "🎙️" : "🔇"}
  </span>
</button>
</div> */}
      {/* Shared-room status */}
      
      {/* Reaction controls — available for every visitor. */}
      <div className="absolute right-5 top-4 z-30 flex max-h-[calc(100dvh-6rem)] w-[min(18rem,calc(100vw-2.5rem))] flex-col items-end">
      <button
      type="button"
      onClick={enableSound}
      aria-label={sound ? "Mute sound" : "Unmute sound"}
      title={sound ? "Mute sound" : "Unmute sound"}
      className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b8a88f] bg-[#fff8eb] text-[#30271e] shadow-lg transition hover:bg-[#eadcc6]"
    >
      {sound ? (
        <span className="text-xl">🔊</span>
      ) : (
        <span className="text-xl">🔇</span>
      )}
    </button>
    <button
  type="button"
  onClick={proximityVoice.toggleMic}
  disabled={proximityVoice.voiceStatus !== "ready"}
  aria-pressed={proximityVoice.micEnabled}
  aria-label={proximityVoice.micEnabled ? "Mute microphone" : "Unmute microphone"}
  title={
    proximityVoice.voiceStatus === "blocked"
      ? "Microphone permission denied"
      : proximityVoice.micEnabled ? "Mute microphone" : "Unmute microphone"
  }
  className={`my-2 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-xl shadow-lg disabled:opacity-60 ${
    proximityVoice.voiceStatus === "ready" && proximityVoice.micEnabled
      ? "border-emerald-300 bg-emerald-100"
      : "border-red-300 bg-red-100"
  }`}
>
  <span aria-hidden="true">
    {proximityVoice.voiceStatus === "blocked"
      ? "🚫"
      : proximityVoice.voiceStatus !== "ready"
        ? "⌛"
        : proximityVoice.micEnabled ? "🎙️" : "🔇"}
  </span>
</button>
        <button type="button" aria-expanded={reactionMenu}
          onClick={() => {keys.current.clear();resetJoystick(joystick);setReactionMenu(open=>!open);}}
          className="flex items-center gap-2 rounded-full border border-[#b8a88f] bg-[#fff8eb] px-4 py-2 text-sm font-medium text-[#30271e] shadow-lg">
          <span aria-hidden="true">☺</span> 
        </button>
        {reactionMenu && <div className="mt-2 w-full overflow-y-auto rounded-2xl border border-[#d3bea0] bg-[#fff8eb]/95 p-3 text-[#30271e] shadow-xl backdrop-blur">
          {!network.reactionSupport && <p role="alert" className="mb-2 rounded-lg bg-red-100 p-2 text-xs text-red-800">Old multiplayer server detected. Replace the backend file, restart it and rejoin.</p>}
          {rigStatus && !rigStatus.arms && <p role="alert" className="mb-2 rounded-lg bg-amber-100 p-2 text-xs text-amber-900">Avatar rig: {rigStatus.count} matched joints. This model needs the VRoid arm bones for full gestures.</p>}
          {busy && !network.ownReaction && !network.waiting && <p className="mb-2 text-xs text-[#756655]">Stand up for most reactions. On the cinema sofa, choose Hold hands on sofa.</p>}
          <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wider text-[#88745e]">Solo gestures</p>
          <div className="grid grid-cols-2 gap-1.5">
            {REACTIONS.filter(r=>!r[3]).map(([kind,label,icon])=><button key={kind} disabled={busy||!!network.invite}
              onClick={()=>{keys.current.clear();resetJoystick(joystick);if(network.requestReaction(kind))setReactionMenu(false);}}
              className="flex items-center gap-2 rounded-lg border border-[#e1d4c0] bg-white/70 p-2 text-left text-sm hover:bg-[#eadcc6] disabled:opacity-40"><span className="w-5 text-center" aria-hidden="true">{icon}</span>{label}</button>)}
          </div>
          <p className="mt-3 border-t border-[#e2d3bf] px-1 pt-3 pb-2 text-xs font-semibold uppercase tracking-wider text-[#88745e]">Together</p>
          <label className="block px-1 text-xs text-[#756655]">Choose visitor
            <select value={selectedTarget?.id ?? ""} onChange={e=>setTargetId(e.target.value)} className="mt-1 w-full rounded-lg border border-[#cbb79c] bg-white p-2 text-sm">
              {!selectedTarget && <option value="">Waiting for another visitor</option>}
              {targetVisitors.map(p=><option key={p.id} value={p.id}>{p.look.name.trim() || (p.look.person==="shahid"?"Shahid":"Rooza")}</option>)}
            </select>
          </label>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {REACTIONS.filter(r=>r[3]).map(([kind,label,icon])=><button key={kind} disabled={(kind==="watchHands" ? loungeState!=="seated"||zone!=="museum"||network.waiting||!!network.ownReaction : busy)||!selectedTarget||!!network.invite}
              onClick={()=>{keys.current.clear();resetJoystick(joystick);if(network.requestReaction(kind,selectedTarget?.id))setReactionMenu(false);}}
              className="flex items-center gap-2 rounded-lg border border-[#e1d4c0] bg-white/70 p-2 text-left text-sm hover:bg-[#eadcc6] disabled:opacity-40"><span className="w-5 text-center" aria-hidden="true">{icon}</span>{label}</button>)}
          </div>
          <p className="px-1 pt-2 text-xs text-[#756655]">Walk near a visitor to invite them.</p>
        </div>}
        {/* {network.reactionStatus && <div role="status" className="mt-2 max-w-full rounded-xl bg-[#fff8eb] px-3 py-2 text-right text-xs text-[#30271e] shadow-lg">{network.reactionStatus}</div>} */}
        {network.ownReaction && <button type="button" onClick={()=>{keys.current.clear();resetJoystick(joystick);network.send({type:"cancelReaction"});}} disabled={network.ownReaction.kind==="carry"&&network.ownReaction.endAt!==null}
          className="mt-2 rounded-full bg-[#30271e] px-4 py-2 text-xs text-white shadow-lg disabled:opacity-60">{network.ownReaction.kind==="carry"&&network.ownReaction.endAt!==null?"Putting down…":"Stop "+reactionLabel(network.ownReaction.kind)}</button>}
      </div>
      {network.invite && <div className="absolute inset-0 z-40 grid place-items-center bg-black/25 p-5" role="dialog" aria-modal="true" aria-label="Reaction invitation">
        <div className="w-full max-w-sm rounded-3xl border border-[#ddc9ac] bg-[#fff8eb] p-6 text-center text-[#30271e] shadow-2xl">
          <div className="text-4xl">{network.invite.kind==="propose"?"💍":"♡"}</div>
          <h2 className="mt-3 text-2xl font-serif">{network.invite.kind==="propose"?MUSEUM_STORY.proposalTitle:reactionLabel(network.invite.kind)}</h2>
          <p className="mt-2 text-sm">{network.invite.fromName} {network.invite.kind==="propose"?"is proposing to you.":"invites you to share this reaction."}</p>
          {network.invite.kind==="propose"&&<p className="mt-3 font-serif text-lg italic">{MUSEUM_STORY.proposalMessage}</p>}
          <div className="mt-5 flex gap-2">
            <button className="flex-1 rounded-full border border-[#cbb79c] px-3 py-2.5 text-sm" onClick={()=>network.send({type:"inviteReply",id:network.invite?.id,accept:false})}>Not now</button>
            <button className="flex-1 rounded-full bg-[#795744] px-3 py-2.5 text-sm text-white" onClick={()=>network.send({type:"inviteReply",id:network.invite?.id,accept:true})}>{network.invite.kind==="propose"?"Yes":"Accept"}</button>
          </div>
        </div>
      </div>}
      {network.notice && (
        <div className="absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-full bg-[#30271e]/90 px-4 py-2 text-sm text-white">
          {network.notice}
        </div>
      )}

      {/* Sofa interaction: E on desktop, tap the button on mobile. */}
      {!selectedPhoto && !network.ownReaction && (loungeState === "seated" || (loungeState === "near" && !near)) && (
        <div className={touchControls?interactionPlacement:"absolute bottom-28 left-1/2 z-20 -translate-x-1/2"}>
          <button
            type="button"
            onClick={() => { interaction.current += 1; }}
            className="flex items-center gap-3 whitespace-nowrap rounded-full border border-white/20 bg-[#30271e]/90 px-4 py-3 text-sm text-white shadow-lg backdrop-blur"
          >
            <span className="grid h-7 w-7 place-items-center rounded-md bg-white/15 font-semibold">E</span>
            {loungeState === "seated" ? "Stand up" : zone==="garden"?"Sit on the swing":"Sit and watch TV"}
          </button>
        </div>
      )}

      {/* Desktop keyboard hint; hide it if the device has a touchscreen. */}
     

      {/* The separate touch surface leaves the 3D canvas free for a
          second finger to orbit the camera while the joystick is held. */}
      {touchControls&&movementEnabled&&<TouchJoystick input={joystick}/>}

      {memory&&<div className="absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-[#211a19]/80 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label={memory.letter?"Love letter":"Memory"}>
        <div className="relative w-full max-w-lg rounded-2xl border border-[#d9c3a1] bg-[#fff6e5] p-6 text-[#382b24] shadow-2xl" style={{animation:"museumUnfold .5s ease-out"}}>
          <style>{'@keyframes museumUnfold{from{opacity:0;transform:translateY(20px) scaleY(.7)}to{opacity:1;transform:translateY(0) scaleY(1)}} @keyframes museumFlap{from{transform:rotateX(0deg)}to{transform:rotateX(175deg)}}'}</style>
          <button className="absolute right-3 top-2 z-10 rounded-full bg-[#fff6e5] p-2 text-lg" onClick={()=>setMemory(null)} aria-label="Close">×</button>
          {!memory.letter&&<img src={MUSEUM_STORY.memories[memory.index].photo} alt="Our memory" className="mb-4 max-h-[43vh] w-full rounded-xl object-contain"/>}
          {memory.letter&&<div className="relative mx-auto mb-5 h-16 w-28 rounded border border-[#d4b896] bg-[#e8cfac] shadow" style={{perspective:300}}>
           <div className="absolute inset-x-0 top-0 h-0 border-x-[54px] border-t-[37px] border-x-transparent border-t-[#c7a982]" style={{transformOrigin:"top",animation:"museumFlap .7s ease-out both"}}/>
           <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-[#9c5266] px-1.5 py-0.5 text-xs text-white">♥</span>
          </div>}
          <h2 className="font-serif text-3xl">{MUSEUM_STORY.memories[memory.index].title}</h2>
          <p className="text-xs text-[#8a7562]">{MUSEUM_STORY.memories[memory.index].date}</p>
          <p className="mt-4 font-serif text-xl leading-relaxed">{memory.letter?MUSEUM_STORY.memories[memory.index].letter:MUSEUM_STORY.memories[memory.index].message}</p>
          <button className="mt-5 rounded-full bg-[#865965] px-4 py-2 text-sm text-white" onClick={()=>setMemory(null)}>Continue exploring</button>
        </div>
      </div>}
      {/* Full-size photograph viewer */}
      {selectedPhoto && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-8 backdrop-blur-md"
          onClick={() => setSelectedPhoto(null)}
        >
          <button
            aria-label="Close photo"
            onClick={() => setSelectedPhoto(null)}
            className="absolute right-6 top-6 text-3xl text-white"
          >
            ×
          </button>

          <img
            src={selectedPhoto}
            alt="Our memory"
            className="max-h-[85dvh] max-w-full rounded-lg border-8 border-white object-contain shadow-2xl"
          />
        </div>
      )}

    </div>
  );
}