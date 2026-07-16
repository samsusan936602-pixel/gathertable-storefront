export type ShippingPricing = {
  standardShippingCents: number;
  freeShippingThreshold: number | null;
};

export function calculateShippingCents(subtotalCents: number, pricing: ShippingPricing): number {
  if (pricing.freeShippingThreshold !== null && subtotalCents >= pricing.freeShippingThreshold * 100) {
    return 0;
  }

  return pricing.standardShippingCents;
}
