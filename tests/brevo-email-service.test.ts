import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrevoEmailService } from "@/server/services/brevo/email";

describe("BrevoEmailService", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    process.env.BREVO_API_KEY = "xkeysib-test";
    process.env.BREVO_SENDER_EMAIL = "support@elvorace.com";
    process.env.BREVO_SENDER_NAME = "Elvorace";
  });

  it("sends transactional mail through Brevo with the configured sender", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ messageId: "brevo-1" }) });
    vi.stubGlobal("fetch", fetch);

    const result = await new BrevoEmailService().send({
      to: "buyer@example.com",
      subject: "Order confirmed",
      body: "Thank you\nTotal: $56.06",
    });

    expect(result).toEqual({ id: "brevo-1" });
    expect(fetch).toHaveBeenCalledWith("https://api.brevo.com/v3/smtp/email", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ "api-key": "xkeysib-test" }),
    }));
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.sender).toEqual({ email: "support@elvorace.com", name: "Elvorace" });
    expect(body.to).toEqual([{ email: "buyer@example.com" }]);
    expect(body.subject).toBe("Order confirmed");
    expect(body.textContent).toBe("Thank you\nTotal: $56.06");
    expect(body.htmlContent).toContain("Thank you<br>Total: $56.06");
  });

  it("fails closed when the Brevo API key is missing", async () => {
    delete process.env.BREVO_API_KEY;

    await expect(new BrevoEmailService().send({ to: "buyer@example.com", subject: "Order", body: "Body" }))
      .rejects.toThrow("BREVO_API_KEY");
  });
});
