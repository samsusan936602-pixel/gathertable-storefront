import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Home from "@/app/page";
import { StoreProvider } from "@/components/store-provider";
import { Header } from "@/components/header";

afterEach(cleanup);

describe("configured merchant claims", () => {
  it("renders shipping and return promises with default merchant configuration", async () => {
    render(<StoreProvider><Header/>{await Home()}</StoreProvider>);

    expect(screen.getAllByText(/Free shipping from \$75\.00/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/7-day returns/).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/30-day returns/)).not.toBeInTheDocument();
  });
});
