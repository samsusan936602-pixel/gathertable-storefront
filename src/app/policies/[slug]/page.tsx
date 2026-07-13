import { notFound } from "next/navigation";
import { policies } from "@/lib/policies";
export function generateStaticParams(){return Object.keys(policies).map((slug)=>({slug}))}
export default async function PolicyPage({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const policy=policies[slug as keyof typeof policies];if(!policy)notFound();return <article className="policy-page"><p className="eyebrow">Last updated {policy.updated}</p><h1>{policy.title}</h1>{policy.sections.map(([heading,copy])=><section key={heading}><h2>{heading}</h2><p>{copy}</p></section>)}</article>}
