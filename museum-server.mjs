// Run this separately from Next.js: node museum-server.mjs
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
const { WebSocket, WebSocketServer } = createRequire(import.meta.url)("ws");

const PORT = Number(process.env.PORT || 3001);
const MAX_PLAYERS = 4;
const REACTION_PROTOCOL = 4;
const SPAWN_X = [0, -1.35, 1.35, 2.7];
const SEAT_X = [7.61, 8.55, 9.49];
const ORIGINS = (process.env.MUSEUM_ORIGINS || "")
  .split(",").map(s => s.trim()).filter(Boolean);

const server = createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ service: "Museum multiplayer", online: members.size, max: MAX_PLAYERS, reactionProtocol: REACTION_PROTOCOL, reactionsEnabled: true }));
});

const wss = new WebSocketServer({ server, maxPayload: 16384 });
const members = new Map(); // socket -> admitted visitor, in join order
let roomId = null;
const memories = new Set();
let unlocked = false;
let cinema = {playing:false, offset:0, startedAt:0};
let celebration = null;
// Shared timeline for the two-seat rooftop swing. No extra pose traffic:
// every visitor renders the same angle using server time.
const SWING_FADE_MS=1600;
let swingMotion={startedAt:0,stoppedAt:0};
function updateSwingMotion(now){
 const seated=[...members.values()].filter(p=>
   (p.seat===3||p.seat===4)&&p.pose.sit>=.96&&
   Math.abs(p.pose.x+5.6)<1.45&&Math.abs(p.pose.z-34)<.9
 );
 const both=seated.some(p=>p.seat===3)&&seated.some(p=>p.seat===4);
 if(both){
   // Wait for the previous gentle stop before restarting.
   if(!swingMotion.startedAt||(swingMotion.stoppedAt&&now>=swingMotion.stoppedAt+SWING_FADE_MS)){
     swingMotion={startedAt:now+180,stoppedAt:0};
   }
 }else if(swingMotion.startedAt&&!swingMotion.stoppedAt){
   swingMotion=now<swingMotion.startedAt?{startedAt:0,stoppedAt:0}:{...swingMotion,stoppedAt:now};
 }else if(swingMotion.stoppedAt&&now>=swingMotion.stoppedAt+SWING_FADE_MS){
   swingMotion={startedAt:0,stoppedAt:0};
 }
}

const PAUSE = () => {
 if(cinema.playing)cinema={playing:false,offset:cinema.offset+Math.max(0,Date.now()-cinema.startedAt)/1000,startedAt:0};
};
const story = () => ({memories:[...memories], unlocked, cinema, celebration});
const sendStory = () => broadcast({type:"story",story:story(),serverNow:Date.now()});
const zone = (x,z) => z>20 && Math.abs(x)<10 ? "garden" : x>22 && Math.abs(z)<10 ? "proposal" : "museum";
const memoriesAt = [[-10.6,-6.5],[10.6,-6.5],[-6.5,-10.6],[6.5,-10.6],[-10.6,6.5]];
// Each interaction is bound to its physical location, not just a chapter index.
const accessPoints = new Map();
memoriesAt.forEach(([x,z],index)=>{
 accessPoints.set("memory-"+index,{x,z,index,letter:false});
 accessPoints.set("letter-"+index,{x:x+(Math.abs(x)>10?0:1.8),z:z+(Math.abs(x)>10?1.8:0),index,letter:true});
});
const photoSlots=[
 [-11.82,-6.5,Math.PI/2],[11.82,-6.5,-Math.PI/2],
 [-6.5,-11.82,0],[6.5,-11.82,0],
 [-11.82,6.5,Math.PI/2],[11.82,4.7,-Math.PI/2],
 [-6.5,11.82,Math.PI],[6.5,11.82,Math.PI],
 [-3.35,-4.79,0],[3.35,-4.79,0],
 [-4.79,3.35,Math.PI/2],[4.79,3.35,-Math.PI/2],
];
photoSlots.forEach(([x,z,rotation],i)=>accessPoints.set("photo-"+i,{
 x:x+.65*Math.sin(rotation),z:z+.65*Math.cos(rotation),index:i%5,letter:false
}));
const interactionWalls=[
 [-12,0,.24,24.24],[12,0,.24,24.24],[0,-12,24.24,.24],[0,12,24.24,.24],
 ...[-1,1].flatMap(side=>[-3.35,3.35].flatMap(offset=>[
   [offset,side*5,3.5,.30],[side*5,offset,.30,3.5]
 ])),
 [8.55,-.62,6.6,.22],[8.55,6.8,6.6,.22],[0,-10.725,3.30,2.33]
];
function segmentHitsWall(x,z,tx,tz,[cx,cz,w,d]){
 let enter=0,exit=1;
 for(const [origin,delta,min,max] of [[x,tx-x,cx-w/2,cx+w/2],[z,tz-z,cz-d/2,cz+d/2]]){
  if(Math.abs(delta)<1e-8){if(origin<min||origin>max)return false;continue;}
  const a=(min-origin)/delta,b=(max-origin)/delta;
  enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
  if(enter>exit)return false;
 }
 return exit>1e-5&&enter<1-1e-5;
}
function canAccess(pose,x,z){
 const area=zone(pose.x,pose.z);
 // Tiny allowance for the 15 Hz pose stream; the UI uses exactly 1.8.
 if(area!==zone(x,z)||Math.hypot(pose.x-x,pose.z-z)>1.95)return false;
 const walls=area==="museum"?interactionWalls:area==="garden"?[[0,40.095,3.30,1.29],[0,23.90,3.30,1.28]]:[[32,6.57,3.30,.46]];
 return !walls.some(w=>segmentHitsWall(pose.x,pose.z,x,z,w));
}
const portals = {
 museum:{garden:[0,-9.1]},
 garden:{museum:[0,39],proposal:[0,25]},
 proposal:{garden:[32,5.9]}
};
const destinations={museum:[0,-8],garden:[0,37.6],proposal:[32,4.5]};
function travel(ws,player,destination){
 const from=zone(player.pose.x,player.pose.z), portal=portals[from]?.[destination];
 if(!portal||!canAccess(player.pose,portal[0],portal[1])||player.seat!==null||active.has(player.id)){
  telling(player.id,"Stand near the door and finish your current action first.");return;
 }
 if(destination==="proposal"&&!unlocked){telling(player.id,"Discover all five memory chapters to unlock the final room.");return;}
 for(const invite of [...invites.values()])if(invite.from===player.id||invite.to===player.id)closeInvite(invite,"Invitation cancelled.");
 const base=destinations[destination];
 player.pose={...player.pose,x:base[0]+SPAWN_X[player.slot]*.65,z:base[1],yaw:Math.PI,walk:0,sit:0};
 player.travelUntil=Date.now()+600;
 send(ws,{type:"travel",pose:player.pose,zone:destination});
 broadcast(roster());
}
function handleStory(ws,player,msg){
 if(msg.type==="travel"){travel(ws,player,msg.zone);return;}
 if(msg.type==="memory"){
  const i=msg.index;
  const point=accessPoints.get(msg.pointId);
  if(!point||i!==point.index||zone(player.pose.x,player.pose.z)!=="museum"||
     player.seat!==null||active.has(player.id)||!canAccess(player.pose,point.x,point.z)){
    telling(player.id,"Walk closer to the photo or letter to open it.");
    return;
  }
  memories.add(i); if(memories.size===5)unlocked=true;
  send(ws,{type:"memoryOpened",index:i,letter:point.letter,pointId:msg.pointId});
  sendStory(); return;
 }
 if(msg.type==="cinema"){
  if(player.seat===null||player.seat>=3){telling(player.id,"Sit on the cinema sofa first.");return;}
  if(msg.action==="play"&&!cinema.playing)cinema={...cinema,playing:true,startedAt:Date.now()+250};
  if(msg.action==="pause")PAUSE();
  if(msg.action==="restart")cinema={playing:true,offset:0,startedAt:Date.now()+250};
  sendStory();
 }
}
const SOLO = new Map(Object.entries({
  wave: 3500, nice: 2600, agree: 2400, celebrate: 3800,
  blowKiss: 3200, dance: 6500, surprised: 2800, flower: 5000,
}));
const PAIRED = new Map(Object.entries({
  propose: 7500, holdHands: 10500, kiss: 4500, carry: null, hug: 6500, slowDance: 19000, foreheadKiss: 5200, piggyback: 8500, giveRose: 6500, selfie: 9000, walkHands: 120000, watchHands: 18000, heart: 5400,
}));
const active = new Map(); // visitor ID -> shared reaction
const invites = new Map(); // invite ID -> invitation
const socketFor = id => [...members.keys()].find(ws => members.get(ws)?.id === id);
const playerFor = id => { const ws = socketFor(id); return ws ? members.get(ws) : null; };
const displayName = p => p.look.name || (p.look.person === "shahid" ? "Shahid" : "Rooza");
const telling = (id, message) => { const ws = socketFor(id); if (ws) send(ws, {type:"notice",message}); };
const available = p => !!p && p.seat === null && p.pose.sit < .05 && !active.has(p.id);
const actionList = () => [...new Map([...active.values()].map(a=>[a.id,a])).values()];

// Mirrors the hall's floor plan, so partnered staging cannot snap players
// through a partition, exhibit, sofa, television, or exterior wall.
const obstacles = [
  ...[-1,1].flatMap(side=>[-3.35,3.35].flatMap(offset=>[
    [offset,side*5,3.5,.30],[side*5,offset,.30,3.5]
  ])),
  [0,.35,1.3,1.3],[-2.65,-2.55,1.3,1.3],[2.65,-2.55,1.3,1.3],
  [8.55,4.9,3.2,1.1],[8.55,.55,3.15,.58],[8.55,-.62,6.6,.22],[8.55,6.8,6.6,.22],[0,-10.725,3.30,2.33]
];
function hitBox(x,z,[cx,cz,w,d]){
 const dx=x-Math.max(cx-w/2,Math.min(x,cx+w/2));
 const dz=z-Math.max(cz-d/2,Math.min(z,cz+d/2));
 return dx*dx+dz*dz<.39*.39;
}
function clearAt(x,z) {
  const area=zone(x,z);
  if(area==="garden")return Math.abs(x)<8.55&&Math.abs(z-32)<8.55&&!(Math.abs(x+5.6)<1.65&&Math.abs(z-34)<.65)&&![[0,40.095,3.30,1.29],[0,23.90,3.30,1.28]].some(w=>hitBox(x,z,w));
  if(area==="proposal")return Math.abs(x-32)<6.55&&Math.abs(z)<6.55&&!hitBox(x,z,[32,6.57,3.30,.46]);
  if(Math.abs(x)>11.48||Math.abs(z)>11.48)return false;
  return obstacles.every(([cx,cz,w,d])=>{
    const dx=x-Math.max(cx-w/2,Math.min(x,cx+w/2));
    const dz=z-Math.max(cz-d/2,Math.min(z,cz+d/2));
    return dx*dx+dz*dz>=.39*.39;
  });
}
function handleVoiceSignal(ws, player, msg) {
  const targetId = msg.targetId;

  if (typeof targetId !== "string" || targetId === player.id) return;

  const targetSocket = socketFor(targetId);
  if (!targetSocket || targetSocket.readyState !== WebSocket.OPEN) return;

  const signal = msg.signal;
  if (!signal || typeof signal !== "object") return;

  // Only allow WebRTC signalling messages.
  if (!["offer", "answer", "ice"].includes(signal.type)) return;

  send(targetSocket, {
    type: "voiceSignal",
    fromId: player.id,
    signal,
  });
}
function clearPath(from,to) {
  for(let i=0;i<=8;i++){
    const t=i/8;
    if(!clearAt(from.x+(to.x-from.x)*t,from.z+(to.z-from.z)*t))return false;
  }
  return true;
}
const CARRY_DROP_DISTANCE=.58;
function carryFollow(pose){
 return {...pose,x:pose.x+Math.sin(pose.yaw)*CARRY_DROP_DISTANCE,
  z:pose.z+Math.cos(pose.yaw)*CARRY_DROP_DISTANCE,walk:0,sit:0};
}
function carryClear(x,z,yaw){
 // A cradle spans both sides of the actor. Keep the carrier, the person
 // being carried, and the drop spot away from walls and displays.
 const sn=Math.sin(yaw),cs=Math.cos(yaw);
 return [[0,0],[0,CARRY_DROP_DISTANCE],[-.65,.32],[.65,.32]].every(([side,forward])=>
  clearAt(x+cs*side+sn*forward,z-sn*side+cs*forward));
}
function carryPathClear(from,to){
 const turn=Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw));
 const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.10),Math.ceil(Math.abs(turn)/.16));
 for(let i=1;i<=steps;i++){
  const t=i/steps;
  if(!carryClear(from.x+(to.x-from.x)*t,from.z+(to.z-from.z)*t,from.yaw+turn*t))return false;
 }
 return true;
}
function pairPlacement(kind,a,b) {
  if(zone(a.pose.x,a.pose.z)!==zone(b.pose.x,b.pose.z))return null;
  if(kind==="watchHands"){
    if(a.seat===null||b.seat===null||a.seat>=3||b.seat>=3||Math.abs(a.seat-b.seat)!==1||a.pose.sit<.9||b.pose.sit<.9)return null;
    return {[a.id]:{x:a.pose.x,z:a.pose.z,yaw:Math.PI},[b.id]:{x:b.pose.x,z:b.pose.z,yaw:Math.PI}};
  }
  let dx=b.pose.x-a.pose.x, dz=b.pose.z-a.pose.z;
  const distance=Math.hypot(dx,dz);
  if(distance>2.8)return null;
  if(distance<.05){dx=Math.sin(a.pose.yaw);dz=Math.cos(a.pose.yaw);}
  else {dx/=distance;dz/=distance;}
  const x=(a.pose.x+b.pose.x)/2,z=(a.pose.z+b.pose.z)/2;
  const half=kind==="propose" ? .65 : ["holdHands","walkHands","selfie","heart"].includes(kind) ? .44 : kind==="carry" ? .29 : kind==="piggyback" ? .22 : kind==="giveRose" ? .52 : kind==="slowDance" ? .36 : .27;
  let yaw=Math.atan2(dx,dz), otherYaw=yaw+Math.PI;
  if(["holdHands","walkHands","selfie","heart"].includes(kind)){yaw=Math.atan2(-dz,dx);otherYaw=yaw;}
  if(kind==="carry")otherYaw=yaw;
  if(kind==="piggyback"){yaw+=Math.PI;otherYaw=yaw;}
  const aa={x:x-dx*half,z:z-dz*half,yaw};
  const bb={x:x+dx*half,z:z+dz*half,yaw:otherYaw};
  if(!clearPath(a.pose,aa)||!clearPath(b.pose,bb)||(kind==="carry"&&!carryClear(aa.x,aa.z,aa.yaw)))return null;
  return {[a.id]:aa,[b.id]:bb};
}
function startReaction(kind, actorId, targetId, placements, duration, pending=false) {
  const startAt=Date.now()+(pending&&kind==="propose"?850:180);
  const reaction={id:randomUUID(),kind,actorId,targetId:targetId||null,
    placements:placements||{},startAt,endAt:kind==="carry"?null:startAt+duration,pending};
  active.set(actorId,reaction);
  if(targetId)active.set(targetId,reaction);
  if(kind==="walkHands"||kind==="carry") for(const id of [actorId,targetId]){
    const p=playerFor(id);if(p&&placements[id])Object.assign(p.pose,placements[id],{walk:0,sit:0});
  }
  broadcast({type:"reaction",reaction,serverNow:Date.now()});
  return reaction;
}
function releaseCarry(reaction){
 if(!reaction||reaction.kind!=="carry"||reaction.endAt!==null)return;
 const actor=playerFor(reaction.actorId),partner=playerFor(reaction.targetId);
 if(!actor||!partner){stopReaction(reaction);return;}
 actor.pose={...actor.pose,walk:0,sit:0};
 partner.pose=carryFollow(actor.pose);
 reaction.placements[actor.id]={x:actor.pose.x,z:actor.pose.z,yaw:actor.pose.yaw};
 reaction.placements[partner.id]={x:partner.pose.x,z:partner.pose.z,yaw:partner.pose.yaw};
 reaction.endAt=Date.now()+650;
 broadcast({type:"reaction",reaction,serverNow:Date.now()});
}
function stopReaction(reaction) {
  if(!reaction)return;
  const ids=[reaction.actorId,...(reaction.targetId?[reaction.targetId]:[])];
  for(const id of ids)if(active.get(id)?.id===reaction.id){
    active.delete(id);
    if(reaction.kind==="carry"){
      const p=playerFor(id);
      if(p)p.pose={...p.pose,walk:0,sit:0};
    }
  }
  broadcast({type:"reactionEnd",id:reaction.id,players:ids});
}
function closeInvite(invite,reason) {
  if(!invites.delete(invite.id))return;
  const targetSocket=socketFor(invite.to);
  if(targetSocket)send(targetSocket,{type:"inviteClosed",id:invite.id});
  if(invite.pendingReaction && active.get(invite.from)?.id===invite.pendingReaction)
    stopReaction(active.get(invite.from));
  if(reason)telling(invite.from,reason);
}
function handleReaction(ws,player,msg) {
  if(msg.type==="cancelReaction"){
    for(const invite of [...invites.values()])if(invite.from===player.id||invite.to===player.id)closeInvite(invite,"Invitation cancelled.");
    const current=active.get(player.id);
    if(current?.kind==="carry")releaseCarry(current);
    else stopReaction(current);
    return;
  }
  if(msg.type==="react"){
    const kind=msg.kind;
    console.log("[Museum reaction]", String(kind), "from", player.id);
    const seatedPair=kind==="watchHands";
    if((seatedPair ? player.seat===null||player.seat>=3||player.pose.sit<.9||active.has(player.id) : !available(player))||[...invites.values()].some(i=>i.from===player.id||i.to===player.id)){
      telling(player.id,"Finish your current action or stand up first.");return;
    }
    if(SOLO.has(kind)){startReaction(kind,player.id,null,{},SOLO.get(kind));return;}
    if(!PAIRED.has(kind)){telling(player.id,"Unknown reaction: "+String(kind));return;}
    const target=playerFor(msg.targetId);
    if(!target||target===player||(seatedPair ? target.seat===null||target.seat>=3||target.pose.sit<.9||active.has(target.id) : !available(target))||
      [...invites.values()].some(i=>i.from===target.id||i.to===target.id)){
      telling(player.id,"That visitor is not available right now.");return;
    }
    if(Math.hypot(player.pose.x-target.pose.x,player.pose.z-target.pose.z)>2.8){
      telling(player.id,"Walk closer to the visitor first.");return;
    }
    const placement=pairPlacement(kind,player,target);
    if(!placement){telling(player.id,"Move into an open area together first.");return;}
    const invite={id:randomUUID(),kind,from:player.id,to:target.id,fromName:displayName(player),expiresAt:Date.now()+20000,pendingReaction:null};
    // The proposer can show the ring while waiting for an answer.
    if(kind==="propose"){
      const yaw=Math.atan2(target.pose.x-player.pose.x,target.pose.z-player.pose.z);
      const stop={x:target.pose.x-Math.sin(yaw)*1.15,z:target.pose.z-Math.cos(yaw)*1.15,yaw};
      if(!clearPath(player.pose,stop)){stop.x=player.pose.x;stop.z=player.pose.z;}
      invite.pendingReaction=startReaction(kind,player.id,null,{[player.id]:stop},20000,true).id;
    }
    invites.set(invite.id,invite);
    send(socketFor(target.id),{type:"invite",invite:{id:invite.id,kind,fromId:player.id,fromName:invite.fromName,expiresAt:invite.expiresAt}});
    telling(player.id,"Waiting for "+displayName(target)+" to answer.");
    return;
  }
  if(msg.type==="inviteReply"){
    const invite=invites.get(msg.id);
    if(!invite||invite.to!==player.id)return;
    if(msg.accept!==true){closeInvite(invite,displayName(player)+" declined the invitation.");return;}
    const actor=playerFor(invite.from);
    if(!actor||invite.expiresAt<Date.now()||(invite.kind!=="watchHands"&&(actor.seat!==null||player.seat!==null))||active.has(player.id)||
      (active.has(actor.id)&&active.get(actor.id).id!==invite.pendingReaction)){
      closeInvite(invite,"That invitation is no longer available.");return;
    }
    const placements=pairPlacement(invite.kind,actor,player);
    if(!placements){closeInvite(invite,"Move closer together in an open area and try again.");return;}
    closeInvite(invite,null);
    startReaction(invite.kind,actor.id,player.id,placements,PAIRED.get(invite.kind));
    if(invite.kind==="propose"){
      celebration={id:randomUUID(),startedAt:Date.now(),actorId:actor.id,targetId:player.id,x:(actor.pose.x+player.pose.x)/2,z:(actor.pose.z+player.pose.z)/2};
      sendStory();
      telling(actor.id,displayName(player)+" said yes!");
      telling(player.id,"You said yes!");
    }
  }
}


function send(ws, message) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function broadcast(message) {
  const encoded = JSON.stringify(message);
  for (const ws of members.keys()) {
    // Don't build up a queue on a stalled connection.
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 262144) {
      ws.send(encoded);
    }
  }
}

const hostId = () => members.values().next().value?.id ?? null;
const publicPlayer = p => ({ id: p.id, slot: p.slot, look: p.look, pose: p.pose });
const roster = () => ({
  type: "roster", roomId, hostId: hostId(),
  players: [...members.values()].map(publicPlayer),
  reactions: actionList(), serverNow: Date.now(), reactionProtocol: REACTION_PROTOCOL, story:story(), swing:swingMotion,
});

function cleanLook(source) {
  if (!source || typeof source !== "object" ||
      !["shahid", "rooza"].includes(source.person)) return null;
  const look = {
    person: source.person,
    height: ["short","average","tall"].includes(source.height) ? source.height : "average",
    name: typeof source.name === "string" ? source.name.trim().slice(0, 30) : "",
  };
  for (const key of ["skin","hairStyle","hairColor","eyes","brows","top","vest","trousers","shoes"]) {
    look[key] = typeof source[key] === "string" ? source[key].slice(0, 64) : "original";
  }
  return look;
}
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function cleanPose(p, seat) {
  if (!p || !["x","z","yaw","phase","walk","sit"].every(k =>
    typeof p[k] === "number" && Number.isFinite(p[k]))) return null;
  return {
    x: clamp(p.x, -11.52, 39),
    z: clamp(p.z, -11.52, 41),
    yaw: Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)),
    phase: ((p.phase % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI),
    walk: clamp(p.walk, 0, 1),
    sit: seat === null ? 0 : clamp(p.sit, 0, 1),
  };
}

wss.on("connection", (ws, request) => {
  if (ORIGINS.length && !ORIGINS.includes(request.headers.origin)) {
    ws.close(1008, "Origin not allowed");
    return;
  }
  ws.alive = true;
  const deadline = setTimeout(() => {
    if (!members.has(ws)) ws.close(1008, "Join timeout");
  }, 10000);
  ws.on("pong", () => { ws.alive = true; });
  ws.on("error", () => {});

  ws.on("message", raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg !== "object") return;
    let player = members.get(ws);

    if (!player) {
      if (msg.type !== "join") return;
      const look = cleanLook(msg.look);
      if (!look) { send(ws, { type: "rejected", message: "Invalid character." }); ws.close(1008); return; }

      // This is synchronous and server-enforced: exactly four admitted clients.
      if (members.size >= MAX_PLAYERS) {
        send(ws, { type: "full" });
        ws.close(4004, "Museum full");
        return;
      }

      clearTimeout(deadline);
      if (!members.size) {roomId = randomUUID(); memories.clear(); unlocked=false; cinema={playing:false,offset:0,startedAt:0}; celebration=null; swingMotion={startedAt:0,stoppedAt:0};}
      const occupiedSlots = new Set([...members.values()].map(p => p.slot));
      const slot = SPAWN_X.findIndex((_, i) => !occupiedSlots.has(i));
      player = {
        id: randomUUID(), slot, look, seat: null, lastPose: 0,
        pose: { x: SPAWN_X[slot], z: 7.25, yaw: Math.PI, phase: 0, walk: 0, sit: 0 },
      };
      members.set(ws, player);
      send(ws, { ...roster(), type: "welcome", id: player.id, slot: player.slot });
      broadcast(roster());
      return;
    }
        // WebRTC voice signalling between museum visitors
        if (msg.type === "voiceSignal") {
          const targetId = msg.targetId;
          const signal = msg.signal;
    
          if (
            typeof targetId !== "string" ||
            targetId === player.id ||
            !signal ||
            typeof signal !== "object" ||
            !["offer", "answer", "ice-candidate"].includes(signal.type)
          ) return;
    
          const targetSocket = socketFor(targetId);
          if (!targetSocket || targetSocket === ws) return;
    
          send(targetSocket, {
            type: "voiceSignal",
            from: player.id,
            signal,
          });
          return;
        }

    if (msg.type === "pose") {
      const now = Date.now();
      if (now - player.lastPose < 15 || now<(player.travelUntil||0)) return; // reject excessive updates
      const pose = cleanPose(msg.pose, player.seat);
      if (pose) {
        const action = active.get(player.id);
        if(zone(pose.x,pose.z)!==zone(player.pose.x,player.pose.z))return;
        if(action?.kind==="carry"){
          if(player.id!==action.actorId||action.endAt!==null||now<action.startAt+700)return;
          const partner=playerFor(action.targetId);
          if(!partner){stopReaction(action);return;}
          const follow=carryFollow(pose);
          if(Math.hypot(pose.x-player.pose.x,pose.z-player.pose.z)>.8||
             !carryPathClear(player.pose,pose)||!carryClear(pose.x,pose.z,pose.yaw)||
             zone(follow.x,follow.z)!==zone(pose.x,pose.z)){
            send(ws,{type:"carryCorrection",pose:player.pose});
            return;
          }
          pose.sit=0;player.pose=pose;player.lastPose=now;partner.pose=follow;
          action.placements[player.id]={x:pose.x,z:pose.z,yaw:pose.yaw};
          action.placements[partner.id]={x:follow.x,z:follow.z,yaw:follow.yaw};
          return;
        }
        if(action?.kind==="walkHands"){
          if(player.id!==action.actorId)return;
          // A leading visitor may walk; their partner follows on the +X side.
          const partner=playerFor(action.targetId);
          const follow={...pose,x:pose.x+.88*Math.cos(pose.yaw),z:pose.z-.88*Math.sin(pose.yaw)};
          if(!partner||!clearAt(pose.x,pose.z)||!clearAt(follow.x,follow.z)||
            Math.hypot(pose.x-player.pose.x,pose.z-player.pose.z)>.8)return;
          player.pose=pose;player.lastPose=now;partner.pose=follow;
          Object.assign(action.placements,{[player.id]:{x:pose.x,z:pose.z,yaw:pose.yaw},[partner.id]:{x:follow.x,z:follow.z,yaw:follow.yaw}});
          return;
        }
        if (action) {
          // Keep partner staging authoritative while a reaction plays.
          const placement = action.placements[player.id];
          if (placement) Object.assign(pose, placement);
          else Object.assign(pose, {x:player.pose.x,z:player.pose.z,yaw:player.pose.yaw});
          pose.walk = 0;
          pose.sit = action.kind==="watchHands" ? 1 : 0;
        }
        player.pose = pose; player.lastPose = now;
      }
    } else if (["travel","memory","cinema"].includes(msg.type)) {
      handleStory(ws,player,msg);
    } else if (["react", "inviteReply", "cancelReaction"].includes(msg.type)) {
      handleReaction(ws, player, msg);
    } else if (msg.type === "voiceSignal") {
      handleVoiceSignal(ws, player, msg);
    } else if (msg.type === "reserveSeat") {
      if(active.has(player.id)||[...invites.values()].some(i=>i.from===player.id||i.to===player.id)){
        send(ws,{type:"seatResult",seat:null,reason:"Finish your reaction first."});return;
      }
      // The last synced position must be near the front of the sofa.
      const { x, z } = player.pose;
      const swing=zone(x,z)==="garden" && Math.abs(x+5.6)<1.6 && z>=31.9 && z<=33.2;
      if (!swing && (Math.abs(x - 8.55) > 1.75 || z < 2.45 || z > 4.5)) {
        send(ws, { type: "seatResult", seat: null, reason: "Move closer to the front of the sofa." });
        return;
      }
      if (player.seat !== null) {
        send(ws, { type: "seatResult", seat: player.seat });
        return;
      }
      const used = new Set([...members.values()].map(p => p.seat).filter(v => v !== null));
      const choices=swing?[3,4]:[0,1,2];
      const X=i=>i>=3?-5.6+(i===3?-.55:.55):SEAT_X[i];
      const free=choices.filter(i=>!used.has(i)).sort((a,b)=>Math.abs(X(a)-x)-Math.abs(X(b)-x));
      if (!free.length) {
        send(ws, { type: "seatResult", seat: null, reason: swing?"Both swing seats are occupied.":"All three sofa seats are occupied." });
        return;
      }
      player.seat = free[0];
      send(ws, { type: "seatResult", seat: player.seat });
      if(player.seat<3&&!cinema.playing){cinema={...cinema,playing:true,startedAt:Date.now()+800};sendStory();}
    } else if (msg.type === "releaseSeat") {
      player.seat = null;
      player.pose.sit = 0;
      if(![...members.values()].some(p=>p.seat!==null&&p.seat<3)){PAUSE();sendStory();}
    }
  });

  ws.on("close", () => {
    clearTimeout(deadline);
    const departing=members.get(ws);
    if (!members.delete(ws)) return;
    if(departing){
      for(const invite of [...invites.values()])if(invite.from===departing.id||invite.to===departing.id)closeInvite(invite,"The other visitor left.");
      stopReaction(active.get(departing.id));
    }
    if(![...members.values()].some(p=>p.seat!==null&&p.seat<3)){PAUSE();sendStory();}
    if (!members.size) roomId = null;
    else broadcast(roster()); // next earliest visitor becomes host
  });
});

// Only compact movement data is sent at 15 updates/second.
// The clients interpolate it between frames.
const tick = setInterval(() => {
  const now=Date.now();
  for(const invite of [...invites.values()])if(invite.expiresAt<=now)closeInvite(invite,"The invitation expired.");
  for(const reaction of actionList()){
    if(reaction.endAt!==null&&reaction.endAt<=now){stopReaction(reaction);continue;}
    if(reaction.kind==="propose"&&!reaction.pending&&!reaction.hugged&&now>reaction.startAt+4100){
      reaction.hugged=true;
      const a=playerFor(reaction.actorId),b=playerFor(reaction.targetId);
      const hug=a&&b?pairPlacement("hug",a,b):null;
      if(hug){reaction.placements=hug;broadcast({type:"reaction",reaction,serverNow:now});}
    }
  }
  updateSwingMotion(now);
  if (members.size) broadcast({
    type: "poses",serverNow:now,swing:swingMotion,
    players: [...members.values()].map(p => ({ id: p.id, pose: p.pose })),
  });
}, 1000 / 15);

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 20000);

wss.on("close", () => {
  clearInterval(tick);
  clearInterval(heartbeat);
});

server.listen(PORT, "0.0.0.0", () => console.log(`Museum multiplayer server listening on port ${PORT} — reactions enabled (v${REACTION_PROTOCOL})`));
