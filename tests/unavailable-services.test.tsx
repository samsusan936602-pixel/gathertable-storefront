import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuthForm } from "@/components/auth-form";
import ContactPage from "@/app/contact/page";

afterEach(cleanup);

describe("unavailable customer services", () => {
  it("does not expose fake account credentials", () => {
    render(<AuthForm />);
    expect(screen.getByRole("heading", { name: "Account access is currently unavailable." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue shopping" })).toHaveAttribute("href", "/shop");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/demo|test|production/i)).not.toBeInTheDocument();
  });

  it("does not expose an unconnected support form or address", () => {
    render(<ContactPage />);
    expect(screen.getByRole("heading", { name: "Customer support is currently unavailable." })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Read frequently asked questions" })).toHaveAttribute("href", "/faq");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/@|demo|test|placeholder|production/i)).not.toBeInTheDocument();
  });
});
