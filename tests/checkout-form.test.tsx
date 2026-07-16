import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutForm } from "@/components/checkout-form";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));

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
  afterEach(cleanup);

  it("shows only a restoring state before cart hydration", () => {
    store.hydrated = false;
    render(<CheckoutForm />);
    expect(screen.getByRole("status")).toHaveTextContent("Restoring your cart");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps an empty cart out of the checkout flow", () => {
    render(<CheckoutForm />);
    expect(screen.getByRole("heading", { name: "Your cart is empty." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse accessories" })).toHaveAttribute("href", "/shop");
    expect(screen.queryByText("Shipping")).not.toBeInTheDocument();
    expect(screen.queryByText("Payment")).not.toBeInTheDocument();
  });

  it("shows the checkout form when the cart has items", () => {
    store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    store.subtotal = 3999;
    render(<CheckoutForm />);
    expect(screen.getByRole("heading", { name: "Complete your order" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Email" })).toBeInTheDocument();
    expect(screen.getByText(/Dice Tray/)).toBeInTheDocument();
    expect(screen.getByText("Shipping").parentElement).toHaveTextContent("$6.95");
    expect(screen.getByText("Total").parentElement).toHaveTextContent("$46.94");
    expect(screen.queryByText(/demo|test|production/i)).not.toBeInTheDocument();
  });
});
