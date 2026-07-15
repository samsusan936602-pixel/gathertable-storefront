import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Home from "@/app/page";
import { StoreProvider } from "@/components/store-provider";
import { Header } from "@/components/header";
import { policies } from "@/lib/policies";

afterEach(cleanup);

describe("unconfigured merchant claims", () => {
  it("does not render shipping or return promises before merchant configuration", async () => {
    render(<StoreProvider><Header/>{await Home()}</StoreProvider>);

    expect(screen.queryByText(/Free US shipping/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tracked delivery/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/30-day returns/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Email address" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Join the table" })).not.toBeInTheDocument();
    expect(JSON.stringify(policies)).not.toMatch(/tracked delivery/i);
  });
});
