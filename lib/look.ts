export type PersonId = "kai" | "mira";
export type HeightId = "short" | "average" | "tall";

export type CategoryId =
  | "skin"
  | "hair"
  | "eyes"
  | "brows"
  | "shirt"
  | "waistcoat"
  | "top"
  | "trousers"
  | "shoes";

export type Look = {
  person: PersonId;
  height: HeightId;
  skin: string;
  hairStyle: string;
  hairColor: string;
  eyes: string;
  brows: string;
  top: string;
  vest: string;
  trousers: string;
  shoes: string;
  name: string;
};

export type Swatch = {
  id: string;
  label: string;
  color: string;
  slash?: boolean;
};

export const HEIGHT_SCALE: Record<HeightId, number> = {
  short: 0.9,
  average: 1,
  tall: 1.1,
};

export const skinSwatches: Swatch[] = [
  { id: "original", label: "Original", color: "#f0c4ab", slash: true },
  { id: "sand", label: "Sand", color: "#e4b08c" },
  { id: "honey", label: "Honey", color: "#c68642" },
  { id: "sienna", label: "Sienna", color: "#8d5524" },
  { id: "umber", label: "Umber", color: "#5c3a28" },
];

export const hairColors: Swatch[] = [
  { id: "brown", label: "Brown", color: "#4a3428" },
  { id: "black", label: "Black", color: "#1c1a19" },
  { id: "auburn", label: "Auburn", color: "#7a3b24" },
  { id: "blonde", label: "Blonde", color: "#c6a15b" },
  { id: "chestnut", label: "Chestnut", color: "#6b4a32" },
];

export const eyeSwatches: Swatch[] = [
  { id: "brown", label: "Brown", color: "#5c3b2e" },
  { id: "hazel", label: "Hazel", color: "#8a6a3b" },
  { id: "green", label: "Green", color: "#3e6b4e" },
  { id: "blue", label: "Blue", color: "#3d6494" },
  { id: "dark", label: "Dark", color: "#1a1a1a" },
];

export const kaiHairStyles = [
  { id: "crop", label: "Crop" },
  { id: "side", label: "Side" },
  { id: "wavy", label: "Wavy" },
];

export const miraHairStyles = [
  { id: "long", label: "Long" },
  { id: "bob", label: "Bob" },
  { id: "pony", label: "Tie" },
];

export const kaiShirts: Swatch[] = [
  { id: "teal", label: "Teal", color: "#2f6f73" },
  { id: "white", label: "White", color: "#f4f1ea" },
  { id: "navy", label: "Navy", color: "#243456" },
  { id: "black", label: "Black", color: "#1e1e1e" },
  { id: "cream", label: "Cream", color: "#efe4d0" },
];

export const kaiVests: Swatch[] = [
  { id: "taupe", label: "Taupe", color: "#8d7f6c" },
  { id: "charcoal", label: "Charcoal", color: "#3e4450" },
  { id: "navy", label: "Navy", color: "#2c3c58" },
  { id: "olive", label: "Olive", color: "#5e6249" },
  { id: "none", label: "None", color: "#f3eee6", slash: true },
];

export const kaiTrousers: Swatch[] = [
  { id: "slate", label: "Slate", color: "#4d5562" },
  { id: "navy", label: "Navy", color: "#2a3346" },
  { id: "black", label: "Black", color: "#242424" },
  { id: "brown", label: "Brown", color: "#5c4636" },
];

export const miraTops: Swatch[] = [
  { id: "cream", label: "Cream", color: "#efe6d4" },
  { id: "white", label: "White", color: "#f7f5f0" },
  { id: "sage", label: "Sage", color: "#c5c8b4" },
  { id: "black", label: "Black", color: "#222222" },
  { id: "blush", label: "Blush", color: "#e4cfc4" },
];

export const miraTrousers: Swatch[] = [
  { id: "rust", label: "Rust", color: "#a85a3a" },
  { id: "black", label: "Black", color: "#2a2422" },
  { id: "navy", label: "Navy", color: "#2c3a4e" },
  { id: "cream", label: "Cream", color: "#e6d9c4" },
];

export const shoeSwatches: Swatch[] = [
  { id: "brown", label: "Brown", color: "#6b4632" },
  { id: "black", label: "Black", color: "#222222" },
  { id: "tan", label: "Tan", color: "#b08968" },
];

export const browSwatches = hairColors;

const byId = (list: Swatch[]) =>
  Object.fromEntries(list.map((swatch) => [swatch.id, swatch.color]));

export const skinHex = byId(skinSwatches);
export const hairHex = byId(hairColors);
export const eyeHex = byId(eyeSwatches);
export const shirtHex = byId(kaiShirts);
export const vestHex = byId(kaiVests);
export const kaiTrouserHex = byId(kaiTrousers);
export const topHex = byId(miraTops);
export const miraTrouserHex = byId(miraTrousers);
export const shoeHex = byId(shoeSwatches);

export function defaultLook(person: PersonId, name = ""): Look {
  if (person === "mira") {
    return {
      person,
      height: "average",
      skin: "original",
      hairStyle: "long",
      hairColor: "black",
      eyes: "brown",
      brows: "black",
      top: "cream",
      vest: "none",
      trousers: "rust",
      shoes: "brown",
      name,
    };
  }

  return {
    person: "kai",
    height: "average",
    skin: "original",
    hairStyle: "wavy",
    hairColor: "brown",
    eyes: "brown",
    brows: "brown",
    top: "teal",
    vest: "taupe",
    trousers: "slate",
    shoes: "brown",
    name,
  };
}

export function categoriesFor(person: PersonId): { id: CategoryId; label: string }[] {
  if (person === "kai") {
    return [
      { id: "skin", label: "Skin" },
      { id: "hair", label: "Hair" },
      { id: "eyes", label: "Eyes" },
      { id: "brows", label: "Brows" },
      { id: "shirt", label: "Shirt" },
      { id: "waistcoat", label: "Waistcoat" },
      { id: "trousers", label: "Trousers" },
      { id: "shoes", label: "Shoes" },
    ];
  }

  return [
    { id: "skin", label: "Skin" },
    { id: "hair", label: "Hair" },
    { id: "eyes", label: "Eyes" },
    { id: "brows", label: "Brows" },
    { id: "top", label: "Top" },
    { id: "trousers", label: "Trousers" },
    { id: "shoes", label: "Shoes" },
  ];
}

export function sectionTitle(category: CategoryId) {
  switch (category) {
    case "skin":
      return "Skin tone";
    case "hair":
      return "Hair";
    case "eyes":
      return "Eyes";
    case "brows":
      return "Brows";
    case "shirt":
      return "Shirt";
    case "waistcoat":
      return "Waistcoat";
    case "top":
      return "Top";
    case "trousers":
      return "Trousers";
    case "shoes":
      return "Shoes";
  }
}

export const LOOK_STORAGE_KEY = "our-museum-look";

export function readLook(raw: string | null): Look | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<Look>;
    if (value.person !== "kai" && value.person !== "mira") return null;
    return { ...defaultLook(value.person), ...value, person: value.person };
  } catch {
    return null;
  }
}
