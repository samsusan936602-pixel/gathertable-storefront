import { notFound } from "next/navigation";
import { ProductDetail } from "@/components/product-detail";
import { ProductCard } from "@/components/product-card";
import { getProduct, products } from "@/lib/products";

export function generateStaticParams(){ return products.map((product)=>({slug:product.slug})); }
export default async function ProductPage({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const product=getProduct(slug);if(!product)notFound();return <><ProductDetail product={product}/><section className="editorial-section compact"><div className="section-heading"><h2>Keep the table going.</h2></div><div className="product-grid">{products.filter((item)=>item.id!==product.id).slice(0,4).map((item)=><ProductCard product={item} key={item.id}/>)}</div></section></>}
