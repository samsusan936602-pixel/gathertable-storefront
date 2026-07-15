import type { InventoryService, ProductAvailability } from "../types";

/**
 * Simulated inventory: every catalog product is available. A production
 * adapter replaces this with live stock lookups.
 */
export class SimulatedInventoryService implements InventoryService {
  async availability(productId: string): Promise<ProductAvailability> {
    return { productId, status: "in-stock" };
  }
}
