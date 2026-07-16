import type { LaunchConfig } from "@/lib/launch-readiness";

const range=(value:{min:number;max:number})=>value.min===value.max?`${value.min}`:`${value.min}–${value.max}`;
const list=(values:string[])=>values.length<2?values[0]:`${values.slice(0,-1).join(", ")} and ${values.at(-1)}`;
const dollars=(cents:number)=>`$${(cents/100).toFixed(2)}`;

export function getStoreOperations(config:LaunchConfig){
  const processing=config.shipping.processingBusinessDays?`Orders are prepared within ${range(config.shipping.processingBusinessDays)} business days.`:"Order processing times are not currently available.";
  const delivery=config.shipping.deliveryBusinessDays?`Standard delivery usually takes ${range(config.shipping.deliveryBusinessDays)} business days after dispatch.`:"Delivery estimates are not currently available.";
  const destinations=config.shipping.destinations.length?`We ship to the ${list(config.shipping.destinations)}.`:"Shipping destinations are not currently available.";
  const shippingCharges=config.shipping.freeShippingThreshold===null
    ?`Standard shipping is ${dollars(config.shipping.standardShippingCents)}.`
    :`Standard shipping is ${dollars(config.shipping.standardShippingCents)} for orders below ${dollars(config.shipping.freeShippingThreshold*100)}. Orders of ${dollars(config.shipping.freeShippingThreshold*100)} or more receive free Standard shipping.`;
  const returns=config.returns.windowDays?`Eligible items may be returned within ${config.returns.windowDays} days.`:"Return eligibility is not currently available.";
  const returnShipping=/^customer$/i.test(config.returns.returnShippingResponsibility)?"Customers are responsible for return shipping costs.":config.returns.returnShippingResponsibility?`${config.returns.returnShippingResponsibility} is responsible for return shipping costs.`:"Return shipping terms are not currently available.";
  const refunds=config.returns.refundBusinessDays?`Approved refunds are returned to the original payment method within ${range(config.returns.refundBusinessDays)} business days.`:"Refund timing is not currently available.";
  const contact=config.contact.supportEmail?`Contact ${config.contact.supportEmail} for customer service.`:"Customer support is currently unavailable.";
  const checkout=config.commerce.checkoutAvailable?"Online checkout is available.":"Online checkout is currently unavailable.";
  return {processing,delivery,destinations,shippingCharges,returns,returnShipping,refunds,contact,checkout};
}
