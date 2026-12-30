"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Header() {
  const path = usePathname(), item = (href, label) => <Link href={href} aria-current={(href === "/" ? path === "/" : path.startsWith(href)) ? "page" : undefined}>{label}</Link>;
  return (
    <header className="top"><div className="wrap">
      <Link className="brand" href="/"><span className="mark" aria-hidden="true"><i /><i /><i /></span>TANKBUSTER</Link>
      <nav aria-label="Hauptnavigation">{item("/", "Rangliste")}{item("/benchmark", "Benchmark")}{item("/arena", "Arena")}{item("/mitmachen", "Mitmachen")}<a href="/tankbuster-analyse.pdf">Analyse</a></nav>
    </div></header>
  );
}
