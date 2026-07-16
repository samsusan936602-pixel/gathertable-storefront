import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import GuestOrderReceivedPage from "@/app/order/received/page";

const services = vi.hoisted(() => ({ getOrderService: vi.fn() }));

vi.mock("@/server/services", () => ({ getOrderService: services.getOrderService }));

it("renders generic guest order next steps without looking up an order", () => {
  const markup = renderToStaticMarkup(<GuestOrderReceivedPage />);

  expect(markup).toContain("Check your email for your order confirmation and use Track order for status updates.");
  expect(services.getOrderService).not.toHaveBeenCalled();
});
