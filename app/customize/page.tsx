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
  kaiShirts,
  kaiTrousers,
  kaiVests,
  miraTops,
  miraTrousers,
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
  const [look, setLook] = useState<Look>(() => defaultLook("kai"));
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
    choosePerson(look.person === "kai" ? "mira" : "kai");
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
            ? kaiShirts
            : category === "waistcoat"
              ? kaiVests
              : category === "top"
                ? miraTops
                : category === "trousers"
                  ? look.person === "kai"
                    ? kaiTrousers
                    : miraTrousers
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
            : category === "waistcoat"
              ? look.vest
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
    else if (category === "waistcoat") patch({ vest: id });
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

      <aside className="absolute z-10 bottom-3 left-3 right-3 top-auto flex max-h-[48dvh] w-auto flex-col rounded-[28px] bg-[#f6f1e8]/95 p-4 shadow-[0_20px_60px_rgba(40,30,10,0.18)] backdrop-blur-md sm:p-5 lg:bottom-4 lg:left-auto lg:right-4 lg:top-4 lg:max-h-none lg:w-[360px]">
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <h2 className={`${instrumentSerif.className} text-[34px] leading-none text-[#2a261f]`}>
            Your look
          </h2>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {(
              [
                ["kai", "Kai", "K", "#efe4d4"],
                ["mira", "Mira", "M", "#f0d5cf"],
              ] as const
            ).map(([id, label, initial, tint]) => {
              const active = look.person === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => choosePerson(id)}
                  className={`flex items-center gap-2 rounded-full border px-2 py-1.5 text-left transition ${
                    active
                      ? "border-[#e4d3c4] bg-white shadow-sm"
                      : "border-transparent bg-[#efe8dc] hover:bg-[#ebe3d4]"
                  }`}
                >
                  <span
                    className="grid h-8 w-8 place-items-center rounded-full text-sm text-[#5c4636]"
                    style={{ background: tint }}
                  >
                    {initial}
                  </span>
                  <span className="text-[15px]">{label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-[#efe8dc] p-1">
            {heights.map((height) => (
              <button
                key={height.id}
                type="button"
                onClick={() => patch({ height: height.id })}
                className={`rounded-full py-1.5 text-sm transition ${
                  look.height === height.id ? "bg-white shadow-sm" : "text-[#6f675d] hover:text-[#2c2926]"
                }`}
              >
                {height.label}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-b border-[#e5dccc] pb-2">
            {categories.map((item) => {
              const active = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  className={`pb-1 text-[13px] ${
                    active
                      ? "border-b-2 border-[#2a241f] font-semibold text-[#2a241f]"
                      : "text-[#8a8176] hover:text-[#2a241f]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <p className="text-[13px] font-medium text-[#6f675d]">{category === "hair" ? "Hair color" : sectionTitle(category)}</p>

            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-3">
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

          <div className="mt-5 flex items-center justify-between text-[13px] text-[#8d8478]">
            <span>Drag your character to turn</span>
            <button
              type="button"
              onClick={() => choosePerson(look.person)}
              className="underline decoration-[#c8b8a4] underline-offset-2 hover:text-[#2c2926]"
            >
              Reset look
            </button>
          </div>
        </div>

        <div className="mt-3 border-t border-[#e7dfd2] pt-3">
          <label className="text-[13px] font-medium text-[#6f675d]" htmlFor="visitor-name">
            Your name
          </label>
          <input
            id="visitor-name"
            value={look.name}
            maxLength={24}
            placeholder="Anything you like"
            onChange={(event) => patch({ name: event.target.value })}
            className="mt-2 h-11 w-full rounded-2xl border border-[#e4d9cc] bg-white px-3 text-[15px] outline-none ring-[#2a241f] placeholder:text-[#b3aa9e] focus:ring-2"
          />
          <p className="mt-1.5 text-[12px] text-[#9a9084]">This shows above your head.</p>
          <button
            type="button"
            onClick={enter}
            disabled={entering}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#2a241f] text-[15px] font-medium text-white transition hover:bg-[#1c1916] disabled:opacity-70"
          >
            <DoorOpen size={16} />
            {entering ? "Entering…" : "Enter"}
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
              Pick Kai or Mira using the arrows or character buttons. Drag to rotate, and choose Close-up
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