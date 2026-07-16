export type DayRange = { min: number; max: number };
export type PlannedPaymentMethod = "visa" | "mastercard" | "american-express" | "paypal" | "apple-pay";

export type LaunchConfig = {
  /** Local research preview only; never permitted for a production launch. */
  privateCandidatePreview?: boolean;
  business: {
    legalName: string;
    tradingName: string;
    domain: string;
    publicLocation: string;
    legalDetails?: { entityType: string; jurisdiction: string; entityId: string; legalAddress: string };
  };
  contact: { supportEmail: string; phone: string | null };
  commerce: {
    currency: string;
    checkoutAvailable: boolean;
    conventionalPaymentAvailable: boolean;
    plannedPaymentMethods?: PlannedPaymentMethod[];
  };
  shipping: {
    destinations: string[];
    processingBusinessDays: DayRange | null;
    deliveryBusinessDays: DayRange | null;
    methods: string[];
    standardShippingCents: number;
    freeShippingThreshold: number | null;
  };
  returns: {
    windowDays: number | null;
    acceptedCondition: string;
    method: string;
    returnShippingResponsibility: string;
    restockingFee: number | null;
    exchangesAccepted: boolean;
    refundBusinessDays: DayRange | null;
  };
  policyEffectiveDate: string;
};

export type ReadinessIssue = { field: string; message: string };

const validRange = (range: DayRange | null) => Boolean(range && range.min >= 0 && range.max >= range.min);
const present = (value: string) => value.trim().length > 0;

export function validateLaunchReadiness(config: LaunchConfig): ReadinessIssue[] {
  const issues: ReadinessIssue[] = [];
  const add = (field: string, message: string) => issues.push({ field, message });

  if (config.privateCandidatePreview) add("privateCandidatePreview", "Disable the private candidate preview before launch.");

  if (!present(config.business.legalName)) add("business.legalName", "Add the legal business name.");
  if (!present(config.business.tradingName)) add("business.tradingName", "Add the public trading name.");
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(config.business.domain)) add("business.domain", "Add the verified store domain without a protocol.");
  if (!present(config.business.publicLocation)) add("business.publicLocation", "Add the public business location.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.contact.supportEmail)) add("contact.supportEmail", "Add a valid support email address.");
  if (!/^[A-Z]{3}$/.test(config.commerce.currency)) add("commerce.currency", "Use a three-letter ISO currency code.");
  if (!config.commerce.checkoutAvailable) add("commerce.checkoutAvailable", "Connect a working secure checkout.");
  if (!config.commerce.conventionalPaymentAvailable) add("commerce.conventionalPaymentAvailable", "Enable a conventional payment method.");
  if (config.shipping.destinations.length === 0) add("shipping.destinations", "Add at least one shipping destination.");
  if (!validRange(config.shipping.processingBusinessDays)) add("shipping.processingBusinessDays", "Add a valid processing-time range.");
  if (!validRange(config.shipping.deliveryBusinessDays)) add("shipping.deliveryBusinessDays", "Add a valid delivery-time range.");
  if (config.shipping.methods.length === 0) add("shipping.methods", "Add at least one shipping method.");
  if (config.shipping.standardShippingCents < 0) add("shipping.standardShippingCents", "Set a non-negative standard shipping price.");
  if (!config.returns.windowDays || config.returns.windowDays < 1) add("returns.windowDays", "Add the return window in days.");
  if (!present(config.returns.acceptedCondition)) add("returns.acceptedCondition", "Describe accepted return condition.");
  if (!present(config.returns.method)) add("returns.method", "Add a return method.");
  if (!present(config.returns.returnShippingResponsibility)) add("returns.returnShippingResponsibility", "State who pays return shipping.");
  if (!validRange(config.returns.refundBusinessDays)) add("returns.refundBusinessDays", "Add a valid refund-processing range.");
  if (!present(config.policyEffectiveDate)) add("policyEffectiveDate", "Add the policy effective date.");

  return issues;
}
