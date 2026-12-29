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
      {
        title: "Our first ramen date 🍜❤️",
        date: "",
        photo: "/photos/photo1.jpg",
        message: "Our first cafe visit! Came for ramen, left with a bigger craving… for you. 😂❤️",
        letter: "That ramen bowl was delicious, but you were definitely my favourite part of the visit. 🍜❤️ Who knew sharing a bowl of ramen would give me a memory I'd want to relive a thousand times? Next time, more ramen, more laughs, and definitely more time with you. 🥰"
      },
      {
        title: "The day we met",
        date: "",
        photo: "/photos/photo2.jpeg",
        message: "Our first meeting, and you were already taking care of my tea bill. I guess I found my favourite sponsor that day. 😂❤️",
        letter: "I still remember you waiting for your mom to pay my tea bill. Who knew that such a small moment would become such a special memory? I came for tea, but somehow left with the beginning of my favourite love story. ❤️"
      },      
      {
        title: "Our favourite memories",
        date: "",
        photo: "/photos/photo3.jpeg",
        message: "If I could freeze one chapter of my life forever, it would be our Bangalore days. Every moment with you felt like a dream I never wanted to wake up from.",
        letter: "My favourite memories are every moment we shared in Bangalore. Those days were everything I had ever dreamed of experiencing with you. Every hug, kiss, laugh, and little moment felt magical. If I could freeze one chapter of my life forever, it would be those days with you. Bangalore wasn't special because of the place, but because I had you beside me. ❤️"      },
        {
          title: "Our funniest moments",
          date: "",
          photo: "/photos/photo6.jpeg",
          message: "A little gossip, endless laughter, and my favourite person beside me. ❤️",
          letter: "I love those moments when we gossip about everything and laugh like there's no tomorrow. It's never really about what we're talking about; it's about sharing those silly little moments with you. I could do that with you forever. ❤️"
        },
        {
          title: "Our future together",
          date: "",
          photo: "/photos/photo5.jpeg",
          message: "Of all the moments waiting for us, I think the day I see you walking towards me as my bride will be my favourite. ❤️",
          letter: "I dream of all the little things waiting for us: our adventures, silly fights, endless hugs, and building a life together. But more than anything, I can't wait for the day I see you in your bridal dress, knowing that we're finally beginning our forever together. Just you and me, choosing each other for a lifetime. ❤️"
        }    ],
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
  