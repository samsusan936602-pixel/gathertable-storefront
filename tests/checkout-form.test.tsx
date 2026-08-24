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
const stripe = vi.hoisted(() => ({
  loadStripe: vi.fn(),
  mount: vi.fn(),
  destroy: vi.fn(),
}));

vi.mock("@/components/store-provider", () => ({ useStore: () => store }));
vi.mock("@stripe/stripe-js", () => ({ loadStripe: stripe.loadStripe }));

describe("CheckoutForm readiness", () => {
  beforeEach(() => {
    store.lines = [];
    store.subtotal = 0;
    store.hydrated = true;
    store.clear.mockReset();
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = "pk_test_123";
    stripe.loadStripe.mockReset();
    stripe.mount.mockReset();
    stripe.destroy.mockReset();
    stripe.loadStripe.mockResolvedValue({
      createEmbeddedCheckoutPage: vi.fn().mockResolvedValue({
        mount: stripe.mount,
        destroy: stripe.destroy,
      }),
    });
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

  it("loads embedded Stripe Checkout and keeps the order summary when the cart has items", async () => {
    store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    store.subtotal = 3999;
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ clientSecret: "cs_live_secret_123" }) });
    vi.stubGlobal("fetch", fetch);
    render(<CheckoutForm />);

    expect(screen.getByRole("heading", { name: "Complete your order" })).toBeInTheDocument();
    expect(screen.getByLabelText("Stripe secure payment form")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Email" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Card number" })).not.toBeInTheDocument();
    expect(screen.getByText(/Dice Tray/)).toBeInTheDocument();
    expect(screen.getByText("Shipping").parentElement).toHaveTextContent("$6.95");
    expect(screen.getByText("Total").parentElement).toHaveTextContent("$46.94");
    expect(screen.queryByText(/demo|test|production/i)).not.toBeInTheDocument();
    await vi.waitFor(() => expect(stripe.loadStripe).toHaveBeenCalled());
    expect(fetch).toHaveBeenCalledWith("/api/checkout/", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ lines: [{ productId: "tray", variantId: "walnut", quantity: 1 }] });
    await vi.waitFor(() => expect(stripe.mount).toHaveBeenCalledWith("#stripe-embedded-checkout"));
  });

});
