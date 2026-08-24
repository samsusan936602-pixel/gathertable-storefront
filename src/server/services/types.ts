import { z } from "zod";

/**
 * Service contracts for every backend capability the storefront uses.
 * Each capability ships with a simulated adapter today; production adapters
 * (Stripe, transactional email, an external commerce backend) implement the
 * same interface and are selected through environment configuration.
 */

export const paymentCardSchema = z.object({
  name: z.string().trim().min(1, "Name on card is required"),
  number: z.string().trim().regex(/^[\d ]{12,23}$/, "Enter a valid card number"),
  expMonth: z.coerce.number().int().min(1).max(12),
  expYear: z.coerce.number().int().min(2000).max(2100),
  cvc: z.string().trim().regex(/^\d{3,4}$/, "Enter a valid security code"),
});
export type PaymentCard = z.infer<typeof paymentCardSchema>;

export type PaymentResult =
  | { status: "succeeded"; reference: string }
  | { status: "declined"; reason: string };

export interface PaymentService {
  readonly provider: "simulated" | "stripe";
  authorize(input: { amountCents: number; currency: string; card: PaymentCard }): Promise<PaymentResult>;
}

export type ProductAvailability = { productId: string; status: "in-stock" | "out-of-stock" };

export interface InventoryService {
  availability(productId: string): Promise<ProductAvailability>;
}

export interface EmailService {
  readonly provider: "simulated" | "smtp" | "brevo";
  send(input: { to: string; subject: string; body: string }): Promise<{ id: string }>;
}

export const supportRequestSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.email("Enter a valid email"),
  topic: z.string().trim().min(1, "Choose a topic"),
  message: z.string().trim().min(10, "Tell us a little more so we can help"),
});
export type SupportRequest = z.infer<typeof supportRequestSchema>;

export interface SupportService {
  submit(input: SupportRequest): Promise<{ id: string }>;
}

export const registrationSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters"),
  firstName: z.string().trim().min(1, "First name is required"),
  lastName: z.string().trim().min(1, "Last name is required"),
});
export type RegistrationInput = z.infer<typeof registrationSchema>;

export const credentialsSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});
export type CredentialsInput = z.infer<typeof credentialsSchema>;

export type AccountUser = { id: string; email: string; firstName: string; lastName: string };

export interface AuthService {
  register(input: RegistrationInput): Promise<{ user: AccountUser } | { error: string }>;
  login(input: CredentialsInput): Promise<{ user: AccountUser } | { error: string }>;
  getUser(userId: string): Promise<AccountUser | null>;
}

export type OrderLineInput = {
  productId: string;
  variantId: string;
  title: string;
  variant: string;
  priceCents: number;
  quantity: number;
  image: string;
};

export type OrderInput = {
  email: string;
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  shippingMethod: string;
  subtotalCents: number;
  shippingCents: number;
  taxCents?: number;
  totalCents: number;
  currency: string;
  paymentRef: string;
  userId?: string;
  lines: OrderLineInput[];
};

export type OrderSummary = {
  orderNumber: string;
  status: string;
  createdAt: string;
  email: string;
  firstName: string;
  lastName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  shippingMethod: string;
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  currency: string;
  lines: OrderLineInput[];
};

export const orderHelpLookupSchema = z.object({
  orderNumber: z.string().trim().min(1, "Order number is required").max(64),
  email: z.string().trim().email("Enter a valid email"),
});
export type OrderHelpLookup = z.infer<typeof orderHelpLookupSchema>;

export interface OrderService {
  create(input: OrderInput): Promise<OrderSummary>;
  getByNumber(orderNumber: string): Promise<OrderSummary | null>;
  getByPaymentRef(paymentRef: string): Promise<OrderSummary | null>;
  getByNumberAndEmail(orderNumber: string, email: string): Promise<OrderSummary | null>;
  getByNumberForUser(orderNumber: string, userId: string): Promise<OrderSummary | null>;
  listForUser(userId: string): Promise<OrderSummary[]>;
}
