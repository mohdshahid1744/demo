
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Instrument_Serif } from "next/font/google";
import { motion } from "motion/react";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export default function Home() {
  const router = useRouter();

  const [fullscreen, setFullscreen] = useState(true);
  const [starting, setStarting] = useState(false);

  const sender = "Shahid";
  const receiver = "Rooza";

  const handleStart = async () => {
    if (fullscreen && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen?.();
      } catch (error) {
        console.log("Fullscreen unavailable");
      }
    }

    setStarting(true);

    setTimeout(() => {
      router.push("/customize");
    }, 700);
  };

  return (
    <main
      className="relative flex min-h-dvh w-full items-center
      justify-center overflow-hidden bg-[#0e0e10]"
      style={{
        background:
          "radial-gradient(ellipse at center, #252628 0%, #191a1c 35%, #0e0e10 80%)",
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{
          opacity: starting ? 0 : 1,
          y: starting ? -10 : 0,
        }}
        transition={{ duration: 0.7 }}
        className="flex flex-col items-center px-6 text-center"
      >
        {/* Main heading */}
        <h1
          className={`${instrumentSerif.className}
          text-[64px] leading-none tracking-tight
          text-[#f5f5f5] sm:text-[90px] lg:text-[110px]`}
        >
          Our Museum
        </h1>

        {/* Sender and receiver */}
        <div
          className="mt-7 flex items-center justify-center
          gap-3 text-base text-[#aaaaaa] sm:text-xl"
        >
          <span>From</span>

          <span
            className={`${instrumentSerif.className}
            text-2xl italic text-white sm:text-3xl`}
          >
            {sender}
          </span>

          <span className="h-6 w-px bg-white/20" />

          <span>To</span>

          <span
            className={`${instrumentSerif.className}
            text-2xl italic text-white sm:text-3xl`}
          >
            {receiver}
          </span>
        </div>

        {/* Start button */}
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.97 }}
          onClick={handleStart}
          disabled={starting}
          className="mt-10 h-[54px] w-[216px]
          cursor-pointer rounded-full
          bg-gradient-to-b from-white to-[#f1f1f1]
          text-lg font-medium text-[#171717]
          shadow-[0_3px_0_#c9c9c9,0_8px_25px_#00000050]
          transition-colors hover:from-white hover:to-white"
        >
          {starting ? "Entering..." : "Start"}
        </motion.button>

        {/* Fullscreen checkbox */}
        <label
          className="mt-7 flex cursor-pointer
          select-none items-center gap-3
          text-base text-[#b0b0b0] sm:text-lg"
        >
          <input
            type="checkbox"
            checked={fullscreen}
            onChange={(e) => setFullscreen(e.target.checked)}
            className="h-[18px] w-[18px] cursor-pointer
            accent-[#555555]"
          />

          Open in full screen
        </label>
      </motion.div>
    </main>
  );
}
