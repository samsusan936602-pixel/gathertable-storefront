import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CookieBanner } from "@/components/cookie-banner";
import PrivacyChoices from "@/app/privacy-choices/page";
import FaqPage from "@/app/faq/page";
import { policies } from "@/lib/policies";

const internalCopy = /\b(?:demo|demonstration|test|testing|placeholder|production)\b/i;
const identityPlaceholder = /\[(?:LEGAL COMPANY NAME|COMPANY-DOMAIN)\]/;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("customer-facing copy", () => {
  it("describes current cookie behavior", async () => {
    render(<CookieBanner />);
    const banner = await screen.findByRole("complementary", { name: "Cookie choices" });
    expect(banner).toHaveTextContent("Essential browser storage keeps your cart and privacy choices available.");
    expect(banner).toHaveTextContent("Optional analytics remain off unless you accept.");
    expect(banner).not.toHaveTextContent(internalCopy);
  });

  it("saves privacy choices with browser-specific confirmation", async () => {
    const user = userEvent.setup();
    render(<PrivacyChoices />);
    expect(document.body).not.toHaveTextContent(/Colorado/i);
    expect(screen.getByText("Your choices apply to this browser.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save choices" }));
    expect(screen.getByText("Your privacy choices have been saved for this browser.")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(internalCopy);
  });

  it("states checkout availability in the FAQ", () => {
    render(<FaqPage />);
    expect(screen.getByText("Can I place an order online?")).toBeInTheDocument();
    expect(screen.getByText("Online checkout is currently unavailable.")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(internalCopy);
  });

  it("keeps every policy free of internal copy and identity placeholders", () => {
    const copy = JSON.stringify(policies);
    expect(copy).not.toMatch(internalCopy);
    expect(copy).not.toMatch(identityPlaceholder);
  });
});
