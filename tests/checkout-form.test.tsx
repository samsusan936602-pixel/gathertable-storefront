import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText("Shipping")).not.toBeInTheDocument();
    expect(screen.queryByText("Payment")).not.toBeInTheDocument();
  });

  it("labels a populated checkout as a demo before collecting details", () => {
    store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    store.subtotal = 3999;
    render(<CheckoutForm />);
    expect(screen.getByText(/interactive checkout demo/i).parentElement).toHaveTextContent(/does not place an order/i);
    expect(screen.getByRole("textbox", { name: "Email" })).toBeInTheDocument();
  });

  it("completes only a clearly labeled demo", async () => {
    store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    store.subtotal = 3999;
    const user = userEvent.setup();
    render(<CheckoutForm />);

    await user.type(screen.getByRole("textbox", { name: "Email" }), "player@example.com");
    await user.type(screen.getByRole("textbox", { name: "First name" }), "Alex");
    await user.type(screen.getByRole("textbox", { name: "Last name" }), "Morgan");
    await user.type(screen.getByRole("textbox", { name: "Address" }), "123 Game Night Ave");
    await user.type(screen.getByRole("textbox", { name: "City" }), "Denver");
    await user.type(screen.getByRole("textbox", { name: "State" }), "CO");
    await user.type(screen.getByRole("textbox", { name: "ZIP" }), "80202");
    await user.click(screen.getByRole("button", { name: "Continue to delivery" }));
    await user.click(screen.getByRole("button", { name: "Continue to payment" }));

    expect(screen.getByRole("button", { name: /complete checkout demo/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Card number"), "4242 4242 4242 4242");
    await user.type(screen.getByLabelText("Expiration"), "12 / 30");
    await user.type(screen.getByLabelText("Security code"), "123");
    await user.type(screen.getByLabelText("Name on card"), "Alex Morgan");
    await user.click(screen.getByRole("button", { name: /complete checkout demo/i }));

    expect(store.clear).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Demo complete." })).toBeInTheDocument();
    expect(screen.getByText(/no order was created/i)).toHaveTextContent(/no inventory was reserved/i);
    expect(screen.queryByText(/GT-DEMO|on the way/i)).not.toBeInTheDocument();
  }, 15_000);
});
