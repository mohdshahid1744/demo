"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Instrument_Serif } from "next/font/google";
import { ChevronLeft, ChevronRight, DoorOpen, Info, Maximize2, X } from "lucide-react";
import {
  LOOK_STORAGE_KEY,
  browSwatches,
  categoriesFor,
  defaultLook,
  eyeSwatches,
  shahidShirts,
  shahidTrousers,
  shahidVests,
  roozaTops,
  sectionTitle,
  shoeSwatches,
  skinSwatches,
  type CategoryId,
  type HeightId,
  type Look,
  type PersonId,
  type Swatch,
} from "@/lib/look";

import { toModelLook } from "@/components/customize/modelLook";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
});

const LookCanvas = dynamic(() => import("@/components/customize/LookCanvas"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center bg-[#f3eee6] text-sm text-[#7a7166]">
      Setting the scene…
    </div>
  ),
});

const heights: { id: HeightId; label: string }[] = [
  { id: "short", label: "Short" },
  { id: "average", label: "Average" },
  { id: "tall", label: "Tall" },
];

function SwatchButton({
  swatch,
  selected,
  onSelect,
}: {
  swatch: Swatch;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={swatch.label}
      className="flex w-14 flex-col items-center gap-1.5"
    >
      <span
        className={`relative grid h-11 w-11 place-items-center rounded-full ${
          selected ? "ring-2 ring-[#2a241f] ring-offset-2 ring-offset-[#f6f1e8]" : ""
        }`}
        style={{ background: swatch.color }}
      >
        {swatch.slash && (
          <svg viewBox="0 0 44 44" className="h-full w-full">
            <line x1="12" y1="32" x2="32" y2="12" stroke="#c45b4a" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        )}
      </span>
      <span className="text-[11px] text-[#8d8478]">{swatch.label}</span>
    </button>
  );
}

export default function CustomizePage() {
  const router = useRouter();
  const [look, setLook] = useState<Look>(() => defaultLook("shahid"));
  const [category, setCategory] = useState<CategoryId>("skin");
  const [yaw, setYaw] = useState(0);
  const [closeUp, setCloseUp] = useState(false);
  const [about, setAbout] = useState(false);
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAbout(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const choosePerson = (person: PersonId) => {
    setLook((current) => defaultLook(person, current.name));
    setCategory("skin");
    setYaw(0);
    setCloseUp(false);
  };

  // Both arrows cycle through the two available characters.
  const switchCharacter = () => {
    if (entering) return;
    choosePerson(look.person === "shahid" ? "rooza" : "shahid");
  };

  const patch = (partial: Partial<Look>) => {
    setLook((current) => ({ ...current, ...partial }));
  };

  const enter = () => {
    if (entering) return;
    // Keep your existing hall storage contract, and also save the GLB-ready look.
    try {
      sessionStorage.setItem(LOOK_STORAGE_KEY, JSON.stringify(look));
      localStorage.setItem("museum-character", JSON.stringify(toModelLook(look)));
    } catch (error) {
      console.warn("Could not save character settings:", error);
    }
    setEntering(true);
    window.setTimeout(() => router.push("/hall"), 700);
  };

  const categories = categoriesFor(look.person);

  const swatches: Swatch[] =
  category === "skin"
    ? skinSwatches
    : category === "eyes"
      ? eyeSwatches
      : category === "brows" || category === "hair"
        ? browSwatches
        : category === "shirt"
          ? shahidShirts
          : category === "top"
            ? roozaTops
            : category === "trousers"
              ? shahidTrousers
              : shoeSwatches;
  const selectedId =
    category === "skin"
      ? look.skin
      : category === "hair"
        ? look.hairColor
        : category === "eyes"
          ? look.eyes
          : category === "brows"
            ? look.brows
              : category === "trousers"
                ? look.trousers
                : category === "shoes"
                  ? look.shoes
                  : look.top;

  const selectSwatch = (id: string) => {
    if (category === "skin") patch({ skin: id });
    else if (category === "hair") patch({ hairColor: id });
    else if (category === "eyes") patch({ eyes: id });
    else if (category === "brows") patch({ brows: id });
    else if (category === "trousers") patch({ trousers: id });
    else if (category === "shoes") patch({ shoes: id });
    else patch({ top: id });
  };

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#f3eee6] text-[#2c2926] [font-family:var(--font-geist-sans),Arial,sans-serif]">
      <LookCanvas
  look={look}
  yaw={yaw}
  onYaw={setYaw}
  closeUp={closeUp}
  entering={entering}
/>

      <h1
        className={`${instrumentSerif.className} pointer-events-none absolute left-5 top-3 text-[25px] tracking-tight text-[#1d1c1a] sm:left-10 sm:top-8 sm:text-[34px]`}
      >
        Choose who walks in.
      </h1>

      <button
        type="button"
        aria-label="Previous character"
        title="Previous character"
        disabled={entering}
        onClick={switchCharacter}
        className="absolute z-10 left-[4%] top-[28%] lg:top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-[#3a372f] shadow-md backdrop-blur-sm transition hover:bg-white"
      >
        <ChevronLeft size={18} />
      </button>
      <button
        type="button"
        aria-label="Next character"
        title="Next character"
        disabled={entering}
        onClick={switchCharacter}
        className="absolute z-10 right-[4%] top-[28%] lg:right-[405px] lg:top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/80 text-[#3a372f] shadow-md backdrop-blur-sm transition hover:bg-white"
      >
        <ChevronRight size={18} />
      </button>

      <aside className="absolute z-10 bottom-2 left-2 right-2 flex max-h-[43dvh] flex-col overflow-hidden rounded-[24px] border border-[#b99b6b]/30 bg-[#211e1a]/95 text-[#f5eee2] shadow-[0_18px_60px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:bottom-4 sm:left-4 sm:right-4 sm:max-h-[48dvh] lg:bottom-5 lg:left-auto lg:right-5 lg:top-5 lg:max-h-none lg:w-[370px]">

{/* Header */}
<div className="flex items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
  <div>
    <p className="text-[10px] uppercase tracking-[0.25em] text-[#c5a875]">
      Character studio
    </p>
    <h2 className={`${instrumentSerif.className} text-[27px] leading-none text-[#f7eddd]`}>
      Your look
    </h2>
  </div>
  <span className="text-[11px] tracking-wide text-[#a99b88]">
    {look.person === "shahid" ? "01 / SHAHID" : "02 / ROOZA"}
  </span>
</div>

<div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">

  {/* Character selection */}
  <div className="flex items-center gap-2">
    {(
      [
        ["shahid", "Shahid", "S"],
        ["rooza", "Rooza", "R"],
      ] as const
    ).map(([id, label, initial]) => {
      const active = look.person === id;

      return (
        <button
          key={id}
          type="button"
          onClick={() => choosePerson(id)}
          className={`flex flex-1 items-center justify-center gap-2 rounded-full border px-3 py-2 transition ${
            active
              ? "border-[#c5a875] bg-[#c5a875]/15 text-[#f5d9a7]"
              : "border-white/10 bg-white/[0.04] text-[#b9ad9c] hover:bg-white/10"
          }`}
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-[#c5a875]/20 text-[11px]">
            {initial}
          </span>
          <span className="text-sm">{label}</span>
          {active && <span className="text-[10px] text-[#c5a875]">●</span>}
        </button>
      );
    })}
  </div>

  {/* Height */}
  <div className="mt-3 flex items-center gap-2">
    <span className="mr-1 text-[10px] uppercase tracking-widest text-[#a99b88]">
      Height
    </span>

    <div className="flex flex-1 rounded-full bg-white/[0.06] p-1">
      {heights.map((height) => (
        <button
          key={height.id}
          type="button"
          onClick={() => patch({ height: height.id })}
          className={`flex-1 rounded-full py-1.5 text-xs transition ${
            look.height === height.id
              ? "bg-[#c5a875] text-[#211e1a]"
              : "text-[#c5b9a8] hover:text-white"
          }`}
        >
          {height.label}
        </button>
      ))}
    </div>
  </div>

  {/* Categories */}
  <div className="mt-4 flex gap-2 overflow-x-auto border-b border-white/10 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {categories.map((item) => {
      const active = category === item.id;

      return (
        <button
          key={item.id}
          type="button"
          onClick={() => setCategory(item.id)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${
            active
              ? "bg-[#c5a875] text-[#211e1a]"
              : "bg-white/[0.06] text-[#b9ad9c] hover:bg-white/10"
          }`}
        >
          {item.label}
        </button>
      );
    })}
  </div>

  {/* Colour selection */}
  <div className="mt-3">
    <p className="mb-3 text-[11px] uppercase tracking-[0.16em] text-[#c5a875]">
      {category === "hair" ? "Hair colour" : sectionTitle(category)}
    </p>

    <div className="flex gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap">
      {swatches.map((swatch) => (
        <SwatchButton
          key={swatch.id}
          swatch={swatch}
          selected={selectedId === swatch.id}
          onSelect={() => selectSwatch(swatch.id)}
        />
      ))}
    </div>
  </div>

  {/* Reset and rotate hint */}
  <div className="mt-2 flex items-center justify-between text-[10px] text-[#a99b88]">
    <span>↔ Drag character to rotate</span>
    <button
      type="button"
      onClick={() => choosePerson(look.person)}
      className="underline decoration-[#c5a875]/50 underline-offset-4 hover:text-[#f5d9a7]"
    >
      Reset look
    </button>
  </div>
</div>

{/* Footer */}
<div className="flex items-center gap-2 border-t border-white/10 bg-black/10 p-3 sm:px-5">
  <input
    value={look.name}
    maxLength={24}
    placeholder="Your name"
    onChange={(event) => patch({ name: event.target.value })}
    className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.06] px-3 text-sm text-white outline-none placeholder:text-[#938777] focus:border-[#c5a875]"
  />

  <button
    type="button"
    onClick={enter}
    disabled={entering}
    className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#c5a875] px-5 text-sm font-semibold text-[#211e1a] transition hover:bg-[#d9bd8b] disabled:opacity-60"
  >
    <DoorOpen size={16} />
    {entering ? "Entering" : "Enter"}
  </button>
</div>
</aside>

      <div className="absolute z-10 bottom-[50dvh] left-3 flex items-center gap-2 lg:bottom-5 lg:left-5">
        <button
          type="button"
          aria-label="Full screen"
          onClick={() => {
            if (document.fullscreenElement) document.exitFullscreen?.();
            else document.documentElement.requestFullscreen?.().catch(() => undefined);
          }}
          className="grid h-10 w-10 place-items-center rounded-2xl bg-white/85 text-[#3a372f] shadow-md backdrop-blur-sm"
        >
          <Maximize2 size={16} />
        </button>
        <button
          type="button"
          onClick={() => setAbout(true)}
          className="flex h-10 items-center gap-2 rounded-full bg-white/85 px-4 text-sm text-[#3a372f] shadow-md backdrop-blur-sm"
        >
          <Info size={15} />
          About
        </button>
      </div>

      <button
        type="button"
        aria-pressed={closeUp}
        aria-label={closeUp ? "Show full body" : "Close-up"}
        disabled={entering}
        onClick={() => setCloseUp((value) => !value)}
        className={`absolute z-10 bottom-[50dvh] right-3 rounded-full px-4 py-2 text-sm shadow-md backdrop-blur-sm lg:bottom-5 lg:left-[calc((100%_-_390px)/2)] lg:right-auto lg:-translate-x-1/2 ${
          closeUp ? "bg-[#2a241f] text-white" : "bg-white/85 text-[#3a372f]"
        }`}
      >
        {closeUp ? "Full body" : "Close-up"}
      </button>

      {about && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/25 p-6" onClick={() => setAbout(false)}>
          <div
            className="w-full max-w-md rounded-3xl bg-[#fbf7f1] p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h3 className={`${instrumentSerif.className} text-3xl`}>About this look</h3>
              <button type="button" aria-label="Close" onClick={() => setAbout(false)} className="rounded-full p-1 hover:bg-black/5">
                <X size={18} />
              </button>
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-[#5e564c]">
              Pick Shahid or Rooza using the arrows or character buttons. Drag to rotate, and choose Close-up
              to zoom in on the character's face. The name you type floats above their head. Enter opens the museum hall.
            </p>
          </div>
        </div>
      )}

      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-30 bg-[#1a1612] transition-opacity duration-700 ${entering ? "opacity-100" : "opacity-0"}`}
      />
    </main>
  );
}