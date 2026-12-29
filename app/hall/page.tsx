
"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Instrument_Serif } from "next/font/google";

import {
  LOOK_STORAGE_KEY,
  defaultLook,
  readLook,
  type Look,
} from "@/lib/look";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
});

const HallCanvas = dynamic(
  () => import("@/components/hall/HallCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-dvh place-items-center bg-[#f6f1e8]">
        Entering the museum…
      </div>
    ),
  }
);

export default function HallPage() {
  const router = useRouter();

  const [look, setLook] = useState<Look | null>(null);
  const [needsRotation, setNeedsRotation] = useState<boolean | null>(null);
  const [hasEntered, setHasEntered] = useState(false);
  // Detect mobile portrait mode
  useEffect(() => {
    if (look && needsRotation === false) setHasEntered(true);
  }, [look, needsRotation]);
  useEffect(() => {
    const checkOrientation = () => {
      const isMobile =
        window.matchMedia("(pointer: coarse)").matches &&
        window.matchMedia("(max-width: 900px)").matches;

      const isPortrait =
        window.matchMedia("(orientation: portrait)").matches;

      setNeedsRotation(isMobile && isPortrait);
    };

    checkOrientation();

    window.addEventListener("resize", checkOrientation);
    window.addEventListener("orientationchange", checkOrientation);

    return () => {
      window.removeEventListener("resize", checkOrientation);
      window.removeEventListener("orientationchange", checkOrientation);
    };
  }, []);

  // Load saved character look
  useEffect(() => {
    const saved = readLook(
      sessionStorage.getItem(LOOK_STORAGE_KEY)
    );

    if (!saved) {
      router.replace("/customize");
      return;
    }

    setLook(saved);
  }, [router]);

  if (!look) {
    return (
      <main className="grid h-dvh place-items-center bg-[#f6f1e8]">
        Opening the doors…
      </main>
    );
  }

  const name =
    look.name.trim() ||
    (look.person === "shahid" ? "Shahid" : "Rooza");

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#f6f1e8]">

      {/* Museum */}
      {hasEntered  && (
        <div className={`absolute inset-0 isolate ${needsRotation ? "invisible" : ""}`}>
          <HallCanvas
            look={{
              ...defaultLook(look.person),
              ...look,
            }}
          />

          <div className="pointer-events-none absolute left-6 top-6 z-20 text-[#30271e]">
            <h1 className={`${instrumentSerif.className} text-4xl`}>
              Welcome, {name}.
            </h1>

            <p className="mt-2 text-sm">
              Take a walk through our memories.
            </p>
          </div>

          <button
            onClick={() => router.push("/customize")}
            className="absolute bottom-6 left-6 z-20 rounded-full bg-[#30271e] px-5 py-3 text-sm text-white"
          >
            Change look
          </button>
        </div>
      )}

      {/* Rotate phone overlay */}
      {needsRotation && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#211a16] px-8 text-center text-[#f8edda]">

          {/* Animated phone rotation icon */}
          <div className="relative mb-9">
            <div className="animate-[phoneRotate_2s_ease-in-out_infinite]">
              <svg
                width="100"
                height="100"
                viewBox="0 0 100 100"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect
                  x="29"
                  y="9"
                  width="42"
                  height="82"
                  rx="7"
                  stroke="#e7c99b"
                  strokeWidth="3"
                />
                <path
                  d="M43 17H57"
                  stroke="#e7c99b"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="50" cy="82" r="2.5" fill="#e7c99b" />
              </svg>
            </div>

            <div className="absolute -right-8 top-1/2 -translate-y-1/2 text-3xl text-[#e7c99b]">
              ↻
            </div>
          </div>

          <h2 className={`${instrumentSerif.className} text-4xl`}>
            A little change of view...
          </h2>

          <p className="mt-4 max-w-xs text-sm leading-7 text-[#d5c3aa]">
            Please rotate your phone to landscape mode
            to experience our museum.
          </p>

          <div className="mt-9 flex items-center gap-2 text-xs tracking-[0.2em] text-[#c6a77c]">
            <span className="h-px w-8 bg-[#c6a77c]" />
            TURN YOUR PHONE
            <span className="h-px w-8 bg-[#c6a77c]" />
          </div>

          <style jsx>{`
            @keyframes phoneRotate {
              0%, 15% {
                transform: rotate(0deg);
              }
              65%, 85% {
                transform: rotate(90deg);
              }
              100% {
                transform: rotate(90deg);
              }
            }
          `}</style>
        </div>
      )}
    </main>
  );
}
