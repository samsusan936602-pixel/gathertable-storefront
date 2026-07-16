import { notFound } from "next/navigation";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { formatMoney } from "@/lib/catalog";
import { getOrderService } from "@/server/services";
import { getSessionUser } from "@/server/session";


type Props = { params: Promise<{ orderNumber: string }> };

export default async function OrderConfirmationPage({ params }: Props) {
  const { orderNumber } = await params;
  const session = await getSessionUser();
  if (!session) {
    const order = await getOrderService().getByNumber(orderNumber);
    if (!order) notFound();

    return (
      <section className="order-confirmation">
        <CheckCircle aria-hidden="true" size={48} />
        <p className="eyebrow">Order confirmed</p>
        <h1>Thank you for your order!</h1>
        <p className="order-number">Order <strong>{order.orderNumber}</strong></p>
        <p className="confirmation-note">Check your email for details or use Track order.</p>
      </section>
    );
  }

  const order = await getOrderService().getByNumberForUser(orderNumber, session.userId);
  if (!order) notFound();

  return (
    <section className="order-confirmation">
      <CheckCircle aria-hidden="true" size={48} />
      <p className="eyebrow">Order confirmed</p>
      <h1>Thank you, {order.firstName}!</h1>
      <p className="order-number">Order <strong>{order.orderNumber}</strong></p>

      <div className="confirmation-details">
        <div className="confirmation-ship-to">
          <h2>Shipping to</h2>
          <p>{order.firstName} {order.lastName}</p>
          <p>{order.address}</p>
          <p>{order.city}, {order.state} {order.zip}</p>
          <p>{order.email}</p>
        </div>

        <div className="confirmation-items">
          <h2>Items</h2>
          {order.lines.map((line) => (
            <div className="confirmation-line" key={`${line.productId}-${line.variantId}`}>
              <span>{line.title} &times; {line.quantity}</span>
              <span>{formatMoney(line.priceCents * line.quantity)}</span>
            </div>
          ))}
        </div>

        <div className="confirmation-totals">
          <div><span>Subtotal</span><span>{formatMoney(order.subtotalCents)}</span></div>
          <div><span>Shipping</span><span>{formatMoney(order.shippingCents)}</span></div>
          <div className="total"><span>Total</span><span>{formatMoney(order.totalCents)}</span></div>
        </div>
      </div>

      <p className="confirmation-note">A confirmation email has been sent to {order.email}.</p>
    </section>
  );
}
