import {cleanup,render,screen} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {afterEach,describe,expect,it,vi} from "vitest";
import {ProductDetail} from "@/components/product-detail";
import type {ConsumerProduct} from "@/types/catalog";
const add=vi.fn();vi.mock("@/components/store-provider",()=>({useStore:()=>({add})}));
const product:ConsumerProduct={id:"tray",slug:"tray",sku:"NAT",title:"Dice Tray",description:"A folding tray.",category:"dice-accessories",price:2000,images:["/natural.jpg","/black.jpg"],materials:["Textile"],colors:["Natural","Black"],specs:{Size:"Small"},options:[{name:"Color",values:["Natural","Black"]}],variants:[{id:"natural",sku:"NAT",options:{Color:"Natural"},price:2000,available:true,image:"/natural.jpg"},{id:"black",sku:"BLK",options:{Color:"Black"},price:2500,available:true,image:"/black.jpg"}]};
afterEach(()=>{cleanup();add.mockReset()});
describe("product detail variants",()=>{
  it("labels every gallery thumbnail and prioritizes the primary image",()=>{render(<ProductDetail product={product}/>);expect(screen.getByRole("button",{name:"View Dice Tray image 1"})).toBeInTheDocument();expect(screen.getByRole("button",{name:"View Dice Tray image 2"})).toBeInTheDocument();const image=screen.getByRole("img",{name:"Dice Tray"});expect(image).toHaveAttribute("loading","eager");expect(image).toHaveAttribute("fetchpriority","high")});
  it("updates the selected variant and adds its exact identity",async()=>{const user=userEvent.setup();render(<ProductDetail product={product}/>);expect(screen.getByText("SKU NAT")).toBeInTheDocument();await user.click(screen.getByRole("radio",{name:"Black"}));expect(screen.getByText("SKU BLK")).toBeInTheDocument();expect(screen.getAllByText("$25.00").length).toBeGreaterThan(0);await user.click(screen.getByRole("button",{name:/Add to bag/}));expect(add).toHaveBeenCalledWith(expect.objectContaining({variantId:"black",variant:"Black",price:2500,image:"/black.jpg"}))});
  it("renders no option group for a product without alternatives",()=>{render(<ProductDetail product={{...product,options:[],variants:[{id:"single",sku:"ONE",options:{},price:2000,available:true}]}}/>);expect(screen.queryByRole("radio")).not.toBeInTheDocument()});
});
