import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sales Level Academy | AI Roleplay",
  description: "Practice real sales conversations with challenging AI customers.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
