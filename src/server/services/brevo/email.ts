import type { EmailService } from "../types";

function htmlFromText(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

export class BrevoEmailService implements EmailService {
  readonly provider = "brevo" as const;

  async send(input: { to: string; subject: string; body: string }): Promise<{ id: string }> {
    const apiKey = process.env.BREVO_API_KEY;
    if (!apiKey) throw new Error("BREVO_API_KEY is required for Brevo email.");

    const senderEmail = process.env.BREVO_SENDER_EMAIL ?? "support@elvorace.com";
    const senderName = process.env.BREVO_SENDER_NAME ?? "Elvorace";
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: input.to }],
        subject: input.subject,
        textContent: input.body,
        htmlContent: htmlFromText(input.body),
      }),
    });

    if (!response.ok) {
      const details = await response.text().catch(() => "");
      throw new Error(`Brevo email failed: ${response.status}${details ? ` ${details}` : ""}`);
    }

    const payload = await response.json().catch(() => ({}));
    return { id: typeof payload.messageId === "string" ? payload.messageId : "brevo-email" };
  }
}
