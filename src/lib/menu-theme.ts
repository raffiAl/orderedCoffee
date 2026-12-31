export type MenuArtKind =
  | "hot-coffee"
  | "iced-coffee"
  | "matcha"
  | "chocolate"
  | "tea"
  | "croissant"
  | "pain-au-chocolat"
  | "cake"
  | "toast";

export type MenuTheme = {
  kind: MenuArtKind;
  card: string;
  ink: string;
  cup: string;
  liquid: string;
  liquidLight: string;
  accent: string;
  variant?: "lemon" | "lychee";
};

export type CategoryIconName = "all" | "coffee" | "iced" | "pastry";

export type CategoryStyle = {
  iconBg: string;
  icon: CategoryIconName;
};

const INK = "#16241c";
const CUP = "#26342c";
const FALLBACK_CATEGORY_COLORS = ["#f3b7b6", "#b9c9f1", "#f2d47b", "#c9d9a2", "#e8bea0"];
const FALLBACK_PRODUCT_PALETTES = [
  { card: "#f3b8b8", liquid: "#b07a57", liquidLight: "#f6e4cc", accent: "#7a4a2f" },
  { card: "#f2c3a7", liquid: "#8d5638", liquidLight: "#f2d6b8", accent: "#4f2d1c" },
  { card: "#cad8a2", liquid: "#85a85b", liquidLight: "#f2f0dd", accent: "#4e6d2f" },
  { card: "#bdcdf2", liquid: "#4a2e21", liquidLight: "#e9d7c5", accent: "#2f1b11" },
  { card: "#f2d27c", liquid: "#e0a23d", liquidLight: "#ffe7a1", accent: "#b47a24" },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function hash(value: string): number {
  let result = 0;
  for (let i = 0; i < value.length; i += 1) {
    result = (result * 31 + value.charCodeAt(i)) >>> 0;
  }
  return result;
}

export function getCategoryStyle(category: string): CategoryStyle {
  const name = normalize(category);

  if (name === "semua" || name === "all") {
    return { iconBg: "#f0b3b7", icon: "all" };
  }
  if (/(non[\s-]?(coffee|kopi)|tea|teh|cold|iced|dingin|\bes\b)/.test(name)) {
    return { iconBg: "#aebff1", icon: "iced" };
  }
  if (/(coffee|kopi|hot|panas)/.test(name)) {
    return { iconBg: "#8fd36d", icon: "coffee" };
  }
  if (/(pantry|pastry|bakery|food|snack|makan|cake|roti)/.test(name)) {
    return { iconBg: "#f2d36f", icon: "pastry" };
  }

  return {
    iconBg: FALLBACK_CATEGORY_COLORS[hash(name) % FALLBACK_CATEGORY_COLORS.length],
    icon: "all",
  };
}

function buildTheme(
  kind: MenuArtKind,
  card: string,
  liquid: string,
  liquidLight: string,
  accent: string,
  variant?: MenuTheme["variant"],
): MenuTheme {
  return { kind, card, ink: INK, cup: CUP, liquid, liquidLight, accent, variant };
}

const PRODUCT_RULES: Array<{ pattern: RegExp; theme: MenuTheme }> = [
  {
    pattern: /(roti bakar|toast)/,
    theme: buildTheme("toast", "#ecc49d", "#d49f62", "#f6d9aa", "#5e3927"),
  },
  {
    pattern: /(pain au chocolat)/,
    theme: buildTheme("pain-au-chocolat", "#f2cf90", "#e0aa5e", "#f8dfae", "#5a3322"),
  },
  {
    pattern: /(croissant|danish|pastry)/,
    theme: buildTheme("croissant", "#f5d889", "#e3ac5c", "#f9dfa5", "#b27634"),
  },
  {
    pattern: /(banana cake|bolu|banana|pisang|cake)/,
    theme: buildTheme("cake", "#f2c7a2", "#cf9557", "#f7e2c3", "#8b5b2d"),
  },
  {
    pattern: /matcha/,
    theme: buildTheme("matcha", "#ccd8a0", "#84a957", "#f4f1df", "#4e6e2f"),
  },
  {
    pattern: /lemon/,
    theme: buildTheme("tea", "#f4d77f", "#e6a233", "#ffe7a1", "#d89a24", "lemon"),
  },
  {
    pattern: /(lychee|leci)/,
    theme: buildTheme("tea", "#f4c4d0", "#e5a6ae", "#fce3e9", "#db7a91", "lychee"),
  },
  {
    pattern: /(chocolate|choco|cokelat|coklat)/,
    theme: buildTheme("chocolate", "#dcb9a2", "#633925", "#f2e4d2", "#3f2417"),
  },
  {
    pattern: /(cold brew|coldbrew)/,
    theme: buildTheme("iced-coffee", "#c5d1f2", "#3d2419", "#c39f85", "#2b1810"),
  },
  {
    pattern: /(americano)/,
    theme: buildTheme("iced-coffee", "#bcccf3", "#4a2e21", "#dfc5ae", "#2f1b11"),
  },
  {
    pattern: /(aren|gula aren|es kopi susu|iced latte|iced coffee)/,
    theme: buildTheme("iced-coffee", "#f4b6a1", "#8a5435", "#f2d6b8", "#4f2d1c"),
  },
  {
    pattern: /cappuccino/,
    theme: buildTheme("hot-coffee", "#f3b8ba", "#b07a57", "#f6e4cc", "#7a4a2f"),
  },
  {
    pattern: /latte/,
    theme: buildTheme("hot-coffee", "#f5c3ad", "#b98a65", "#f8e7d2", "#835236"),
  },
  {
    pattern: /espresso/,
    theme: buildTheme("hot-coffee", "#e9c7a4", "#4a2c1c", "#dfb784", "#2f1b11"),
  },
  {
    pattern: /tubruk/,
    theme: buildTheme("hot-coffee", "#e7c39b", "#5b3622", "#e1be94", "#38200f"),
  },
];

export function getProductTheme(item: { name: string; category: string }): MenuTheme {
  const name = normalize(item.name);
  const category = normalize(item.category);
  const searchable = `${name} ${category}`;

  for (const rule of PRODUCT_RULES) {
    if (rule.pattern.test(searchable)) {
      return rule.theme;
    }
  }

  const palette =
    FALLBACK_PRODUCT_PALETTES[hash(searchable) % FALLBACK_PRODUCT_PALETTES.length];
  const isIced = /(iced|dingin|cold|\bes\b)/.test(searchable);

  if (/(pantry|pastry|bakery|food|snack|roti|kue)/.test(category)) {
    return buildTheme("croissant", palette.card, palette.liquid, palette.liquidLight, palette.accent);
  }
  if (/(non[\s-]?(coffee|kopi)|tea|teh)/.test(searchable)) {
    return buildTheme("tea", palette.card, palette.liquid, palette.liquidLight, palette.accent);
  }
  if (isIced) {
    return buildTheme(
      "iced-coffee",
      palette.card,
      palette.liquid,
      palette.liquidLight,
      palette.accent,
    );
  }

  return buildTheme("hot-coffee", palette.card, palette.liquid, palette.liquidLight, palette.accent);
}
