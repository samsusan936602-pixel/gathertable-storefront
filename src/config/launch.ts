import type { LaunchConfig } from "@/lib/launch-readiness";

export const launchConfig: LaunchConfig = {
  privateCandidatePreview: process.env.PRIVATE_CANDIDATE_PREVIEW === "1",
  business: {
    legalName: "",
    tradingName: "Gathertable",
    domain: "",
    publicLocation: "",
  },
  contact: { supportEmail: "", phone: null },
  commerce: {
    currency: "USD",
    checkoutAvailable: false,
    conventionalPaymentAvailable: false,
  },
  shipping: {
    destinations: [],
    processingBusinessDays: null,
    deliveryBusinessDays: null,
    methods: [],
    freeShippingThreshold: null,
  },
  returns: {
    windowDays: null,
    acceptedCondition: "",
    method: "",
    returnShippingResponsibility: "",
    restockingFee: null,
    exchangesAccepted: false,
    refundBusinessDays: null,
  },
  policyEffectiveDate: "July 13, 2026",
};
