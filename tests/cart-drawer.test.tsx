import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CartDrawer } from "@/components/cart-drawer";

const setCartOpen = vi.fn();

vi.mock("@/components/store-provider", () => ({
  useStore: () => ({
    lines: [{ productId: "tray", variantId: "purple", title: "Dice Tray", variant: "Purple", price: 1282, quantity: 1, image: "/tray.jpg" }],
    subtotal: 1282,
    cartOpen: true,
    setCartOpen,
    setQuantity: vi.fn(),
    remove: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  setCartOpen.mockReset();
});

describe("cart drawer accessibility", () => {
  it("labels every icon control and presents a modal dialog", () => {
    render(<CartDrawer />);

    expect(screen.getByRole("dialog", { name: "Shopping cart" })).toHaveAttribute("aria-modal", "true");
    expect(screen.getByRole("button", { name: "Close shopping cart" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decrease Dice Tray quantity" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Increase Dice Tray quantity" })).toBeInTheDocument();
  });

  it("moves focus into the drawer, traps it, and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<CartDrawer />);

    const close = screen.getByRole("button", { name: "Close shopping cart" });
    expect(close).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("link", { name: "View checkout status" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(setCartOpen).toHaveBeenCalledWith(false);
  });
});
