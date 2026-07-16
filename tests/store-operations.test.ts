import { describe, expect, it } from "vitest";
import { getStoreOperations } from "@/lib/store-operations";
import type { LaunchConfig } from "@/lib/launch-readiness";

const config: LaunchConfig = {
  business:{legalName:"Gathertable LLC",tradingName:"Gathertable",domain:"gathertable.example",publicLocation:"Denver, Colorado, United States"},
  contact:{supportEmail:"support@gathertable.example",phone:null},
  commerce:{currency:"USD",checkoutAvailable:true,conventionalPaymentAvailable:true},
  shipping:{destinations:["Contiguous United States"],processingBusinessDays:{min:1,max:3},deliveryBusinessDays:{min:3,max:7},methods:["Standard shipping"],standardShippingCents:695,freeShippingThreshold:75},
  returns:{windowDays:30,acceptedCondition:"Unused and in original condition",method:"By mail",returnShippingResponsibility:"Customer",restockingFee:null,exchangesAccepted:true,refundBusinessDays:{min:5,max:10}},
  policyEffectiveDate:"July 13, 2026",
};

describe("store operations",()=>{
  it("formats consistent operational statements",()=>{
    const copy=getStoreOperations(config);
    expect(copy.processing).toBe("Orders are prepared within 1–3 business days.");
    expect(copy.delivery).toBe("Standard delivery usually takes 3–7 business days after dispatch.");
    expect(copy.destinations).toBe("We ship to the Contiguous United States.");
    expect(copy.returns).toBe("Eligible items may be returned within 30 days.");
    expect(copy.returnShipping).toBe("Customers are responsible for return shipping costs.");
    expect(copy.refunds).toBe("Approved refunds are returned to the original payment method within 5–10 business days.");
    expect(copy.contact).toBe("Contact support@gathertable.example for customer service.");
    expect(copy.checkout).toBe("Online checkout is available.");
    expect(copy.shippingCharges).toBe("Standard shipping is $6.95 for orders below $75.00. Orders of $75.00 or more receive free Standard shipping.");
  });

  it("uses honest unavailable states for incomplete operations",()=>{
    const copy=getStoreOperations({...config,contact:{supportEmail:"",phone:null},commerce:{...config.commerce,checkoutAvailable:false},shipping:{...config.shipping,processingBusinessDays:null}});
    expect(copy.contact).toBe("Customer support is currently unavailable.");
    expect(copy.checkout).toBe("Online checkout is currently unavailable.");
    expect(copy.processing).toBe("Order processing times are not currently available.");
  });
});
