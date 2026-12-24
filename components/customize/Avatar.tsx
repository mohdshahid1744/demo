"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import {
  HEIGHT_SCALE,
  eyeHex,
  hairHex,
  kaiTrouserHex,
  miraTrouserHex,
  shirtHex,
  shoeHex,
  skinHex,
  topHex,
  vestHex,
  type Look,
} from "@/lib/look";

function Mat({
  color,
  roughness = 0.72,
  metalness = 0,
}: {
  color: string;
  roughness?: number;
  metalness?: number;
}) {
  return (
    <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
  );
}

function Eye({ x, color }: { x: number; color: string }) {
  return (
    <group position={[x, 0.03, 0.108]}>
      <mesh>
        <sphereGeometry args={[0.023, 18, 18]} />
        <meshStandardMaterial color="#f6f3ef" roughness={0.18} />
      </mesh>
      <mesh position={[0, 0, 0.012]}>
        <sphereGeometry args={[0.012, 16, 16]} />
        <meshStandardMaterial color={color} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <sphereGeometry args={[0.0065, 12, 12]} />
        <meshStandardMaterial color="#16120f" />
      </mesh>
      <mesh position={[0.005, 0.005, 0.023]}>
        <sphereGeometry args={[0.0026, 8, 8]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

function HairMesh({
  style,
  color,
}: {
  style: string;
  color: string;
}) {
  return (
    <group>
      <mesh position={[0, 0.075, -0.008]} scale={[1.04, 0.7, 1.06]} castShadow>
        <sphereGeometry args={[0.144, 28, 28]} />
        <Mat color={color} roughness={0.55} />
      </mesh>

      {style === "crop" && (
        <>
          <mesh position={[-0.12, -0.01, 0.01]} scale={[0.45, 0.7, 0.55]} castShadow>
            <sphereGeometry args={[0.07, 14, 14]} />
            <Mat color={color} roughness={0.55} />
          </mesh>
          <mesh position={[0.12, -0.01, 0.01]} scale={[0.45, 0.7, 0.55]} castShadow>
            <sphereGeometry args={[0.07, 14, 14]} />
            <Mat color={color} roughness={0.55} />
          </mesh>
        </>
      )}

      {style === "side" && (
        <mesh
          position={[0.03, 0.045, 0.09]}
          rotation={[0.2, 0.2, -0.55]}
          scale={[1.25, 0.38, 0.55]}
          castShadow
        >
          <sphereGeometry args={[0.09, 16, 16]} />
          <Mat color={color} roughness={0.55} />
        </mesh>
      )}

      {style === "wavy" && (
        <>
          <mesh position={[0, 0.05, 0.095]} scale={[1.15, 0.42, 0.55]} castShadow>
            <sphereGeometry args={[0.095, 18, 18]} />
            <Mat color={color} roughness={0.55} />
          </mesh>
          <mesh position={[-0.11, 0.0, 0.03]} scale={[0.7, 1, 0.7]} castShadow>
            <sphereGeometry args={[0.075, 16, 16]} />
            <Mat color={color} roughness={0.55} />
          </mesh>
          <mesh position={[0.11, 0.0, 0.03]} scale={[0.7, 1, 0.7]} castShadow>
            <sphereGeometry args={[0.075, 16, 16]} />
            <Mat color={color} roughness={0.55} />
          </mesh>
        </>
      )}

      {(style === "long" || style === "bob" || style === "pony") && (
        <>
          <mesh
            position={[0, style === "bob" ? -0.12 : -0.28, -0.07]}
            rotation={[0.15, 0, 0]}
            castShadow
          >
            <capsuleGeometry args={[style === "bob" ? 0.115 : 0.12, style === "bob" ? 0.16 : 0.38, 6, 14]} />
            <Mat color={color} roughness={0.58} />
          </mesh>
          <mesh position={[-0.115, style === "bob" ? -0.1 : -0.22, 0.02]} rotation={[0.08, 0, 0.18]} castShadow>
            <capsuleGeometry args={[0.034, style === "bob" ? 0.16 : 0.34, 4, 10]} />
            <Mat color={color} roughness={0.58} />
          </mesh>
          <mesh position={[0.115, style === "bob" ? -0.1 : -0.22, 0.02]} rotation={[0.08, 0, -0.18]} castShadow>
            <capsuleGeometry args={[0.034, style === "bob" ? 0.16 : 0.34, 4, 10]} />
            <Mat color={color} roughness={0.58} />
          </mesh>
        </>
      )}

      {style === "pony" && (
        <mesh position={[0, -0.02, -0.15]} rotation={[0.7, 0, 0]} castShadow>
          <capsuleGeometry args={[0.038, 0.26, 5, 10]} />
          <Mat color={color} roughness={0.55} />
        </mesh>
      )}
    </group>
  );
}

function NameTag({ name }: { name: string }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = "600 58px Georgia, serif";
    ctx.fillStyle = "#2c2926";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, 256, 68);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [name]);

  useEffect(() => {
    return () => texture?.dispose();
  }, [texture]);

  if (!texture || !name.trim()) return null;

  const width = Math.min(2.5, 0.55 + name.trim().length * 0.12);

  return (
    <sprite position={[0, 2.16, 0]} scale={[width, 0.34, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
}

function Arm({
  side,
  cloth,
  skin,
}: {
  side: -1 | 1;
  cloth: string;
  skin: string;
}) {
  return (
    <group position={[side * 0.25, 1.5, 0]} rotation={[0.12, 0, side * -0.16]}>
      <mesh position={[0, -0.16, 0]} castShadow>
        <capsuleGeometry args={[0.046, 0.2, 5, 12]} />
        <Mat color={cloth} roughness={0.8} />
      </mesh>
      <mesh position={[0, -0.4, 0.015]} rotation={[0.18, 0, 0]} castShadow>
        <capsuleGeometry args={[0.04, 0.18, 5, 12]} />
        <Mat color={cloth} roughness={0.8} />
      </mesh>
      <mesh position={[0, -0.55, 0.04]} castShadow>
        <sphereGeometry args={[0.046, 16, 16]} />
        <Mat color={skin} roughness={0.58} />
      </mesh>
    </group>
  );
}

function Leg({
  side,
  trouser,
  shoe,
  boot,
}: {
  side: -1 | 1;
  trouser: string;
  shoe: string;
  boot: boolean;
}) {
  return (
    <group position={[side * 0.115, 0, 0]}>
      <mesh position={[0, 0.8, 0]} castShadow>
        <capsuleGeometry args={[0.072, 0.32, 5, 12]} />
        <Mat color={trouser} roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.42, 0.01]} castShadow>
        <capsuleGeometry args={[0.055, 0.3, 5, 12]} />
        <Mat color={trouser} roughness={0.86} />
      </mesh>
      <RoundedBox
        args={[0.115, boot ? 0.22 : 0.09, boot ? 0.2 : 0.24]}
        radius={0.03}
        smoothness={3}
        position={[0, boot ? 0.12 : 0.06, 0.04]}
        castShadow
      >
        <Mat color={shoe} roughness={0.48} />
      </RoundedBox>
      <mesh position={[0, 0.02, 0.05]} receiveShadow>
        <boxGeometry args={[0.12, 0.025, boot ? 0.21 : 0.25]} />
        <Mat color="#1a1614" roughness={0.7} />
      </mesh>
    </group>
  );
}

export function Avatar({
  look,
  yaw,
  onYaw,
  entering = false,
  interactive = true,
}: {
  look: Look;
  yaw: number;
  onYaw?: (yaw: number) => void;
  entering?: boolean;
  interactive?: boolean;
}) {
  const root = useRef<THREE.Group>(null);
  const drag = useRef<{ x: number; yaw: number } | null>(null);
  const yawRef = useRef(yaw);
  const zRef = useRef(0.9);
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    yawRef.current = yaw;
  }, [yaw]);

  useFrame((_, delta) => {
    if (!root.current) return;
    root.current.rotation.y = THREE.MathUtils.damp(
      root.current.rotation.y,
      yawRef.current,
      drag.current ? 16 : 7,
      delta,
    );
    zRef.current = THREE.MathUtils.damp(zRef.current, entering ? -0.55 : 0.9, 2.4, delta);
    root.current.position.z = zRef.current;
    root.current.position.y = Math.sin(performance.now() / 700) * 0.006;
  });

  const mira = look.person === "mira";
  const skin = skinHex[look.skin] ?? skinHex.original;
  const hair = hairHex[look.hairColor] ?? hairHex.brown;
  const eyes = eyeHex[look.eyes] ?? eyeHex.brown;
  const brows = hairHex[look.brows] ?? hair;
  const cloth = mira ? (topHex[look.top] ?? topHex.cream) : (shirtHex[look.top] ?? shirtHex.teal);
  const trousers = mira
    ? (miraTrouserHex[look.trousers] ?? miraTrouserHex.rust)
    : (kaiTrouserHex[look.trousers] ?? kaiTrouserHex.slate);
  const shoes = shoeHex[look.shoes] ?? shoeHex.brown;
  const vest = !mira && look.vest !== "none" ? (vestHex[look.vest] ?? vestHex.taupe) : null;
  const scale = HEIGHT_SCALE[look.height] * (mira ? 0.97 : 1);

  return (
    <group
      ref={root}
      position={[0, 0, 0.9]}
      scale={scale}
      onPointerDown={(event) => {
        if (!interactive || !onYaw) return;
        event.stopPropagation();
        drag.current = { x: event.clientX, yaw: yawRef.current };
        gl.domElement.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!drag.current || !onYaw) return;
        onYaw(drag.current.yaw + (event.clientX - drag.current.x) * 0.012);
      }}
      onPointerUp={(event) => {
        drag.current = null;
        if (gl.domElement.hasPointerCapture(event.pointerId)) {
          gl.domElement.releasePointerCapture(event.pointerId);
        }
      }}
      onPointerOver={() => {
        if (interactive) gl.domElement.style.cursor = "grab";
      }}
      onPointerOut={() => {
        gl.domElement.style.cursor = "default";
      }}
    >
      <NameTag name={look.name} />

      <Leg side={-1} trouser={trousers} shoe={shoes} boot={mira} />
      <Leg side={1} trouser={trousers} shoe={shoes} boot={mira} />

      <RoundedBox
        args={[mira ? 0.34 : 0.32, 0.24, 0.2]}
        radius={0.06}
        smoothness={4}
        position={[0, 1.02, 0]}
        castShadow
      >
        <Mat color={trousers} roughness={0.86} />
      </RoundedBox>

      {mira && (
        <mesh position={[0, 1.12, 0]} castShadow>
          <cylinderGeometry args={[0.145, 0.15, 0.045, 24]} />
          <Mat color="#8d6844" roughness={0.45} />
        </mesh>
      )}

      <RoundedBox
        args={[mira ? 0.34 : 0.38, 0.48, mira ? 0.2 : 0.22]}
        radius={0.07}
        smoothness={4}
        position={[0, 1.34, 0]}
        castShadow
      >
        <Mat color={cloth} roughness={0.78} />
      </RoundedBox>

      {vest && (
        <group>
          <RoundedBox
            args={[0.3, 0.4, 0.16]}
            radius={0.04}
            smoothness={3}
            position={[0, 1.28, 0.05]}
            castShadow
          >
            <Mat color={vest} roughness={0.72} />
          </RoundedBox>
          {[0, 1, 2].map((index) => (
            <mesh key={index} position={[0.045, 1.4 - index * 0.1, 0.14]} castShadow>
              <sphereGeometry args={[0.012, 10, 10]} />
              <Mat color="#2a2622" roughness={0.4} />
            </mesh>
          ))}
        </group>
      )}

      {!mira && (
        <>
          <mesh position={[-0.045, 1.56, 0.05]} rotation={[0.3, 0.1, 0.45]} castShadow>
            <boxGeometry args={[0.09, 0.055, 0.02]} />
            <Mat color={cloth} roughness={0.75} />
          </mesh>
          <mesh position={[0.045, 1.56, 0.05]} rotation={[0.3, -0.1, -0.45]} castShadow>
            <boxGeometry args={[0.09, 0.055, 0.02]} />
            <Mat color={cloth} roughness={0.75} />
          </mesh>
        </>
      )}

      <Arm side={-1} cloth={cloth} skin={skin} />
      <Arm side={1} cloth={cloth} skin={skin} />

      <mesh position={[0, 1.62, 0]} castShadow>
        <cylinderGeometry args={[0.05, 0.058, 0.12, 16]} />
        <Mat color={skin} roughness={0.58} />
      </mesh>

      <group position={[0, 1.78, 0]}>
        <mesh scale={[0.96, 1.08, 0.98]} castShadow>
          <sphereGeometry args={[0.132, 32, 32]} />
          <Mat color={skin} roughness={0.56} />
        </mesh>
        <mesh position={[-0.125, -0.005, 0]} rotation={[0, 0, 0.5]} castShadow>
          <sphereGeometry args={[0.026, 12, 12]} />
          <Mat color={skin} roughness={0.6} />
        </mesh>
        <mesh position={[0.125, -0.005, 0]} rotation={[0, 0, -0.5]} castShadow>
          <sphereGeometry args={[0.026, 12, 12]} />
          <Mat color={skin} roughness={0.6} />
        </mesh>
        <mesh position={[0, -0.005, 0.118]} rotation={[0.5, 0, 0]} castShadow>
          <sphereGeometry args={[0.018, 12, 12]} />
          <Mat color={skin} roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.055, 0.112]} rotation={[0, 0, Math.PI / 2]}>
          <capsuleGeometry args={[0.006, 0.038, 4, 8]} />
          <Mat color="#a8645c" roughness={0.45} />
        </mesh>
        <Eye x={-0.045} color={eyes} />
        <Eye x={0.045} color={eyes} />
        <mesh position={[-0.046, 0.078, 0.112]} rotation={[0, 0, 0.35]}>
          <boxGeometry args={[0.048, 0.008, 0.01]} />
          <Mat color={brows} roughness={0.5} />
        </mesh>
        <mesh position={[0.046, 0.078, 0.112]} rotation={[0, 0, -0.35]}>
          <boxGeometry args={[0.048, 0.008, 0.01]} />
          <Mat color={brows} roughness={0.5} />
        </mesh>
        <HairMesh style={look.hairStyle} color={hair} />
      </group>
    </group>
  );
}
