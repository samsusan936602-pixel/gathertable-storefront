"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export function CookieBanner(){const [visible,setVisible]=useState(false);useEffect(()=>{const gpc=(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl;if(gpc)localStorage.setItem("gathertable-consent","essential");if(!localStorage.getItem("gathertable-consent")){// Browser-only preference state is resolved after hydration.
// eslint-disable-next-line react-hooks/set-state-in-effect
setVisible(true)}},[]);if(!visible)return null;function save(value:"all"|"essential"){localStorage.setItem("gathertable-consent",value);setVisible(false)}return <aside className="cookie-banner" aria-label="Cookie choices"><div><strong>Your table, your choices.</strong><p>Essential browser storage keeps your cart and privacy choices available. Optional analytics remain off unless you accept. <Link href="/policies/cookies/">Learn more</Link></p></div><div><button className="button outline" onClick={()=>save("essential")}>Essential only</button><button className="button saffron" onClick={()=>save("all")}>Accept all</button></div></aside>}
