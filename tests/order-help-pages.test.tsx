import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import TrackOrderPage from "@/app/track-order/page";
import CancelOrderPage from "@/app/cancel-order/page";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("order-help pages", () => {
  it("shows only the available order status and shipping method after tracking", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      order: { orderNumber: "GTH-123", status: "confirmed", shippingMethod: "standard" },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    render(<TrackOrderPage />);
    await user.type(screen.getByLabelText("Order number"), "GTH-123");
    await user.type(screen.getByLabelText("Email"), "buyer@example.com");
    await user.click(screen.getByRole("button", { name: "Check order" }));

    expect(await screen.findByRole("heading", { name: "Order status: Confirmed" })).toBeVisible();
    expect(screen.getByText("Shipping method: Standard")).toBeVisible();
    expect(screen.getByText(/Carrier tracking is not available yet/i)).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith("/api/orders/track", expect.objectContaining({ method: "POST" }));
  });

  it("announces tracking errors and disables submission while checking", async () => {
    const user = userEvent.setup();
    let resolveFetch: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise<Response>((resolve) => { resolveFetch = resolve; })));

    render(<TrackOrderPage />);
    await user.type(screen.getByLabelText("Order number"), "GTH-123");
    await user.type(screen.getByLabelText("Email"), "buyer@example.com");
    await user.click(screen.getByRole("button", { name: "Check order" }));

    expect(screen.getByRole("button", { name: "Checking order" })).toBeDisabled();
    resolveFetch!(new Response(JSON.stringify({ error: "Order not found." }), { status: 404 }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Order not found.");
  });

  it("confirms a cancellation request without claiming an automatic cancellation or refund", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      message: "Cancellation request received. Customer care will confirm whether the order can be cancelled.",
    }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    render(<CancelOrderPage />);
    await user.type(screen.getByLabelText("Order number"), "GTH-123");
    await user.type(screen.getByLabelText("Email"), "buyer@example.com");
    await user.click(screen.getByRole("button", { name: "Request cancellation" }));

    expect(await screen.findByRole("heading", { name: "Request received." })).toBeVisible();
    expect(screen.getByText(/does not cancel or refund an order automatically/i)).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith("/api/orders/cancel", expect.objectContaining({ method: "POST" }));
  });
});
