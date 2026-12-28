import { Suspense } from "react";
import Join from "@/components/join.js";
export const metadata = { title: "Mitmachen", description: "In drei Schritten zum eigenen KI-Panzer." };
export default function Page() { return <Suspense><Join /></Suspense>; }
