import type { LaunchConfig } from "@/lib/launch-readiness";

export const launchConfig: LaunchConfig = {
  privateCandidatePreview: process.env.PRIVATE_CANDIDATE_PREVIEW === "1",
  business: {
    legalName: "LEANGEL VONIX INC",
    tradingName: "LEANGEL VONIX",
    domain: "gathertable.store",
    publicLocation: "Salt Lake City, Utah, United States",
    legalDetails: {
      entityType: "Corporation",
      jurisdiction: "Colorado",
      entityId: "2607071085598B",
      legalAddress: "909 Nocturne Dr, Salt Lake City, UT 84116",
    },
  },
  contact: { supportEmail: "support@gathertable.store", phone: "654-654-9889" },
  commerce: {
    currency: "USD",
    checkoutAvailable: true,
    conventionalPaymentAvailable: true,
    plannedPaymentMethods: ["visa", "mastercard", "american-express", "paypal", "apple-pay"],
  },
  shipping: {
    destinations: ["United States"],
    processingBusinessDays: { min: 1, max: 3 },
    deliveryBusinessDays: { min: 3, max: 7 },
    methods: ["Standard"],
    standardShippingCents: 695,
    freeShippingThreshold: 75,
  },
  returns: {
    windowDays: 7,
    acceptedCondition: "Unopened and in original packaging",
    method: "Shipped back to our fulfillment center",
    returnShippingResponsibility: "customer",
    restockingFee: null,
    exchangesAccepted: false,
    refundBusinessDays: { min: 5, max: 10 },
  },
  policyEffectiveDate: "July 15, 2026",
};
