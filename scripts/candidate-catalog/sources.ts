import type { CandidateRecord } from "../../src/types/candidate-catalog";

export type CandidateSource = {
  id: string;
  domain: string;
  url?: string;
  parser?: "shopify" | "html" | "shopify-collection" | "html-collection";
  productLinkSelector?: string;
  context?: {
    merchant: string;
    currency: string;
    category: CandidateRecord["product"]["category"];
  };
  load?: () => Promise<Iterable<CandidateRecord> | CandidateRecord[]>;
};

export const approvedSources: CandidateSource[] = [
  { id: "role4-dice-accessories", domain: "role4initiative.com", url: "https://role4initiative.com/collections/dice-accessories/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Role 4 Initiative", currency: "USD", category: "dice-accessories" } },
  { id: "diehard-dice-trays", domain: "dieharddice.com", url: "https://www.dieharddice.com/collections/dice-trays/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Die Hard Dice", currency: "USD", category: "dice-accessories" } },
  { id: "dragon-shield-boxes", domain: "dragonshield.com", url: "https://www.dragonshield.com/collections/boxes/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Dragon Shield", currency: "USD", category: "card-game-tools" } },
  { id: "vaultx-deck-boxes", domain: "us.vaultx.com", url: "https://us.vaultx.com/collections/deck-boxes/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Vault X", currency: "USD", category: "card-game-tools" } },
  { id: "forged-card-storage", domain: "forgedgaming.com", url: "https://forgedgaming.com/collections/card-storage-organization/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Forged Gaming", currency: "USD", category: "card-game-tools" } },
  { id: "role4-screens-towers", domain: "role4initiative.com", url: "https://role4initiative.com/collections/screens-and-towers/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Role 4 Initiative", currency: "USD", category: "game-night-accessories" } },
  { id: "forged-dice-towers", domain: "forgedgaming.com", url: "https://forgedgaming.com/collections/dice-towers/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Forged Gaming", currency: "USD", category: "game-night-accessories" } },
  { id: "role4-games", domain: "role4initiative.com", url: "https://role4initiative.com/collections/types/products.json?q=games&limit=250", parser: "shopify-collection", context: { merchant: "Role 4 Initiative", currency: "USD", category: "game-night-accessories" } },
  { id: "forged-player-gm", domain: "forgedgaming.com", url: "https://forgedgaming.com/collections/player-gm-accessories/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Forged Gaming", currency: "USD", category: "rpg-accessories" } },
  { id: "role4-dungeon-tiles", domain: "role4initiative.com", url: "https://role4initiative.com/collections/dungeon-tiles/products.json?limit=250", parser: "shopify-collection", context: { merchant: "Role 4 Initiative", currency: "USD", category: "rpg-accessories" } },
  { id: "battlefoam-custom-trays", domain: "us.battlefoam.com", url: "https://us.battlefoam.com/custom-foam-trays/", parser: "html-collection", productLinkSelector: ".card-title", context: { merchant: "Battle Foam", currency: "USD", category: "miniature-gaming-accessories" } },
  { id: "battlefoam-tray-kits", domain: "us.battlefoam.com", url: "https://us.battlefoam.com/foam-tray-kits/", parser: "html-collection", productLinkSelector: ".card-title", context: { merchant: "Battle Foam", currency: "USD", category: "miniature-gaming-accessories" } },
  { id: "battlefoam-troop-trays", domain: "us.battlefoam.com", url: "https://us.battlefoam.com/troop-foam-trays-2/", parser: "html-collection", productLinkSelector: ".card-title", context: { merchant: "Battle Foam", currency: "USD", category: "miniature-gaming-accessories" } },
];

export const proposedSources: CandidateSource[] = [
  { id: "fanroll-dice-trays", domain: "www.fanrolldice.com", url: "https://www.fanrolldice.com/collections/dice-tray", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "FanRoll", currency: "USD", category: "dice-accessories" } },
  { id: "fanroll-dice-bags", domain: "www.fanrolldice.com", url: "https://www.fanrolldice.com/collections/dice-bags", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "FanRoll", currency: "USD", category: "rpg-accessories" } },
  { id: "ultimate-guard-card-cases", domain: "ultimateguard.com", url: "https://ultimateguard.com/en/Card-Cases/", parser: "html-collection", productLinkSelector: "a.product-name", context: { merchant: "Ultimate Guard", currency: "USD", category: "card-game-tools" } },
  { id: "broken-token-card-holders", domain: "thebrokentoken.com", url: "https://thebrokentoken.com/collections/card-holders", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Broken Token", currency: "USD", category: "card-game-tools" } },
  { id: "broken-token-dice-towers", domain: "thebrokentoken.com", url: "https://thebrokentoken.com/collections/dice-towers", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Broken Token", currency: "USD", category: "game-night-accessories" } },
  { id: "army-painter-tools", domain: "thearmypainter.com", url: "https://thearmypainter.com/collections/tools", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Army Painter", currency: "USD", category: "miniature-gaming-accessories" } },
  { id: "army-painter-brush-sets", domain: "thearmypainter.com", url: "https://thearmypainter.com/collections/brush-sets", parser: "html-collection", productLinkSelector: "a[href*='/products/']", context: { merchant: "The Army Painter", currency: "USD", category: "miniature-gaming-accessories" } },
];
