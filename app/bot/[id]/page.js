import Bot from "@/components/bot.js";
export const metadata = { title: "Bot" };
export default async function Page({ params }) { return <Bot id={(await params).id} />; }
