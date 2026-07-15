import bcrypt from "bcryptjs";
import { prisma } from "../db";
import type { AccountUser, AuthService, CredentialsInput, RegistrationInput } from "./types";

export class PrismaAuthService implements AuthService {
  async register(input: RegistrationInput): Promise<{ user: AccountUser } | { error: string }> {
    const existing = await prisma.user.findUnique({ where: { email: input.email.toLowerCase().trim() } });
    if (existing) return { error: "An account with this email already exists." };

    const hash = await bcrypt.hash(input.password, 12);
    const user = await prisma.user.create({
      data: {
        email: input.email.toLowerCase().trim(),
        passwordHash: hash,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
      },
    });

    return { user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName } };
  }

  async login(input: CredentialsInput): Promise<{ user: AccountUser } | { error: string }> {
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase().trim() } });
    if (!user) return { error: "No account found with this email." };

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) return { error: "The password is incorrect." };

    return { user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName } };
  }

  async getUser(userId: string): Promise<AccountUser | null> {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return null;
    return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName };
  }
}
