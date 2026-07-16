import { describe, expect, it } from "vitest";
import { validateLaunchReadiness, type LaunchConfig } from "@/lib/launch-readiness";

const completeConfig: LaunchConfig = {
  business: {
    legalName: "Gathertable LLC",
    tradingName: "Gathertable",
    domain: "gathertable.example",
    publicLocation: "Denver, Colorado, United States",
  },
  contact: { supportEmail: "support@gathertable.example", phone: null },
  commerce: { currency: "USD", checkoutAvailable: true, conventionalPaymentAvailable: true },
  shipping: {
    destinations: ["Contiguous United States"],
    processingBusinessDays: { min: 1, max: 3 },
    deliveryBusinessDays: { min: 3, max: 7 },
    methods: ["Standard shipping"],
    standardShippingCents: 695,
    freeShippingThreshold: 75,
  },
  returns: {
    windowDays: 30,
    acceptedCondition: "Unused and in original condition",
    method: "By mail",
    returnShippingResponsibility: "Customer",
    restockingFee: null,
    exchangesAccepted: true,
    refundBusinessDays: { min: 5, max: 10 },
  },
  policyEffectiveDate: "July 13, 2026",
};

describe("launch readiness", () => {
  it("accepts a complete operational configuration", () => {
    expect(validateLaunchReadiness(completeConfig)).toEqual([]);
  });

  it.each([
    ["business.legalName", { business: { ...completeConfig.business, legalName: "" } }],
    ["business.domain", { business: { ...completeConfig.business, domain: "" } }],
    ["business.publicLocation", { business: { ...completeConfig.business, publicLocation: "" } }],
    ["contact.supportEmail", { contact: { ...completeConfig.contact, supportEmail: "" } }],
    ["commerce.currency", { commerce: { ...completeConfig.commerce, currency: "" } }],
    ["commerce.checkoutAvailable", { commerce: { ...completeConfig.commerce, checkoutAvailable: false } }],
    ["commerce.conventionalPaymentAvailable", { commerce: { ...completeConfig.commerce, conventionalPaymentAvailable: false } }],
    ["shipping.destinations", { shipping: { ...completeConfig.shipping, destinations: [] } }],
    ["shipping.processingBusinessDays", { shipping: { ...completeConfig.shipping, processingBusinessDays: null } }],
    ["shipping.deliveryBusinessDays", { shipping: { ...completeConfig.shipping, deliveryBusinessDays: null } }],
    ["shipping.standardShippingCents", { shipping: { ...completeConfig.shipping, standardShippingCents: -1 } }],
    ["returns.windowDays", { returns: { ...completeConfig.returns, windowDays: null } }],
    ["returns.method", { returns: { ...completeConfig.returns, method: "" } }],
    ["returns.refundBusinessDays", { returns: { ...completeConfig.returns, refundBusinessDays: null } }],
  ])("reports %s when it is not launch-ready", (field, override) => {
    const config = {
      ...completeConfig,
      ...override,
    } as LaunchConfig;
    expect(validateLaunchReadiness(config).map((issue) => issue.field)).toContain(field);
  });

  it("reports every issue in one pass", () => {
    const config: LaunchConfig = {
      ...completeConfig,
      business: { ...completeConfig.business, legalName: "", domain: "" },
      contact: { supportEmail: "not-an-email", phone: null },
      commerce: { currency: "US", checkoutAvailable: false, conventionalPaymentAvailable: false },
    };
    expect(validateLaunchReadiness(config).map((issue) => issue.field)).toEqual([
      "business.legalName",
      "business.domain",
      "contact.supportEmail",
      "commerce.currency",
      "commerce.checkoutAvailable",
      "commerce.conventionalPaymentAvailable",
    ]);
  });
});
