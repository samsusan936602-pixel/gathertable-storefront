import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutForm } from "@/components/checkout-form";

const store = vi.hoisted(() => ({
  lines: [] as Array<{
    productId: string; variantId: string; title: string; variant: string;
    price: number; quantity: number; image: string;
  }>,
  subtotal: 0,
  hydrated: true,
  clear: vi.fn(),
}));
vi.mock("@/components/store-provider", () => ({ useStore: () => store }));

describe("CheckoutForm readiness", () => {
  beforeEach(() => {
    store.lines = [];
    store.subtotal = 0;
    store.hydrated = true;
    store.clear.mockReset();
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("shows only a restoring state before cart hydration", () => {
    store.hydrated = false;
    render(<CheckoutForm />);
    expect(screen.getByRole("status")).toHaveTextContent("Restoring your cart");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps an empty cart out of the checkout flow", () => {
    render(<CheckoutForm />);
    expect(screen.getByRole("heading", { name: "Your cart is empty" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse accessories" })).toHaveAttribute("href", "/shop");
    expect(screen.queryByText("Shipping")).not.toBeInTheDocument();
    expect(screen.queryByText("Payment")).not.toBeInTheDocument();
  });

  it("keeps the order summary visible while payment options are unavailable", () => {
    store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    store.subtotal = 3999;
    render(<CheckoutForm />);

    expect(screen.getByRole("heading", { name: "Payment options coming soon" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Stripe secure payment form")).not.toBeInTheDocument();
    expect(screen.getByText(/Dice Tray/)).toBeInTheDocument();
    expect(screen.getByText("Shipping").parentElement).toHaveTextContent("$6.95");
    expect(screen.getByText("Total").parentElement).toHaveTextContent("$46.94");
    expect(screen.getByText("Payment options will be available here soon. No payment has been taken.")).toBeInTheDocument();
  });

});
