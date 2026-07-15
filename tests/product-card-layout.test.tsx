import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductCard } from "@/components/product-card";
import type { ConsumerProduct } from "@/types/catalog";

const add = vi.fn();

vi.mock("@/components/store-provider", () => ({
  useStore: () => ({ add }),
}));

const product: ConsumerProduct = {
  id: "dice-tower",
  slug: "dice-tower",
  sku: "DT-01",
  title: "Bamboo Dice Tower with Tray",
  description: "A dice tower with an integrated tray.",
  category: "dice-accessories",
  price: 2599,
  images: ["/dice-tower.webp"],
  materials: ["Bamboo"],
  colors: [],
  specs: {},
  options: [],
  variants: [{ id: "default", sku: "DT-01", options: {}, price: 2599, available: true }],
};

afterEach(() => {
  cleanup();
  add.mockReset();
});

describe("product card layout", () => {
  it("separates the image, fixed copy area, and aligned action footer", () => {
    const { container } = render(<ProductCard product={product} />);

    expect(container.querySelector(".product-image-stage")).toContainElement(
      screen.getByRole("img", { name: product.title }),
    );
    expect(container.querySelector(".product-copy")).toContainElement(
      screen.getByRole("heading", { name: product.title }),
    );
    expect(container.querySelector(".product-card-footer")).toContainElement(
      screen.getByText("$25.99"),
    );
    expect(container.querySelector(".product-card-footer")).toContainElement(
      screen.getByRole("button", { name: `Add ${product.title} to cart` }),
    );
  });

  it("keeps the footer structure when optional descriptors are absent", () => {
    const { container } = render(
      <ProductCard product={{ ...product, materials: [], colors: [] }} />,
    );

    expect(container.querySelector(".product-summary")).not.toBeInTheDocument();
    expect(container.querySelector(".product-card-footer")).toBeInTheDocument();
  });
});
