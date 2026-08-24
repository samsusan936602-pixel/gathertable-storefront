import { NextResponse } from "next/server";
import { z } from "zod";
import { calculateShippingCents } from "@/lib/shipping";
import { launchConfig } from "@/config/launch";
import { getProducts } from "@/lib/products";
import { createEmbeddedCheckoutSession } from "@/server/stripe";
import type { EmbeddedCheckoutLine } from "@/server/stripe";
import type { OrderLineInput } from "@/server/services/types";
import type { ConsumerProduct } from "@/types/catalog";

const MAX_PERSISTED_CENTS = 2_147_483_647;
const validPersistedInt = (value: number) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_PERSISTED_CENTS;
const checkoutSessionSchema = z.object({
  lines: z.array(z.object({
    productId: z.string().min(1),
    variantId: z.string().min(1),
    quantity: z.coerce.number().int().min(1).max(MAX_PERSISTED_CENTS),
  })).min(1),
});

function resolveOrderLines(lines: unknown, products: ConsumerProduct[]): OrderLineInput[] | null {
  if (!Array.isArray(lines) || lines.length === 0) return null;

  const resolved: OrderLineInput[] = [];
  for (const line of lines) {
    if (!line || typeof line !== "object") return null;
    const { productId, variantId, quantity } = line as { productId?: unknown; variantId?: unknown; quantity?: unknown };
    if (typeof productId !== "string" || typeof variantId !== "string" || typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_PERSISTED_CENTS) return null;

    const product = products.find((item) => item.id === productId);
    const variant = product?.variants.find((item) => item.id === variantId && item.available);
    const image = variant?.image ?? product?.images[0];
    if (!product || !variant || !image || !validPersistedInt(variant.price) || !validPersistedInt(variant.price * quantity)) return null;

    resolved.push({
      productId: product.id,
      variantId: variant.id,
      title: product.title,
      variant: product.options.map((option) => variant.options[option.name]).filter(Boolean).join(" / ") || "Item",
      priceCents: variant.price,
      quantity,
      image,
    });
  }

  return resolved;
}

function checkoutOrigin(request: Request) {
  const url = new URL(request.url);
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost) return `${forwardedProto ?? url.protocol.replace(":", "")}://${forwardedHost}`;
  return url.origin;
}

export async function POST(request: Request) {
  const body = await request.json();

  if (!Array.isArray(body.lines) || body.lines.length === 0) {
    return NextResponse.json({ error: "Cart is empty." }, { status: 400 });
  }

  const parsed = checkoutSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 });
  }

  const lines = resolveOrderLines(parsed.data.lines, await getProducts());
  if (!lines) {
    return NextResponse.json({ error: "Cart contains invalid items." }, { status: 422 });
  }

  const subtotalCents = lines.reduce((total, line) => total + line.priceCents * line.quantity, 0);
  const shippingCents = calculateShippingCents(subtotalCents, launchConfig.shipping);
  const totalCents = subtotalCents + shippingCents;
  if (!validPersistedInt(subtotalCents) || !validPersistedInt(shippingCents) || !validPersistedInt(totalCents)) {
    return NextResponse.json({ error: "Cart total is invalid." }, { status: 422 });
  }

  const stripeLines: EmbeddedCheckoutLine[] = lines.map((line) => ({
    productId: line.productId,
    variantId: line.variantId,
    title: line.title,
    variant: line.variant,
    unitAmountCents: line.priceCents,
    quantity: line.quantity,
    image: line.image,
  }));
  const session = await createEmbeddedCheckoutSession({
    origin: checkoutOrigin(request),
    mode: "payment",
    currency: "usd",
    automaticTax: true,
    allowedCountries: ["US"],
    shippingCents,
    lines: stripeLines,
  });

  return NextResponse.json({ clientSecret: session.clientSecret }, { status: 201 });
}
