import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Footer } from "@/components/footer";
import type { PlannedPaymentMethod } from "@/lib/launch-readiness";
import ContactPage from "@/app/contact/page";
import FaqPage from "@/app/faq/page";

afterEach(()=>{cleanup();vi.doUnmock("@/config/launch");vi.resetModules();});

type TrustConfig = {
  conventionalPaymentAvailable?: boolean;
  legalDetails?: { entityType: string; jurisdiction: string; entityId: string; legalAddress: string };
  paymentMethods?: PlannedPaymentMethod[];
};

async function renderFooterWithTrustConfig({conventionalPaymentAvailable,legalDetails,paymentMethods}:TrustConfig){
  vi.resetModules();
  vi.doMock("@/config/launch",()=>({launchConfig:{business:{legalName:"LEANGEL VONIX INC",tradingName:"LEANGEL VONIX",publicLocation:"Salt Lake City, Utah, United States",legalDetails},contact:{supportEmail:"support@gathertable.store",phone:"654-654-9889"},commerce:{conventionalPaymentAvailable,plannedPaymentMethods:paymentMethods}}}));
  const {Footer:ConfiguredFooter}=await import("@/components/footer");
  render(<ConfiguredFooter/>);
}
describe("merchant trust pages",()=>{
  it("links every required store and policy destination",()=>{
    render(<Footer/>);
    for(const [name,href] of [["Shop all","/shop"],["Dice","/shop?category=dice-accessories"],["Cards","/shop?category=card-game-tools"],["Organize","/shop?category=game-night"],["Our story","/about"],["Contact","/contact"],["FAQ","/faq"],["Shipping","/policies/shipping"],["Returns & refunds","/policies/returns"],["My orders","/orders"],["Track order","/track-order"],["Cancel order","/cancel-order"],["Privacy","/policies/privacy"],["Terms","/policies/terms"],["Cookie notice","/policies/cookies"],["Accessibility","/policies/accessibility"],["Your privacy choices","/privacy-choices"]]){
      expect(screen.getByRole("link",{name})).toHaveAttribute("href",href);
    }
    expect(document.body).not.toHaveTextContent(/secure payment|guaranteed approval/i);
  });
  it("shows forthcoming payment options and verified business details",()=>{
    render(<Footer/>);

    expect(screen.getByLabelText("Payment options and business information")).toHaveClass("footer-trust--split");
    expect(screen.getByText("LEANGEL VONIX")).toBeVisible();

    for(const text of ["Additional payment options coming soon.","LEANGEL VONIX INC","Corporation / Colorado","Entity ID: 2607071085598B","909 Nocturne Dr, Salt Lake City, UT 84116","654-654-9889"]){
      expect(screen.getByText(text)).toBeVisible();
    }
    for(const name of ["Visa","Mastercard","American Express","PayPal","Apple Pay"]){
      expect(screen.getByRole("img",{name})).toBeInTheDocument();
    }
    expect(document.body).not.toHaveTextContent(/secure payment|accepted payment methods|guaranteed approval/i);
  });
  it("uses the fallback disclosure when conventional payment is unavailable",async()=>{
    await renderFooterWithTrustConfig({conventionalPaymentAvailable:false,paymentMethods:["visa"]});

    expect(screen.getByLabelText("Payment options and business information")).toHaveClass("footer-trust--single");
    expect(screen.getByText("Payment options coming soon.")).toBeInTheDocument();
    expect(screen.getByRole("img",{name:"Visa"})).toBeInTheDocument();
    expect(screen.queryByText("LEANGEL VONIX INC")).not.toBeInTheDocument();
  });
  it("uses one full-width trust panel for legal-only configuration",async()=>{
    await renderFooterWithTrustConfig({legalDetails:{entityType:"Corporation",jurisdiction:"Colorado",entityId:"2607071085598B",legalAddress:"909 Nocturne Dr, Salt Lake City, UT 84116"}});

    expect(screen.getByLabelText("Payment options and business information")).toHaveClass("footer-trust--single");
    expect(screen.getByText("LEANGEL VONIX INC")).toBeInTheDocument();
    expect(screen.queryByText("Payment options coming soon.")).not.toBeInTheDocument();
  });
  it("omits the trust band when no optional trust details are configured",async()=>{
    await renderFooterWithTrustConfig({});
    expect(screen.queryByLabelText("Payment options and business information")).not.toBeInTheDocument();
  });
  it("provides an honest contact route state",()=>{
    render(<ContactPage/>);
    expect(screen.getByRole("heading",{name:"Get in touch"})).toBeInTheDocument();
    expect(screen.getByRole("textbox",{name:"Email"})).toBeInTheDocument();
  });
  it("covers common customer service questions",()=>{
    render(<FaqPage/>);
    for(const question of ["Can I place an order online?","Which payment methods are accepted?","Can I change or cancel an order?","Where do you ship?","How can I track an order?","How do returns work?","What if an item arrives damaged or incorrect?","When will I receive a refund?","How can I check product availability?","How is my privacy protected?"]){
      expect(screen.getByText(question)).toBeInTheDocument();
    }
  });
});
