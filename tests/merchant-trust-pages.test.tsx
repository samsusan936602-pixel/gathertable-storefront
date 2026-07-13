import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Footer } from "@/components/footer";
import ContactPage from "@/app/contact/page";
import FaqPage from "@/app/faq/page";

afterEach(cleanup);
describe("merchant trust pages",()=>{
  it("links every required store and policy destination",()=>{
    render(<Footer/>);
    for(const [name,href] of [["Shop","/shop"],["About","/about"],["Contact","/contact"],["FAQ","/faq"],["Shipping","/policies/shipping"],["Returns & refunds","/policies/returns"],["Privacy","/policies/privacy"],["Terms","/policies/terms"],["Cookie notice","/policies/cookies"],["Accessibility","/policies/accessibility"],["Your privacy choices","/privacy-choices"]]){
      expect(screen.getByRole("link",{name})).toHaveAttribute("href",href);
    }
    expect(screen.getByText("Colorado, United States")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/secure payment|guaranteed approval/i);
  });
  it("provides an honest contact route state",()=>{
    render(<ContactPage/>);
    expect(screen.getByRole("heading",{name:"Customer support is currently unavailable."})).toBeInTheDocument();
    expect(screen.queryByRole("link",{name:/email/i})).not.toBeInTheDocument();
  });
  it("covers common customer service questions",()=>{
    render(<FaqPage/>);
    for(const question of ["Can I place an order online?","Which payment methods are accepted?","Can I change or cancel an order?","Where do you ship?","How can I track an order?","How do returns work?","What if an item arrives damaged or incorrect?","When will I receive a refund?","How can I check product availability?","How is my privacy protected?"]){
      expect(screen.getByText(question)).toBeInTheDocument();
    }
  });
});
