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

      <HallCanvas
        look={{
          ...defaultLook(look.person),
          ...look,
        }}
      />

      <div className="pointer-events-none absolute left-6 top-6 text-[#30271e]">
        <h1 className={`${instrumentSerif.className} text-4xl`}>
          Welcome, {name}.
        </h1>

        <p className="mt-2 text-sm">
          Take a walk through our memories.
        </p>
      </div>

      <button
        onClick={() => router.push("/customize")}
        className="absolute bottom-6 left-6 rounded-full bg-[#30271e] px-5 py-3 text-sm text-white"
      >
        Change look
      </button>

    </main>
  );
}