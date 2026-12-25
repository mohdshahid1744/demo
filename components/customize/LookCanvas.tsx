"use client";

import { Component, Suspense, useEffect, useMemo, useRef,useLayoutEffect, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Html, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import type { Look } from "@/lib/look";
import { MODEL_PATHS, toModelLook, type MaterialKey, type ModelColors } from "./modelLook";
import { log } from "console";

type Props = {
  look: Look;
  yaw: number;
  onYaw: (yaw: number | ((current: number) => number)) => void;
  closeUp: boolean;
  entering: boolean;
};

type ColorMaterial = THREE.Material & { color: THREE.Color };

function hasColor(material: THREE.Material): material is ColorMaterial {
  return (material as ColorMaterial).color instanceof THREE.Color;
}
function getMaterialKey(name: string): string {
  const n = name.toLowerCase();

  if (n.includes("eyebrow") || n.includes("brow")) return "brows";
  if (n.includes("hair")) return "hair";
  if (n.includes("skin")) return "skin";
  if (n.includes("iris")) return "eyes";
  if (n.includes("shirt")) return "shirt";
  if (n.includes("top")) return "top";
  if (n.includes("trousers") || n.includes("pants") || n.includes("bottom")) return "trousers";
  if (n.includes("shoe") || n.includes("boot")) return "shoes";

  return n.replace(/\.\d+$/, "");
}
function setRelaxedPose(model: THREE.Object3D) {
  const skeletons = new Set<THREE.Skeleton>();
  const rotatedBones = new Set<THREE.Bone>();

  model.traverse((child) => {
    const mesh = child as THREE.SkinnedMesh;

    if (mesh.isSkinnedMesh) {
      skeletons.add(mesh.skeleton);
    }
  });

  model.updateWorldMatrix(true, true);

  const bonePairs = [
    ["J_Bip_L_UpperArm", "J_Bip_L_LowerArm"],
    ["J_Bip_R_UpperArm", "J_Bip_R_LowerArm"],
  ];

  skeletons.forEach((skeleton) => {
    bonePairs.forEach(([upperName, lowerName]) => {
      const upper = skeleton.getBoneByName(upperName);
      const lower = skeleton.getBoneByName(lowerName);

      if (!upper || !lower || !upper.parent) return;
      if (rotatedBones.has(upper)) return;

      const shoulder = upper.getWorldPosition(
        new THREE.Vector3()
      );

      const elbow = lower.getWorldPosition(
        new THREE.Vector3()
      );

      const side = Math.sign(elbow.x - shoulder.x);

      const currentDirection = elbow
        .clone()
        .sub(shoulder)
        .normalize();

      const targetDirection = new THREE.Vector3(
        side * 0.12,
        -0.5,
        0
      ).normalize();

      const parentRotation = upper.parent
        .getWorldQuaternion(new THREE.Quaternion())
        .invert();

      currentDirection.applyQuaternion(parentRotation);
      targetDirection.applyQuaternion(parentRotation);

      const rotation = new THREE.Quaternion()
        .setFromUnitVectors(
          currentDirection,
          targetDirection
        );

      upper.quaternion.premultiply(rotation);
      upper.updateMatrix();

      rotatedBones.add(upper);

      model.updateWorldMatrix(true, true);

      console.log("Arm rotated:", upper.name);
    });
  });

  model.updateMatrixWorld(true);

  skeletons.forEach((skeleton) => {
    skeleton.update();
  });
}

function Character({
  modelPath, colors, scale, yaw, name, closeUp, entering,
}: {
  modelPath: string;
  colors: ModelColors;
  scale: number;
  yaw: number;
  name: string;
  closeUp: boolean;
  entering: boolean;
}) {
  const { scene } = useGLTF(modelPath);
  const group = useRef<THREE.Group>(null);
  const invalidate = useThree((state) => state.invalidate);
  const modelSlot = useRef<THREE.Group>(null);
  const { model, materials } = useMemo(() => {
    const object = clone(scene);
  
    // Hide the cat ears only for the female character
    if (modelPath === MODEL_PATHS.her) {
      const hiddenMeshes = new Set([
        "Hair001baked",
        "Hair001baked_1",
        "Hair001baked_2",
        "Hair001baked_3",
        "Hair001baked_4",
        "Hair001baked_5",
      ]);
  
      object.traverse((child) => {
        if (hiddenMeshes.has(child.name)) {
          child.visible = false;
        }
      });
    }
  
    // Character materials for colour customization
    const materials: {
      material: THREE.Material;
      key: string;
      original?: THREE.Color;
      originalMap?: THREE.Texture | null;
    }[] = [];
  
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
  
      const copy = (source: THREE.Material) => {
        const material = source.clone();
  
        materials.push({
          material,
          key: getMaterialKey(material.name),
          original: hasColor(material)
            ? material.color.clone()
            : undefined,
          originalMap: (material as THREE.MeshStandardMaterial).map ?? null,
        });
  
        return material;
      };
  
      child.material = Array.isArray(child.material)
        ? child.material.map(copy)
        : copy(child.material);
    });
  
    // Calculate character dimensions
    object.updateMatrixWorld(true);
  
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const height = box.getSize(new THREE.Vector3()).y;
  
    const container = new THREE.Group();
  
    container.add(object);
  
    // Center character and align feet with the ground
    object.position.sub(
      new THREE.Vector3(center.x, box.min.y, center.z)
    );
  
    // Normalize character height
    container.scale.setScalar(
      1.8 / Math.max(height, 0.01)
    );
  
    return {
      model: container,
      materials,
    };
  }, [scene, modelPath]);
  const { camera, gl } = useThree();

useEffect(() => {
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  const removeMesh = (event: PointerEvent) => {
    if (!event.shiftKey) return;

    const rect = gl.domElement.getBoundingClientRect();

    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) return;

    mouse.x =
      ((event.clientX - rect.left) / rect.width) * 2 - 1;

    mouse.y =
      -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);

    const intersects = raycaster
      .intersectObject(model, true)
      .filter((hit) => hit.object.visible);

    if (intersects.length > 0) {
      const mesh = intersects[0].object;

      console.log("Selected mesh:", mesh.name);

      mesh.visible = false;

      invalidate();
    }
  };

  window.addEventListener("pointerdown", removeMesh, true);

  return () => {
    window.removeEventListener(
      "pointerdown",
      removeMesh,
      true
    );
  };
}, [model, camera, gl, invalidate]);
  useLayoutEffect(() => {
    const slot = modelSlot.current;
  
    if (!slot) return;
  
    slot.clear();
    slot.add(model);
  
    // Apply pose after adding the character
    setRelaxedPose(model);
  
    invalidate();
  
    return () => {
      slot.remove(model);
      invalidate();
    };
  }, [model, invalidate]);
  useEffect(() => {
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const materials = Array.isArray(child.material)
          ? child.material
          : [child.material];
  
        materials.forEach((material) => {
          console.log("SDSDS",child.name, material.name);
        });
      }
    });
  }, [scene]);
  useEffect(() => {
    materials.forEach(({ material, key, original, originalMap }) => {
      if (!original || !hasColor(material)) return;
      const colored = material as THREE.MeshStandardMaterial;
      material.color.copy(original);
      colored.map = originalMap ?? null;

      const selected = colors[key as MaterialKey];
      if (selected) {
        material.color.set(selected);

        // The male trousers/shoes textures are baked in very dark colours.
        // Removing only their base-colour map lets the chosen swatch show
        // accurately; any normal/roughness maps remain untouched.
        if (key === "trousers" || key === "shoes") {
          colored.map = null;
        }
      }
      colored.needsUpdate = true;
    });
    invalidate();
  }, [colors, materials, invalidate]);

  useEffect(() => () => materials.forEach(({ material }) => material.dispose()), [materials]);

  // A demand-rendered canvas is idle between interactions. Explicitly wake
  // the frame loop when a React prop changes, even with no Three.js prop change.
  useEffect(() => {
    invalidate();
  }, [yaw, scale, entering, invalidate]);

  useFrame((state, delta) => {
    if (!group.current) return;
    const dt = Math.min(delta || 1 / 60, 0.05);
    const nextYaw = entering ? Math.PI : yaw;
    group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, nextYaw, 12, dt);
    const nextScale = THREE.MathUtils.damp(group.current.scale.x, scale, 9, dt);
    group.current.scale.setScalar(nextScale);

    if (Math.abs(group.current.rotation.y - nextYaw) > 0.001 ||
        Math.abs(nextScale - scale) > 0.001) state.invalidate();
  });

  return (
    <group ref={group}>
      <group ref={modelSlot} dispose={null} />
      {typeof name === "string" && name.trim() && !closeUp && (
        <Html position={[0, 1.91, 0]} center zIndexRange={[2, 0]} style={{ pointerEvents: "none" }}>
          <span className="whitespace-nowrap rounded-full bg-black/60 px-3 py-1 text-xs text-white">
            {name.trim()}
          </span>
        </Html>
      )}
    </group>
  );
}

function CameraRig({ closeUp, scale }: { closeUp: boolean; scale: number }) {
  const target = useRef(new THREE.Vector3(0, 0.93, 0));
  const invalidate = useThree((state) => state.invalidate);

  // closeUp is React state, so explicitly request a frame to begin the tween.
  // Subsequent frames are requested until the camera reaches the new position.
  useEffect(() => {
    invalidate();
  }, [closeUp, scale, invalidate]);

  useFrame(({ camera, invalidate }, delta) => {
    const dt = Math.min(delta || 1 / 60, 0.05);
    const focus = (closeUp ? 1.52 : 0.94) * scale;
    const distance = closeUp ? 1.2 : 3.7 * Math.max(1, scale);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, focus + 0.06, 8, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, distance, 8, dt);
    target.current.y = THREE.MathUtils.damp(target.current.y, focus, 8, dt);
    camera.lookAt(target.current);
    if (
      Math.abs(camera.position.z - distance) > 0.001 ||
      Math.abs(camera.position.y - (focus + 0.06)) > 0.001 ||
      Math.abs(target.current.y - focus) > 0.001
    ) {
      invalidate();
    }
  });
  return null;
}

class PreviewBoundary extends Component<{ children: ReactNode; modelPath: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(previous: Readonly<{ children: ReactNode; modelPath: string }>) {
    if (this.state.failed && previous.modelPath !== this.props.modelPath) {
      this.setState({ failed: false });
    }
  }
  render() {
    if (this.state.failed) return (
      <div className="absolute inset-0 grid place-items-center p-8 text-center">
        <div className="rounded-xl bg-white/90 p-4 text-sm text-[#2c2926]">
          Could not load this character. Check that <strong>public{this.props.modelPath}</strong> exists.
        </div>
      </div>
    );
    return this.props.children;
  }
}

export default function LookCanvas({ look, yaw, onYaw, closeUp, entering }: Props) {
  const character = useMemo(() => toModelLook(look), [look]);
  
  const drag = useRef<{ id: number; x: number } | null>(null);

  return (
    <div className="absolute inset-0 isolate overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[#e6ded1] bg-cover bg-center"
        style={{ backgroundImage: "url('/textures/museum-entrance.webp')" }}
      />
      <div className="absolute inset-x-0 top-[5dvh] bottom-[49dvh] lg:inset-y-[6dvh] lg:right-[390px]">
        <PreviewBoundary modelPath={character.model}>
          <Canvas
            frameloop="always"
            dpr={[1, 1.5]}
            camera={{ position: [0, 1, 3.7], fov: 33, near: 0.05, far: 40 }}
            gl={{ alpha: true, antialias: true }}
            style={{ pointerEvents: "none" }}
            fallback={<p className="p-4">WebGL is not available in this browser.</p>}
          >
            <ambientLight intensity={1.2} />
            <hemisphereLight args={["#fff5e2", "#82766d", 1.5]} />
            <directionalLight position={[-3, 5, 5]} intensity={2.2} color="#fff1db" />
            <directionalLight position={[3, 2, -3]} intensity={1.1} color="#ffffff" />
            <Suspense fallback={null}>
            <Character
  modelPath={character.model}
  colors={character.colors}
  scale={character.scale}
  yaw={yaw}
  name={look.name}
  closeUp={closeUp}
  entering={entering}
/>
              <ContactShadows key={character.avatar} position={[0, 0.004, 0]} scale={3.2} opacity={0.46} blur={2.4} far={2} resolution={256} frames={1} />
            </Suspense>
            <CameraRig closeUp={closeUp} scale={character.scale} />
          </Canvas>
        </PreviewBoundary>

        {/* Separate pointer surface prevents the Canvas event manager from
            competing with React over pointer capture. UI buttons remain above it. */}
        <div
          aria-label="Drag to rotate the character"
          className="absolute inset-0 z-10 cursor-grab touch-none select-none active:cursor-grabbing"
          style={{ touchAction: "none" }}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0 || entering) return;
            event.preventDefault();
            drag.current = { id: event.pointerId, x: event.clientX };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const active = drag.current;
            if (!active || active.id !== event.pointerId || entering) return;
            const delta = event.clientX - active.x;
            active.x = event.clientX;
            onYaw((current) => current + delta * 0.012);
          }}
          onPointerUp={(event) => {
            if (drag.current?.id === event.pointerId) drag.current = null;
          }}
          onPointerCancel={() => { drag.current = null; }}
          onLostPointerCapture={() => { drag.current = null; }}
        />
      </div>
    </div>
  );
}

useGLTF.preload(MODEL_PATHS.him);
useGLTF.preload(MODEL_PATHS.her);
