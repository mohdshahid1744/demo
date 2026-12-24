import {
    browSwatches,
    eyeSwatches,
    kaiShirts,
    kaiTrousers,
    kaiVests,
    miraTops,
    miraTrousers,
    shoeSwatches,
    skinSwatches,
    type Look,
    type Swatch,
  } from "@/lib/look";
  
  export const MODEL_PATHS = {
    him: "/models/him.glb",
    her: "/models/her.glb",
  } as const;
  
  export type AvatarId = keyof typeof MODEL_PATHS;
  export type MaterialKey =
    | "skin"
    | "hair"
    | "eyes"
    | "brows"
    | "top"
    | "waistcoat"
    | "trousers"
    | "shoes";
  
  export type ModelColors = Partial<Record<MaterialKey, string>>;
  
  const HEIGHT_SCALE = { short: 0.9, average: 1, tall: 1.08 } as const;
  const HEIGHT_LABEL = { short: "Short", average: "Average", tall: "Tall" } as const;
  
  // Look stores swatch IDs, not hex colors. Resolve an ID before applying it.
  function resolveColor(id: string, swatches: readonly Swatch[]): string | undefined {
    const swatch = swatches.find((item) => item.id === id);
    if (!swatch || swatch.slash || /^original$/i.test(swatch.id)) return undefined;
    const color = swatch.color;
    // A CSS gradient cannot be used as a Three.js material color.
    if (typeof color !== "string" || !/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(color)) return undefined;
    return color;
  }
  
  export function toModelLook(look: Look) {
    const isKai = look.person === "kai";
    const avatar: AvatarId = isKai ? "him" : "her";
  
    // These keys match the named materials in your existing GLB models.
    const candidates: ModelColors = {
      skin: resolveColor(look.skin, skinSwatches),
      hair: resolveColor(look.hairColor, browSwatches),
      eyes: resolveColor(look.eyes, eyeSwatches),
      brows: resolveColor(look.brows, browSwatches),
      top: resolveColor(look.top, isKai ? kaiShirts : miraTops),
      waistcoat: isKai ? resolveColor(look.vest, kaiVests) : undefined,
      trousers: resolveColor(look.trousers, isKai ? kaiTrousers : miraTrousers),
      shoes: resolveColor(look.shoes, shoeSwatches),
    };
    const colors: ModelColors = {};
    for (const key of Object.keys(candidates) as MaterialKey[]) {
      const value = candidates[key];
      if (value) colors[key] = value;
    }
    return {
      avatar,
      model: MODEL_PATHS[avatar],
      name: look.name.trim() || (isKai ? "Kai" : "Mira"),
      height: HEIGHT_LABEL[look.height],
      scale: HEIGHT_SCALE[look.height],
      colors,
    };
  }
  