import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
    navigation.push.mockReset();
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

  it("does not send shipping cents from the client", async () => {
    store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    store.subtotal = 3999;
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ order: { orderNumber: "GTH-TEST" }, viewerCanAccessOrder: false }) });
    vi.stubGlobal("fetch", fetch);
    render(<CheckoutForm />);

    const values: Array<[HTMLElement, string]> = [
      [screen.getByRole("textbox", { name: "Email" }), "alex@example.com"],
      [screen.getByRole("textbox", { name: "First name" }), "Alex"],
      [screen.getByRole("textbox", { name: "Last name" }), "Morgan"],
      [screen.getByRole("textbox", { name: "Address" }), "123 Game Night Ave"],
      [screen.getByRole("textbox", { name: "City" }), "Denver"],
      [screen.getByRole("textbox", { name: "State" }), "CO"],
      [screen.getByRole("textbox", { name: "ZIP" }), "80202"],
      [screen.getByRole("textbox", { name: "Name on card" }), "Alex Morgan"],
      [screen.getByRole("textbox", { name: "Card number" }), "4111 1111 1111 1111"],
      [screen.getByRole("spinbutton", { name: "Month" }), "12"],
      [screen.getByRole("spinbutton", { name: "Year" }), "2027"],
      [screen.getByRole("textbox", { name: "CVC" }), "123"],
    ];
    values.forEach(([input, value]) => fireEvent.change(input, { target: { value } }));
    fireEvent.submit(screen.getByRole("button", { name: "Place order" }).closest("form")!);

    expect(fetch).toHaveBeenCalledOnce();
    const [, request] = fetch.mock.calls[0];
    expect(JSON.parse(request.body)).not.toHaveProperty("shippingCents");
    await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/order/received/"));
  });

  it("takes an authenticated buyer to their owner-scoped order confirmation", async () => {
    store.lines = [{ productId: "tray", variantId: "walnut", title: "Dice Tray", variant: "Walnut", price: 3999, quantity: 1, image: "/tray.jpg" }];
    store.subtotal = 3999;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ order: { orderNumber: "GTH-TEST" }, viewerCanAccessOrder: true }) }));
    render(<CheckoutForm />);

    const values: Array<[HTMLElement, string]> = [
      [screen.getByRole("textbox", { name: "Email" }), "alex@example.com"],
      [screen.getByRole("textbox", { name: "First name" }), "Alex"],
      [screen.getByRole("textbox", { name: "Last name" }), "Morgan"],
      [screen.getByRole("textbox", { name: "Address" }), "123 Game Night Ave"],
      [screen.getByRole("textbox", { name: "City" }), "Denver"],
      [screen.getByRole("textbox", { name: "State" }), "CO"],
      [screen.getByRole("textbox", { name: "ZIP" }), "80202"],
      [screen.getByRole("textbox", { name: "Name on card" }), "Alex Morgan"],
      [screen.getByRole("textbox", { name: "Card number" }), "4111 1111 1111 1111"],
      [screen.getByRole("spinbutton", { name: "Month" }), "12"],
      [screen.getByRole("spinbutton", { name: "Year" }), "2027"],
      [screen.getByRole("textbox", { name: "CVC" }), "123"],
    ];
    values.forEach(([input, value]) => fireEvent.change(input, { target: { value } }));
    fireEvent.submit(screen.getByRole("button", { name: "Place order" }).closest("form")!);

    await vi.waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/order/GTH-TEST/"));
  });
});
