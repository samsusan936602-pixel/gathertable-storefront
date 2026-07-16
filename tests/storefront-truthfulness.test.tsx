import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Home from "@/app/page";
import { StoreProvider } from "@/components/store-provider";
import { Header } from "@/components/header";
import { policies } from "@/lib/policies";

afterEach(cleanup);

describe("configured merchant claims", () => {
  it("renders shipping and return promises with default merchant configuration", async () => {
    render(<StoreProvider><Header/>{await Home()}</StoreProvider>);

    expect(screen.getAllByText(/Free shipping from \$75\.00/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/7-day returns/).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/30-day returns/)).not.toBeInTheDocument();
  });

  it("publishes the approved shipping operations without unconfigured carrier claims", () => {
    expect(policies.shipping.sections).toContainEqual(["Shipping charges", "Standard shipping is $6.95 for orders below $75.00. Orders of $75.00 or more receive free Standard shipping."]);
    expect(policies.shipping.sections).toContainEqual(["Address changes", "Contact customer service as soon as possible to request an address change. Changes cannot be guaranteed after an order begins processing."]);
    expect(policies.shipping.sections).toContainEqual(["Order status and tracking", "Carrier tracking numbers are not currently available. You can check your order status using Track order."]);
    expect(policies.shipping.sections).toContainEqual(["Shipping delays", "If we cannot ship within the stated processing and delivery timeframe, we will notify you of the delay and give you the choice to agree to the delay or cancel the unshipped portion of the order for a prompt refund."]);
    expect(policies.shipping.sections).toContainEqual(["Missing parcels", "If an order is marked delivered or has not arrived after the delivery estimate, contact customer service with your order number so we can review the shipment."]);
    expect(policies.shipping.sections).toContainEqual(["International orders", "We currently ship only within the United States. International shipping, duties, and taxes are not available."]);
  });
});
