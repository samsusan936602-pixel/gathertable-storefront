import { launchConfig } from "@/config/launch";
import { getStoreOperations } from "@/lib/store-operations";

const o=getStoreOperations(launchConfig); const updated=launchConfig.policyEffectiveDate;
export const policies={
  privacy:{title:"Privacy Policy",updated,sections:[
    ["Information we handle","This website stores cart contents and privacy choices in your browser. Information submitted through future ordering or support services will be used only to provide the requested service."],
    ["How information is used","Information may be used to operate the store, fulfill orders, provide customer care, prevent misuse, meet legal duties, and improve the customer experience."],
    ["Service providers","Hosting, payment, delivery, analytics, and customer-service providers may process information only when their services are enabled and needed."],
    ["Retention and security","Information is retained only as reasonably necessary for the stated purpose. Reasonable safeguards are used, but no online system can guarantee absolute security."],
    ["Your choices","You may update browser privacy choices on the Your Privacy Choices page and clear locally stored information through browser settings."],
    ["Children's privacy","This store is not directed to children and does not knowingly seek personal information from children."],
    ["Contact",o.contact],
  ]},
  terms:{title:"Terms of Service",updated,sections:[
    ["Using this website","You may use this website only for lawful personal shopping and informational purposes."],
    ["Products and pricing","Product descriptions, prices, availability, and images may be corrected when inaccurate. Displaying an item does not guarantee availability."],
    ["Orders and payment",`${o.checkout} An order is accepted only after payment authorization and order confirmation.`],
    ["Shipping and returns",`${o.processing} ${o.delivery} ${o.returns}`],
    ["Cancellations","Order-change and cancellation requests are handled when operationally possible before dispatch."],
    ["Intellectual property","LEANGEL VONIX branding and original site content are protected. Third-party materials remain the property of their owners."],
    ["Acceptable use","You may not interfere with the website, attempt unauthorized access, submit unlawful material, or misuse store content."],
    ["Liability","To the extent permitted by law, liability is limited to losses directly connected to the applicable purchase. Rights that cannot legally be excluded remain unaffected."],
    ["Changes and contact",`These terms may be updated when store operations or legal requirements change. ${o.contact}`],
  ]},
  shipping:{title:"Shipping Policy",updated,sections:[
    ["Destinations",o.destinations],["Processing",o.processing],["Delivery estimates",o.delivery],
    ["Methods",launchConfig.shipping.methods.length?`Available methods: ${launchConfig.shipping.methods.join(", ")}.`:"Shipping methods are not currently available."],
    ["Shipping charges",o.shippingCharges],
    ["Address changes","Contact customer service as soon as possible to request an address change. Changes cannot be guaranteed after an order begins processing."],
    ["Order status and tracking","Carrier tracking numbers are not currently available. You can check your order status using Track order."],
    ["Shipping delays","If we cannot ship within the stated processing and delivery timeframe, we will notify you of the delay and give you the choice to agree to the delay or cancel the unshipped portion of the order for a prompt refund."],
    ["Missing parcels","If an order is marked delivered or has not arrived after the delivery estimate, contact customer service with your order number so we can review the shipment."],
    ["International orders","We currently ship only within the United States. International shipping, duties, and taxes are not available."],
  ]},
  returns:{title:"Returns & Refunds",updated,sections:[
    ["Return window",o.returns],["Eligible condition",launchConfig.returns.acceptedCondition||"Return condition requirements are not currently available."],
    ["How to start a return",launchConfig.returns.method?`Contact customer service before returning an item. Approved returns are handled ${launchConfig.returns.method.toLowerCase()}.`:"Return instructions are not currently available."],
    ["Return shipping",o.returnShipping],["Exchanges",launchConfig.returns.windowDays===null?"Exchange terms are not currently available.":launchConfig.returns.exchangesAccepted?"Eligible items may be exchanged, subject to availability.":"Exchanges are not currently offered."],
    ["Damaged or incorrect items",launchConfig.contact.supportEmail?`Contact ${launchConfig.contact.supportEmail} with the order details and photographs so the issue can be reviewed.`:"Resolution instructions are not currently available."],
    ["Refunds",o.refunds],
  ]},
  accessibility:{title:"Accessibility Statement",updated,sections:[
    ["Our commitment","We aim to provide clear structure, keyboard access, visible focus, readable contrast, descriptive controls, and responsive layouts."],
    ["Ongoing improvement","Accessibility is reviewed as customer features and content change."],
    ["Feedback",o.contact],
  ]},
  cookies:{title:"Cookie Notice",updated,sections:[
    ["Essential browser storage","Essential browser storage keeps cart contents and privacy choices available between visits."],
    ["Optional services","Optional analytics remain off unless accepted through the cookie banner."],
    ["Managing choices","Update the selection through Your Privacy Choices or clear stored information through browser settings."],
  ]},
} as const;
