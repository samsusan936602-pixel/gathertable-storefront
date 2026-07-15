import { notFound } from "next/navigation";
import { ProductDetail } from "@/components/product-detail";
import { ProductCard } from "@/components/product-card";
import { getProduct, getProducts } from "@/lib/products";

export async function generateStaticParams() {
  return (await getProducts()).map((product) => ({ slug: product.slug }));
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [product, products] = await Promise.all([getProduct(slug), getProducts()]);
  if (!product) notFound();
  return <>
    <ProductDetail product={product}/>
    <section className="editorial-section compact">
      <div className="section-heading"><h2>Keep the table going.</h2></div>
      <div className="product-grid">{products.filter((item) => item.id !== product.id).slice(0, 4).map((item, index) => <ProductCard product={item} priority={index === 0} key={item.id}/>)}</div>
    </section>
  </>;
}
