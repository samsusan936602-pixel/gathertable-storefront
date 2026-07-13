import {describe,expect,it} from "vitest";
import {getDefaultSelection,getOptionValueState,resolveVariant,validateProductVariants} from "@/lib/product-variants";
import type {ConsumerProduct} from "@/types/catalog";
const product:ConsumerProduct={id:"tray",slug:"tray",sku:"TRAY",title:"Tray",description:"",category:"dice-accessories",price:2000,images:["/tray.jpg"],materials:["Wood"],colors:["Natural"],specs:{},options:[{name:"Color",values:["Natural","Black"]},{name:"Size",values:["Small","Large"]}],variants:[{id:"natural-small",sku:"NS",options:{Color:"Natural",Size:"Small"},price:2000,available:true},{id:"black-large",sku:"BL",options:{Color:"Black",Size:"Large"},price:2500,available:true}]};
describe("product variants",()=>{
 it("validates and resolves exact combinations",()=>{expect(validateProductVariants(product)).toEqual([]);expect(getDefaultSelection(product)).toEqual({Color:"Natural",Size:"Small"});expect(resolveVariant(product,{Color:"Black",Size:"Large"})?.sku).toBe("BL");expect(resolveVariant(product,{Color:"Natural",Size:"Large"})).toBeNull()});
 it("marks impossible values unavailable",()=>expect(getOptionValueState(product,{Color:"Natural",Size:"Small"},"Size","Large")).toBe("unavailable"));
 it("reports duplicate identity and invalid commercial data",()=>{const invalid={...product,variants:[product.variants[0],{...product.variants[0],price:0}]};expect(validateProductVariants(invalid).map(i=>i.field)).toEqual(expect.arrayContaining(["variants.natural-small.id","variants.natural-small.sku","variants.natural-small.price","variants.natural-small.options"]))});
});
