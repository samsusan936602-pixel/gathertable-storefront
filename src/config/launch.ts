import type { LaunchConfig } from "@/lib/launch-readiness";

export const launchConfig: LaunchConfig = {
  privateCandidatePreview: process.env.PRIVATE_CANDIDATE_PREVIEW === "1",
  business: {
    legalName: "Gathertable Goods LLC",
    tradingName: "Gathertable",
    domain: "gathertable.store",
    publicLocation: "United States",
  },
  contact: { supportEmail: "support@gathertable.store", phone: null },
  commerce: {
    currency: "USD",
    checkoutAvailable: true,
    conventionalPaymentAvailable: true,
  },
  shipping: {
    destinations: ["United States"],
    processingBusinessDays: { min: 1, max: 3 },
    deliveryBusinessDays: { min: 3, max: 7 },
    methods: ["Standard"],
    freeShippingThreshold: 75,
  },
  returns: {
    windowDays: 30,
    acceptedCondition: "Unopened and in original packaging",
    method: "Shipped back to our fulfillment center",
    returnShippingResponsibility: "customer",
    restockingFee: null,
    exchangesAccepted: false,
    refundBusinessDays: { min: 5, max: 10 },
  },
  policyEffectiveDate: "July 15, 2026",
};
