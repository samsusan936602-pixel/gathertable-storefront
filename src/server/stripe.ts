import Stripe from "stripe";

export type EmbeddedCheckoutLine = {
  productId: string;
  variantId: string;
  title: string;
  variant: string;
  unitAmountCents: number;
  quantity: number;
  image?: string;
};

export type EmbeddedCheckoutSessionInput = {
  origin: string;
  mode: "payment";
  currency: "usd";
  automaticTax: boolean;
  allowedCountries: ["US"];
  shippingCents: number;
  lines: EmbeddedCheckoutLine[];
};

export type StripeCheckoutSessionSummary = {
  id: string;
  paymentStatus: Stripe.Checkout.Session.PaymentStatus;
  paymentIntentId: string | null;
  customerEmail: string;
  shipping: {
    firstName: string;
    lastName: string;
    address: string;
    city: string;
    state: string;
    zip: string;
  };
  subtotalCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  lines: EmbeddedCheckoutLine[];
};

const API_VERSION = "2026-07-29.dahlia";

function stripeClient() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is required for Stripe checkout.");
  return new Stripe(secretKey, { apiVersion: API_VERSION });
}

function absoluteImageUrl(origin: string, image?: string) {
  if (!image) return undefined;
  try {
    return new URL(image, origin).toString();
  } catch {
    return undefined;
  }
}

function splitName(value: string | null | undefined) {
  const parts = (value ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? "Customer",
    lastName: parts.slice(1).join(" ") || "Customer",
  };
}

export async function createEmbeddedCheckoutSession(input: EmbeddedCheckoutSessionInput) {
  const session = await stripeClient().checkout.sessions.create({
    mode: input.mode,
    ui_mode: "embedded_page",
    currency: input.currency,
    automatic_tax: { enabled: input.automaticTax },
    billing_address_collection: "auto",
    customer_creation: "if_required",
    phone_number_collection: { enabled: false },
    return_url: `${input.origin}/order/received?session_id={CHECKOUT_SESSION_ID}`,
    shipping_address_collection: { allowed_countries: input.allowedCountries },
    shipping_options: [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          display_name: input.shippingCents === 0 ? "Standard shipping" : "Standard shipping",
          fixed_amount: { amount: input.shippingCents, currency: input.currency },
          delivery_estimate: {
            minimum: { unit: "business_day", value: 3 },
            maximum: { unit: "business_day", value: 7 },
          },
        },
      },
    ],
    line_items: input.lines.map((line) => ({
      quantity: line.quantity,
      price_data: {
        currency: input.currency,
        unit_amount: line.unitAmountCents,
        product_data: {
          name: line.title,
          description: line.variant,
          images: [absoluteImageUrl(input.origin, line.image)].filter((url): url is string => Boolean(url)),
          metadata: {
            productId: line.productId,
            variantId: line.variantId,
            variant: line.variant,
            image: line.image ?? "",
          },
        },
      },
    })),
  });

  if (!session.client_secret) throw new Error("Stripe did not return a Checkout client secret.");
  return { id: session.id, clientSecret: session.client_secret };
}

export async function retrievePaidCheckoutSession(sessionId: string): Promise<StripeCheckoutSessionSummary | null> {
  const session = await stripeClient().checkout.sessions.retrieve(sessionId, {
    expand: ["line_items.data.price.product", "payment_intent"],
  });

  if (session.payment_status !== "paid") return null;
  const shippingDetails = session.collected_information?.shipping_details;
  const address = shippingDetails?.address;
  if (!address || address.country !== "US") throw new Error("Stripe session is missing a US shipping address.");

  const { firstName, lastName } = splitName(shippingDetails?.name ?? session.customer_details?.name);
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  const lineItems = session.line_items?.data ?? [];
  const lines = lineItems.map((item) => {
    const price = item.price;
    const product = price?.product && typeof price.product !== "string" && !("deleted" in price.product) ? price.product : null;
    const metadata = product?.metadata ?? {};
    return {
      productId: metadata.productId ?? "",
      variantId: metadata.variantId ?? "",
      title: product?.name ?? item.description ?? "Item",
      variant: metadata.variant ?? product?.description ?? "Item",
      unitAmountCents: price?.unit_amount ?? 0,
      quantity: item.quantity ?? 1,
      image: metadata.image || product?.images?.[0],
    };
  }).filter((line) => line.productId && line.variantId && line.unitAmountCents > 0 && line.quantity > 0);

  return {
    id: session.id,
    paymentStatus: session.payment_status,
    paymentIntentId: paymentIntent ?? null,
    customerEmail: session.customer_details?.email ?? "",
    shipping: {
      firstName,
      lastName,
      address: [address.line1, address.line2].filter(Boolean).join(", "),
      city: address.city ?? "",
      state: address.state ?? "",
      zip: address.postal_code ?? "",
    },
    subtotalCents: session.amount_subtotal ?? 0,
    shippingCents: session.shipping_cost?.amount_total ?? 0,
    taxCents: session.total_details?.amount_tax ?? 0,
    totalCents: session.amount_total ?? 0,
    lines,
  };
}
