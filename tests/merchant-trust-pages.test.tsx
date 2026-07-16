import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Footer } from "@/components/footer";
import { launchConfig } from "@/config/launch";
import ContactPage from "@/app/contact/page";
import FaqPage from "@/app/faq/page";

afterEach(cleanup);
describe("merchant trust pages",()=>{
  it("links every required store and policy destination",()=>{
    render(<Footer/>);
    for(const [name,href] of [["Shop","/shop"],["About","/about"],["Contact","/contact"],["FAQ","/faq"],["Shipping","/policies/shipping"],["Returns & refunds","/policies/returns"],["Privacy","/policies/privacy"],["Terms","/policies/terms"],["Cookie notice","/policies/cookies"],["Accessibility","/policies/accessibility"],["Your privacy choices","/privacy-choices"]]){
      expect(screen.getByRole("link",{name})).toHaveAttribute("href",href);
    }
    expect(document.body).not.toHaveTextContent(/secure payment|guaranteed approval/i);
  });
  it("shows forthcoming payment options and verified business details",()=>{
    render(<Footer/>);

    for(const text of ["Payment options coming soon.","LEANGEL VONIX INC","Corporation / Colorado","Entity ID: 2607071085598B","909 Nocturne Dr, Salt Lake City, UT 84116","654-654-9889"]){
      expect(screen.getByText(text)).toBeVisible();
    }
    for(const name of ["Visa","Mastercard","American Express","PayPal","Apple Pay"]){
      expect(screen.getByRole("img",{name})).toBeInTheDocument();
    }
    expect(document.body).not.toHaveTextContent(/secure payment|accepted payment methods|guaranteed approval/i);
  });
  it("omits the trust band when no optional trust details are configured",()=>{
    const legalDetails=launchConfig.business.legalDetails;
    const plannedPaymentMethods=launchConfig.commerce.plannedPaymentMethods;
    launchConfig.business.legalDetails=undefined;
    launchConfig.commerce.plannedPaymentMethods=undefined;

    try{
      render(<Footer/>);
      expect(screen.queryByLabelText("Payment options and business information")).not.toBeInTheDocument();
    }finally{
      launchConfig.business.legalDetails=legalDetails;
      launchConfig.commerce.plannedPaymentMethods=plannedPaymentMethods;
    }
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
