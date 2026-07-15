import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Package, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { categories } from "@/lib/categories";
import { getProducts } from "@/lib/products";
import { ProductCard } from "@/components/product-card";
import { launchConfig } from "@/config/launch";
import { formatMoney } from "@/lib/catalog";

export default async function Home() {
  const products = await getProducts();
  const featuredProducts = products.filter((product) => product.featured).slice(0, 8);
  return <>
    <section className="hero"><Image src="/images/hero-game-night.webp" alt="Friends enjoying a tabletop game night" fill priority/><div className="hero-shade"/><div className="hero-copy"><h1>Better nights<br/><em>start at the table.</em></h1><p>Thoughtful accessories for the games—and people—that bring us together.</p><Link href="/shop/" className="button saffron">Build your game night <ArrowRight/></Link></div></section>
    <section className="category-rail" aria-label="Shop categories">{categories.map((category, index) => <Link key={category.slug} href={`/shop/?category=${category.slug}`}><span>0{index+1}</span><div><strong>{category.name}</strong><small>{category.short}</small></div><ArrowRight/></Link>)}</section>
    <section className="editorial-section"><div className="section-heading"><div><p className="eyebrow">Essentials for every table</p><h2>Beautiful pieces.<br/>Built to be played.</h2></div><p>Gear that organizes the little things so everyone can stay in the moment.</p></div><div className="product-grid">{featuredProducts.slice(0,4).map((product, index) => <ProductCard product={product} priority={index === 0} key={product.id}/>)}</div><div className="center"><Link className="button outline" href="/shop/">Shop all accessories <ArrowRight/></Link></div></section>
    <section className="story-band"><div><p className="eyebrow">Made to gather</p><h2>Game night is more<br/>than a game.</h2><p>It is the ritual of setting the table, passing the snacks, and making a story together. Our collection is chosen to make that ritual smoother.</p><Link href="/about/" className="text-link">Our story <ArrowRight/></Link></div><div className="story-mosaic"><Image src={products[5].images[0]} alt={products[5].title} width={620} height={620}/><Image src={products[28].images[0]} alt={products[28].title} width={420} height={420}/></div></section>
    {(launchConfig.shipping.freeShippingThreshold !== null || launchConfig.shipping.destinations.length > 0 || launchConfig.returns.windowDays !== null) && <section className="benefits">
      {launchConfig.shipping.freeShippingThreshold !== null && <div><Package/><strong>Free shipping from {formatMoney(launchConfig.shipping.freeShippingThreshold * 100)}</strong><span>Eligibility is confirmed with the available shipping options.</span></div>}
      {launchConfig.shipping.destinations.length > 0 && <div><Package/><strong>Published shipping destinations</strong><span>{launchConfig.shipping.destinations.join(", ")}</span></div>}
      {launchConfig.returns.windowDays !== null && <div><ShieldCheck/><strong>{launchConfig.returns.windowDays}-day returns</strong><span>Eligibility is described in our returns policy.</span></div>}
    </section>}
  </>;
}
