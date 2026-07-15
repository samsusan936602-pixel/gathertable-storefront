import { prisma } from "../../db";
import type { SupportRequest, SupportService } from "../types";

/** Stores customer-care requests for the support inbox. */
export class SimulatedSupportService implements SupportService {
  async submit(input: SupportRequest): Promise<{ id: string }> {
    const record = await prisma.supportMessage.create({ data: input });
    return { id: record.id };
  }
}
