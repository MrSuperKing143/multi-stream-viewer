import type { Metadata } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "@/styles/globals.scss";

export const metadata: Metadata = {
  title: "Multi Stream Viewer",
  description: "Watch several Twitch streams side by side, with one chat panel.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
