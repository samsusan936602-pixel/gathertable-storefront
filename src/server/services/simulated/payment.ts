import type { PaymentCard, PaymentResult, PaymentService } from "../types";

/** Card number that always produces a declined authorization. */
export const DECLINE_TEST_CARD = "4000000000000002";

export function luhnValid(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\s+/g, "");
  if (!/^\d{12,19}$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

function expired(card: PaymentCard, now = new Date()): boolean {
  const year = card.expYear < 100 ? card.expYear + 2000 : card.expYear;
  return year < now.getFullYear() || (year === now.getFullYear() && card.expMonth < now.getMonth() + 1);
}

/**
 * Simulated card authorization with the same request/response shape a real
 * processor adapter uses. Any Luhn-valid, unexpired card succeeds except the
 * dedicated decline test number.
 */
export class SimulatedPaymentService implements PaymentService {
  readonly provider = "simulated" as const;

  async authorize(input: { amountCents: number; currency: string; card: PaymentCard }): Promise<PaymentResult> {
    const digits = input.card.number.replace(/\s+/g, "");
    if (input.amountCents <= 0) return { status: "declined", reason: "The payment amount is invalid." };
    if (!luhnValid(digits)) return { status: "declined", reason: "The card number is invalid." };
    if (expired(input.card)) return { status: "declined", reason: "The card has expired." };
    if (digits === DECLINE_TEST_CARD) return { status: "declined", reason: "The card was declined." };
    const reference = `pay_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    return { status: "succeeded", reference };
  }
}
