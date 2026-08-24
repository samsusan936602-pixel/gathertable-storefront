import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { AuthForm } from "@/components/auth-form";
import ContactPage from "@/app/contact/page";

afterEach(cleanup);

describe("real customer services", () => {
  it("presents account registration and sign-in", () => {
    render(<AuthForm />);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Email" })).toBeInTheDocument();
    expect(screen.getByText("Don't have an account?")).toBeInTheDocument();
    expect(screen.queryByText(/demo|test|production/i)).not.toBeInTheDocument();
  });

  it("notifies its container when registration succeeds", async () => {
    const user = userEvent.setup();
    const onAuthenticated = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ user: { id: "user-1", email: "e2e@example.com", firstName: "E2E", lastName: "Verifier" } }),
    }));

    render(<AuthForm onAuthenticated={onAuthenticated} />);
    await user.click(screen.getByRole("button", { name: "Create one" }));
    await user.type(screen.getByRole("textbox", { name: "First name" }), "E2E");
    await user.type(screen.getByRole("textbox", { name: "Last name" }), "Verifier");
    await user.type(screen.getByRole("textbox", { name: "Email" }), "e2e@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPass123!");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(onAuthenticated).toHaveBeenCalledWith({ id: "user-1", email: "e2e@example.com", firstName: "E2E", lastName: "Verifier" });
  });

  it("presents a working contact form", () => {
    render(<ContactPage />);
    expect(screen.getByRole("heading", { name: "Get in touch" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "support@elvorace.com" })).toHaveAttribute("href", "mailto:support@elvorace.com");
    expect(screen.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Topic" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message" })).toBeInTheDocument();
    expect(screen.queryByText(/demo|test|placeholder|production/i)).not.toBeInTheDocument();
  });
});
