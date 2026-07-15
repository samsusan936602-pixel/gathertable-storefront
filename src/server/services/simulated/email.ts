import { prisma } from "../../db";
import type { EmailService } from "../types";

/**
 * Simulated outbound email: messages are persisted so order confirmations and
 * account notices are auditable. A production adapter delivers through a real
 * transactional email provider with the same interface.
 */
export class SimulatedEmailService implements EmailService {
  readonly provider = "simulated" as const;

  async send(input: { to: string; subject: string; body: string }): Promise<{ id: string }> {
    const record = await prisma.emailMessage.create({
      data: { recipient: input.to, subject: input.subject, body: input.body },
    });
    return { id: record.id };
  }
}
