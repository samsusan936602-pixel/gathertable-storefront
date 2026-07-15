import {describe,expect,it} from "vitest";
import {getProducts} from "@/lib/products";

const products=await getProducts();

describe("documented catalog variants",()=>{
  it.each([
    ["3 in 1 Dice Container with Tray, Tower, and Storage",["Blue","Gray","Purple","Red"],["4808","4809","4811","4810"]],
    ["Magnetic Hexagon Dice Tray",["Black","Brown","Cyan","Purple","Red"],["5056","5058","5059","5061","5060"]],
    ["Set of Two Folding Hexagon Dice Trays",["Black and Brown","Black and Cyan","Black and Red","Dark Green and Violet","Red and Royal Blue","Violet and Sky Blue"],["4677","4679","4675","4680","4743","4799"]],
  ])("consolidates %s with exact source-backed choices",(title,values,skus)=>{
    const matches=products.filter(product=>product.title===title);
    expect(matches).toHaveLength(1);
    expect(matches[0].options).toEqual([{name:"Color",values}]);
    expect(matches[0].variants.map(variant=>variant.sku)).toEqual(skus);
    expect(matches[0].variants.map(variant=>variant.options.Color)).toEqual(values);
    expect(matches[0].variants.every(variant=>variant.image&&variant.available)).toBe(true);
  });

  it("does not expose former family members as duplicate products",()=>{
    expect(products.some(product=>/Magnetic Hexagon Dice Tray -/.test(product.title))).toBe(false);
  });
});
