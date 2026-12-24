"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

export type JoystickInput = {
  current: { x: number; z: number };
  cancel?: () => void;
};

export function resetJoystick(input: JoystickInput) {
  input.current.x = 0;
  input.current.z = 0;
  input.cancel?.();
}

// Convert a pointer displacement to an analog 2D movement vector.
// There is a small center dead zone; beyond it, speed grows smoothly to 1.
export function joystickVector(dx: number, dy: number, maxTravel: number) {
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || !Number.isFinite(maxTravel) || maxTravel <= 0 || distance === 0)
    return { x: 0, z: 0, thumbX: 0, thumbY: 0 };
  const clamped = Math.min(distance, maxTravel);
  const strength = Math.max(0, (clamped / maxTravel - 0.10) / 0.90);
  const ux = dx / distance;
  const uz = dy / distance;
  return { x: ux * strength, z: uz * strength, thumbX: ux * clamped, thumbY: uz * clamped };
}

export function useTouchControls() {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(any-pointer: coarse)");
    const update = () => setTouch(media.matches || navigator.maxTouchPoints > 0);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return touch;
}

export default function TouchJoystick({ input }: { input: JoystickInput }) {
  const surface = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const activePointer = useRef<number | null>(null);

  const reset = useCallback(() => {
    const id = activePointer.current;
    activePointer.current = null;
    input.current.x = 0;
    input.current.z = 0;
    if (thumb.current) thumb.current.style.transform = "translate(0px, 0px)";
    if (id !== null && surface.current?.hasPointerCapture(id)) {
      surface.current.releasePointerCapture(id);
    }
  }, [input]);

  useEffect(() => {
    input.cancel = reset;
    const onVisibility = () => { if (document.hidden) reset(); };
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      reset();
      if (input.cancel === reset) delete input.cancel;
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [input, reset]);

  const update = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const thumbRadius = (thumb.current?.offsetWidth ?? 44) / 2;
    const travel = Math.max(1, Math.min(rect.width, rect.height) / 2 - thumbRadius - 5);
    const v = joystickVector(dx, dy, travel);
    input.current.x = v.x;
    input.current.z = v.z;
    if (thumb.current) thumb.current.style.transform = `translate(${v.thumbX}px, ${v.thumbY}px)`;
  };

  return (
    <div
      ref={surface}
      role="group"
      aria-label="Drag joystick to move your character"
      className="absolute z-20 grid touch-none select-none place-items-center rounded-full border border-[#eee1ce]/65 bg-[#30271e]/45 shadow-lg backdrop-blur-sm"
      style={{
        left: "max(14px, env(safe-area-inset-left))",
        bottom: "max(18px, env(safe-area-inset-bottom))",
        width: "clamp(108px, 28vw, 138px)",
        height: "clamp(108px, 28vw, 138px)",
        touchAction: "none",
        WebkitTapHighlightColor: "transparent",
      }}
      onPointerDown={(event) => {
        if (activePointer.current !== null || event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        activePointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        update(event);
      }}
      onPointerMove={(event) => {
        if (activePointer.current !== event.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        update(event);
      }}
      onPointerUp={(event) => {
        if (activePointer.current === event.pointerId) reset();
      }}
      onPointerCancel={(event) => {
        if (activePointer.current === event.pointerId) reset();
      }}
      onLostPointerCapture={(event) => {
        if (activePointer.current === event.pointerId) reset();
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-[9px] rounded-full border border-white/20" />
      {/* Subtle direction marks around the outer ring. */}
      <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[9px] h-1 w-2 -translate-x-1/2 rounded-full bg-[#fff7e8]/65" />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-[9px] left-1/2 h-1 w-2 -translate-x-1/2 rounded-full bg-[#fff7e8]/65" />
      <span aria-hidden="true" className="pointer-events-none absolute left-[9px] top-1/2 h-2 w-1 -translate-y-1/2 rounded-full bg-[#fff7e8]/65" />
      <span aria-hidden="true" className="pointer-events-none absolute right-[9px] top-1/2 h-2 w-1 -translate-y-1/2 rounded-full bg-[#fff7e8]/65" />
      <div
        ref={thumb}
        aria-hidden="true"
        className="pointer-events-none h-12 w-12 rounded-full border border-white/80 bg-[#fff5e5]/95 shadow-[0_4px_14px_rgba(0,0,0,0.35)]"
        style={{ transform: "translate(0px, 0px)", willChange: "transform" }}
      />
    </div>
  );
}
