// Edit this file with your real dates, photographs, and messages.
// All paths are relative to Next.js public/. Keep photo1.png as fallback.
export const MUSEUM_STORY = {
    title: "Our little museum",
    proposalTitle: "Will you marry me?",
    proposalMessage: "Every moment with you is a memory I want to keep. Will you walk through all the years ahead with me?",
    // Set these to your own media, e.g. "/media/memories.mp4".
    video: null as string | null,
    music: null as string | null,
    voice: null as string | null,
    memories: [
      { title:"The first conversation", date:"", photo:"/photos/photo1.png", message:"Every story starts somewhere. Ours started with a conversation I never wanted to end.", letter:"I wish I could go back to that first conversation and tell myself just how much you would come to mean to me." },
      { title:"The day we met", date:"", photo:"/photos/photo1.png", message:"A moment that made all the ordinary days afterward feel a little different.", letter:"I still love remembering the first time we met. The smallest details became my favourite memories." },
      { title:"Our favourite memories", date:"", photo:"/photos/photo1.png", message:"The little things are sometimes the biggest memories.", letter:"The places we went matter, but the best part of every place was being there with you." },
      { title:"Our funniest moments", date:"", photo:"/photos/photo1.png", message:"Life feels lighter when we can laugh together.", letter:"Thank you for the laughs, silly jokes, and moments when neither of us could stop smiling." },
      { title:"Our future together", date:"", photo:"/photos/photo1.png", message:"This museum isn't finished. There are so many memories we haven't made yet.", letter:"If I could live my life again, I would still look for you in every version of it." },
    ],
  };
  export type MuseumZone="museum"|"garden"|"proposal";
  export type CinemaState={playing:boolean;offset:number;startedAt:number};
  export type StoryState={memories:number[];unlocked:boolean;cinema:CinemaState;celebration:null|{id:string;startedAt:number;actorId:string;targetId:string;x:number;z:number}};
  export const EMPTY_STORY: StoryState={memories:[],unlocked:false,cinema:{playing:false,offset:0,startedAt:0},celebration:null};
  export const worldZone=(x:number,z:number):MuseumZone=>z>20&&Math.abs(x)<10?"garden":x>22&&Math.abs(z)<10?"proposal":"museum";
  export const floorY=(x:number,z:number)=>worldZone(x,z)==="garden"?5.2:0;
  export const MEMORY_POINTS=[[-10.6,-6.5],[10.6,-6.5],[-6.5,-10.6],[6.5,-10.6],[-10.6,6.5]];
  export type ExplorePoint={id:string;x:number;z:number;label:string;memory?:number;letter?:boolean;destination?:MuseumZone};
  export const EXPLORE_POINTS:ExplorePoint[]=[
   ...MEMORY_POINTS.flatMap(([x,z],i)=>[
    {id:"memory-"+i,x,z,label:MUSEUM_STORY.memories[i].title,memory:i},
    {id:"letter-"+i,x:x+(Math.abs(x)>10?0:1.8),z:z+(Math.abs(x)>10?1.8:0),label:"Read love letter",memory:i,letter:true},
   ]),
   {id:"lift",x:0,z:-9.1,label:"Take the elevator to the rooftop",destination:"garden"},
   {id:"return",x:0,z:39,label:"Return to the museum",destination:"museum"},
   {id:"final",x:0,z:25,label:"Open the secret room",destination:"proposal"},
   {id:"garden-return",x:32,z:5.9,label:"Return to the rooftop",destination:"garden"},
  ];
  export function nearbyPoint(x:number,z:number){return EXPLORE_POINTS.map(p=>({p,d:Math.hypot(x-p.x,z-p.z)})).filter(p=>p.d<1.8).sort((a,b)=>a.d-b.d)[0]?.p??null;}
  