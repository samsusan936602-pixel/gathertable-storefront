import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Package, ShieldCheck, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { categories } from "@/lib/categories";
import { featuredProducts, products } from "@/lib/products";
import { ProductCard } from "@/components/product-card";

export default function Home() {
  return <>
    <section className="hero"><Image src="/images/hero-game-night.webp" alt="Friends enjoying a tabletop game night" fill priority/><div className="hero-shade"/><div className="hero-copy"><h1>Better nights<br/><em>start at the table.</em></h1><p>Thoughtful accessories for the games—and people—that bring us together.</p><Link href="/shop/" className="button saffron">Build your game night <ArrowRight/></Link></div></section>
    <section className="category-rail" aria-label="Shop categories">{categories.map((category, index) => <Link key={category.slug} href={`/shop/?category=${category.slug}`}><span>0{index+1}</span><div><strong>{category.name}</strong><small>{category.short}</small></div><ArrowRight/></Link>)}</section>
    <section className="editorial-section"><div className="section-heading"><div><p className="eyebrow">Essentials for every table</p><h2>Beautiful pieces.<br/>Built to be played.</h2></div><p>Gear that organizes the little things so everyone can stay in the moment.</p></div><div className="product-grid">{featuredProducts.slice(0,4).map((product) => <ProductCard product={product} key={product.id}/>)}</div><div className="center"><Link className="button outline" href="/shop/">Shop all accessories <ArrowRight/></Link></div></section>
    <section className="story-band"><div><p className="eyebrow">Made to gather</p><h2>Game night is more<br/>than a game.</h2><p>It is the ritual of setting the table, passing the snacks, and making a story together. Our collection is chosen to make that ritual smoother.</p><Link href="/about/" className="text-link">Our story <ArrowRight/></Link></div><div className="story-mosaic"><Image src={products[5].images[0]} alt={products[5].title} width={620} height={620}/><Image src={products[28].images[0]} alt={products[28].title} width={420} height={420}/></div></section>
    <section className="benefits"><div><Package/><strong>Free US shipping $75+</strong><span>Tracked delivery from our US network.</span></div><div><ShieldCheck/><strong>30-day returns</strong><span>Simple, transparent, and human.</span></div><div><Sparkle/><strong>Chosen for real play</strong><span>Useful gear without franchise noise.</span></div></section>
    <section className="newsletter"><p className="eyebrow">Pass the snacks</p><h2>Join the next game night.</h2><p>New gear, table inspiration, and occasional offers. No spam.</p><form><input type="email" placeholder="Email address" aria-label="Email address" required/><button className="button saffron">Join the table</button></form></section>
  </>;
}
