import { PrismaAuthService } from "./auth";
import { BrevoEmailService } from "./brevo/email";
import { PrismaOrderService } from "./orders";
import { SimulatedEmailService } from "./simulated/email";
import { SimulatedInventoryService } from "./simulated/inventory";
import { SimulatedPaymentService } from "./simulated/payment";
import { SimulatedSupportService } from "./simulated/support";
import type { AuthService, EmailService, InventoryService, OrderService, PaymentService, SupportService } from "./types";

export function getPaymentService(): PaymentService {
  const provider = process.env.PAYMENT_PROVIDER ?? "simulated";
  if (provider === "stripe") throw new Error("The Stripe adapter requires STRIPE_SECRET_KEY and is not configured yet.");
  return new SimulatedPaymentService();
}

export function getInventoryService(): InventoryService {
  return new SimulatedInventoryService();
}

export function getEmailService(): EmailService {
  const provider = process.env.EMAIL_PROVIDER ?? "simulated";
  if (provider === "brevo") return new BrevoEmailService();
  if (provider === "smtp") throw new Error("The SMTP adapter requires mail credentials and is not configured yet.");
  return new SimulatedEmailService();
}

export function getSupportService(): SupportService {
  return new SimulatedSupportService();
}

export function getAuthService(): AuthService {
  return new PrismaAuthService();
}

export function getOrderService(): OrderService {
  return new PrismaOrderService();
}
