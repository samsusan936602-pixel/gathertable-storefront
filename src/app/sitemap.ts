import type { MetadataRoute } from "next";
import publicProducts from "@/data/public-products.json";
import { policies } from "@/lib/policies";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3047";

export default function sitemap(): MetadataRoute.Sitemap {
  const fixed = ["/", "/shop/", "/about/", "/faq/", "/contact/", "/account/", "/checkout/", "/privacy-choices/"];
  const products = (publicProducts as Array<{ slug: string }>).map((product) => `/product/${product.slug}/`);
  const policyPages = Object.keys(policies).map((slug) => `/policies/${slug}/`);
  const allRoutes = [...fixed, ...policyPages, ...products];

  return allRoutes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    priority: route === "/" ? 1 : 0.8,
  }));
}
