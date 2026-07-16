import { CheckCircle } from "@phosphor-icons/react/dist/ssr";

export default function GuestOrderReceivedPage() {
  return (
    <section className="order-confirmation">
      <CheckCircle aria-hidden="true" size={48} />
      <p className="eyebrow">Order received</p>
      <h1>Thank you for your order!</h1>
      <p className="confirmation-note">Check your email for your order confirmation and use Track order for status updates.</p>
    </section>
  );
}
