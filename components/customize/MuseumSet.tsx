"use client";

import { useMemo } from "react";
import * as THREE from "three";

function useCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  width: number,
  height: number,
  repeatX = 1,
  repeatY = 1,
) {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    draw(ctx, width, height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    if (repeatX !== 1 || repeatY !== 1) {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(repeatX, repeatY);
    }
    return texture;
  }, [draw, width, height, repeatX, repeatY]);
}

const drawStone = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
  ctx.fillStyle = "#efe8de";
  ctx.fillRect(0, 0, width, height);
  const rows = 8;
  const rowH = height / rows;
  for (let row = 0; row < rows; row += 1) {
    const offset = row % 2 === 0 ? 0 : 70;
    for (let x = -80 + offset; x < width; x += 150) {
      const shade = 232 + ((row + x) % 3) * 5;
      ctx.fillStyle = `rgb(${shade}, ${shade - 6}, ${shade - 16})`;
      ctx.fillRect(x + 3, row * rowH + 3, 144, rowH - 6);
    }
  }
};

const drawWood = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
  ctx.fillStyle = "#6a3d24";
  ctx.fillRect(0, 0, width, height);
  for (let x = 0; x < width; x += 6) {
    const tone = 78 + (x % 5) * 8;
    ctx.fillStyle = `rgb(${tone + 30}, ${tone * 0.55}, ${tone * 0.32})`;
    ctx.fillRect(x, 0, 3, height);
  }
  ctx.strokeStyle = "rgba(40, 18, 8, 0.35)";
  ctx.lineWidth = 8;
  ctx.strokeRect(28, 28, width - 56, height * 0.42);
  ctx.strokeRect(28, height * 0.5, width - 56, height * 0.42);
};

const drawFloor = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
  ctx.fillStyle = "#e7dfd3";
  ctx.fillRect(0, 0, width, height);
  const size = width / 4;
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const shade = 226 - ((x + y) % 2) * 10;
      ctx.fillStyle = `rgb(${shade}, ${shade - 5}, ${shade - 14})`;
      ctx.fillRect(x * size + 3, y * size + 3, size - 6, size - 6);
    }
  }
};

const drawSign = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#2a2a2a";
  ctx.font = "64px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("Our Museum", width / 2, height / 2);
};

const drawHallFloor = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
  ctx.fillStyle = "#c4a27a";
  ctx.fillRect(0, 0, width, height);
  for (let y = 0; y < height; y += 36) {
    ctx.fillStyle = y % 72 === 0 ? "#b08a62" : "#c9a67e";
    ctx.fillRect(0, y, width, 34);
  }
};

export function MuseumEntrance() {
  const stone = useCanvasTexture(drawStone, 512, 512, 2, 2);
  const wood = useCanvasTexture(drawWood, 256, 512);
  const floor = useCanvasTexture(drawFloor, 512, 512, 4, 4);
  const sign = useCanvasTexture(drawSign, 640, 160);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.2]} receiveShadow>
        <planeGeometry args={[14, 14]} />
        {floor && <meshStandardMaterial map={floor} roughness={0.55} />}
      </mesh>

      {[0, 1, 2].map((step) => (
        <mesh
          key={step}
          position={[0, 0.08 + step * 0.14, -0.15 - step * 0.42]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[4.6 - step * 0.15, 0.14, 0.55]} />
          <meshStandardMaterial color={step === 2 ? "#e7e0d4" : "#f3ece2"} roughness={0.8} />
        </mesh>
      ))}

      <mesh position={[0, 2.15, -2.55]} receiveShadow castShadow>
        <boxGeometry args={[7.4, 4.5, 0.46]} />
        {stone && <meshStandardMaterial map={stone} roughness={0.9} />}
      </mesh>

      <mesh position={[0, 3.15, -2.28]}>
        <planeGeometry args={[2.4, 0.5]} />
        {sign && <meshBasicMaterial map={sign} transparent />}
      </mesh>

      {[-2.15, 2.15].map((x) => (
        <group key={x} position={[x, 0, -1.85]}>
          <mesh position={[0, 1.7, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.32, 3.4, 20]} />
            <meshStandardMaterial color="#f7f3ec" roughness={0.75} />
          </mesh>
          <mesh position={[0, 3.48, 0]} castShadow>
            <boxGeometry args={[0.78, 0.22, 0.78]} />
            <meshStandardMaterial color="#f4efe6" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.12, 0]} receiveShadow>
            <cylinderGeometry args={[0.36, 0.4, 0.24, 20]} />
            <meshStandardMaterial color="#e8e1d6" />
          </mesh>
        </group>
      ))}

      <mesh position={[-1.05, 1.55, -2.22]} castShadow>
        <boxGeometry args={[0.16, 2.7, 0.18]} />
        <meshStandardMaterial color="#f7f4ee" />
      </mesh>
      <mesh position={[1.05, 1.55, -2.22]} castShadow>
        <boxGeometry args={[0.16, 2.7, 0.18]} />
        <meshStandardMaterial color="#f7f4ee" />
      </mesh>
      <mesh position={[0, 2.98, -2.22]} castShadow>
        <boxGeometry args={[2.26, 0.2, 0.2]} />
        <meshStandardMaterial color="#f7f4ee" />
      </mesh>

      {[-0.46, 0.46].map((x) => (
        <group key={x} position={[x, 1.48, -2.16]}>
          <mesh castShadow>
            <boxGeometry args={[0.84, 2.5, 0.08]} />
            {wood && <meshStandardMaterial map={wood} roughness={0.62} />}
          </mesh>
          <mesh position={[0, 0.42, 0.045]}>
            <boxGeometry args={[0.62, 0.9, 0.02]} />
            <meshStandardMaterial color="#4e2c18" roughness={0.55} />
          </mesh>
          <mesh position={[0, -0.55, 0.045]}>
            <boxGeometry args={[0.62, 0.9, 0.02]} />
            <meshStandardMaterial color="#4e2c18" roughness={0.55} />
          </mesh>
        </group>
      ))}

      <mesh position={[0.1, 1.45, -2.08]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.07, 0.01, 10, 24]} />
        <meshStandardMaterial color="#d5d5d5" metalness={0.85} roughness={0.25} />
      </mesh>

      <mesh position={[-4.3, 2.2, 0.4]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[10, 5]} />
        <meshStandardMaterial color="#e6ded2" />
      </mesh>
      <mesh position={[4.3, 2.2, 0.4]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[10, 5]} />
        <meshStandardMaterial color="#e6ded2" />
      </mesh>
    </group>
  );
}

export function MuseumHall() {
  const floor = useCanvasTexture(drawHallFloor, 256, 512, 2, 4);

  const paintings = [
    { position: [-2.15, 1.7, -2.35] as const, color: "#8e3b32", frame: "#d7c4a1" },
    { position: [0, 1.85, -2.35] as const, color: "#315c73", frame: "#e6d7bc" },
    { position: [2.15, 1.65, -2.35] as const, color: "#c2a15a", frame: "#d7c4a1" },
  ];

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.4]} receiveShadow>
        <planeGeometry args={[12, 10]} />
        {floor && <meshStandardMaterial map={floor} roughness={0.7} />}
      </mesh>
      <mesh position={[0, 2.1, -2.5]} receiveShadow>
        <boxGeometry args={[8, 4.4, 0.2]} />
        <meshStandardMaterial color="#f4efe6" roughness={0.9} />
      </mesh>
      <mesh position={[-3.9, 2.1, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[8, 4.4]} />
        <meshStandardMaterial color="#efe8dc" />
      </mesh>
      <mesh position={[3.9, 2.1, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[8, 4.4]} />
        <meshStandardMaterial color="#efe8dc" />
      </mesh>
      {paintings.map((painting) => (
        <group key={painting.color} position={painting.position}>
          <mesh>
            <boxGeometry args={[1.15, 1.45, 0.06]} />
            <meshStandardMaterial color={painting.frame} />
          </mesh>
          <mesh position={[0, 0, 0.04]}>
            <planeGeometry args={[0.92, 1.18]} />
            <meshStandardMaterial color={painting.color} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
