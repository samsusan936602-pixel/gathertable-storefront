import { z } from "zod";

export const checkoutSchema = z.object({
  email: z.email("Enter a valid email"),
  firstName: z.string().trim().min(1, "First name is required"),
  lastName: z.string().trim().min(1, "Last name is required"),
  address: z.string().trim().min(3, "Address is required"),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().length(2, "Use a two-letter state code"),
  zip: z.string().regex(/^\d{5}(?:-\d{4})?$/, "Enter a valid ZIP code"),
});

export type CheckoutDetails = z.infer<typeof checkoutSchema>;
export const validateCheckout = (details: CheckoutDetails) => checkoutSchema.safeParse(details);

export type CheckoutTotals = {
  subtotal: number;
  shipping: number | null;
  total: number;
};

export function getCheckoutTotals(subtotal: number, shippingQuote: number | null): CheckoutTotals {
  const safeSubtotal = Math.max(0, subtotal);
  const shipping = shippingQuote === null ? null : Math.max(0, shippingQuote);
  return { subtotal: safeSubtotal, shipping, total: safeSubtotal + (shipping ?? 0) };
}
