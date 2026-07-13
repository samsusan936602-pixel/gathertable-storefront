import { launchConfig } from "@/config/launch";
import { getStoreOperations } from "@/lib/store-operations";
const o=getStoreOperations(launchConfig);
const questions=[
  ["Can I place an order online?",o.checkout],
  ["Which payment methods are accepted?",launchConfig.commerce.conventionalPaymentAvailable?"Available payment methods are shown during checkout.":"Payment methods are not currently available."],
  ["Can I change or cancel an order?","Contact customer service as soon as possible. Changes cannot be guaranteed after dispatch."],
  ["Where do you ship?",o.destinations],
  ["How can I track an order?","Tracking details are provided when a tracked delivery method is used."],
  ["How do returns work?",`${o.returns} ${o.returnShipping}`],
  ["What if an item arrives damaged or incorrect?","Contact customer service promptly with the order details and clear photographs so the issue can be reviewed."],
  ["When will I receive a refund?",o.refunds],
  ["How can I check product availability?","Current availability is shown on each product page."],
  ["How is my privacy protected?","Essential browser storage supports cart and privacy choices. Optional analytics remain off unless accepted."],
  ["Do your accessories fit every game?","Dimensions and materials are listed on each product page. Measure your components when fit is important."],
] as const;
export default function FaqPage(){return <section className="faq-page"><div><p className="eyebrow">Customer care</p><h1>Frequently asked questions.</h1></div><div>{questions.map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div></section>}
