import { Suspense } from "react";
import Arena from "@/components/arena.js";
export const metadata = { title: "Arena", description: "Schau dir Panzer-Duelle live an oder simuliere ganze Serien." };
export default function Page() { return <Suspense><Arena /></Suspense>; }
