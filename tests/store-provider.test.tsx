import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StoreProvider, useStore } from "@/components/store-provider";

function StoreProbe() {
  const { count, hydrated } = useStore();
  return <p>{hydrated ? `ready:${count}` : "restoring"}</p>;
}

describe("StoreProvider hydration", () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it("reports ready after restoring an empty cart", async () => {
    render(<StoreProvider><StoreProbe /></StoreProvider>);
    expect(await screen.findByText("ready:0")).toBeInTheDocument();
  });

  it("restores persisted lines before reporting the final count", async () => {
    localStorage.setItem("gathertable-cart", JSON.stringify([{
      productId: "tray",
      variantId: "walnut",
      title: "Dice Tray",
      variant: "Walnut",
      price: 3999,
      quantity: 1,
      image: "/tray.jpg",
    }]));

    render(<StoreProvider><StoreProbe /></StoreProvider>);

    await waitFor(() => expect(screen.getByText("ready:1")).toBeInTheDocument());
  });
});
