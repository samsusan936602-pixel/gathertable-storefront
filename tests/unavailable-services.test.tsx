import { cleanup, render, screen } from "@testing-library/react";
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

  it("presents a working contact form", () => {
    render(<ContactPage />);
    expect(screen.getByRole("heading", { name: "Get in touch" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Topic" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Message" })).toBeInTheDocument();
    expect(screen.queryByText(/demo|test|placeholder|production/i)).not.toBeInTheDocument();
  });
});
