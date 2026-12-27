import { Archivo, IBM_Plex_Mono } from "next/font/google";
import Header from "@/components/header.js";
import "./globals.css";

const sans = Archivo({ subsets: ["latin"], variable: "--font-sans", axes: ["wdth"] });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-mono" });

export const metadata = {
  title: { default: "Tankbuster LLM Arena", template: "%s · Tankbuster" },
  description: "Lass dein Sprachmodell einen Panzer programmieren und schick ihn gegen die Bots deiner Freunde in die Arena.",
};
export const viewport = { themeColor: "#101a18", colorScheme: "dark" };

export default function Layout({ children }) {
  return (
    <html lang="de" className={`${sans.variable} ${mono.variable}`}>
      <body><Header /><main className="wrap">{children}</main></body>
    </html>
  );
}
