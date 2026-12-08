import type { Metadata, Viewport } from "next";
import "./globals.css";
import { canIndexSite, SITE_URL } from "@/lib/seo";
import "./tutorial.css";
import { fontVars } from "./fonts";
import { PwaManager } from "@/components/PwaManager";
import { NativeShell } from "@/components/NativeShell";
import { AppSplash } from "@/components/AppSplash";
import { MetaConsentPrompt } from "@/components/MetaConsent";
import { NativePush } from "@/components/NativePush";
import { AdsBoot } from "@/components/ads/AdsBoot";
import { AuthBoot } from "@/components/AuthBoot";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { TutorialExperimentProvider } from "@/lib/useTutorialExperiment";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  robots: { index: canIndexSite(), follow: true },
  title: "Kartaonica — kartaške igre online sa prijateljima",
  description:
    "Klasične kartaške igre online. Sjedi za sto odmah ili pozovi prijatelje preko linka — besplatno, u pregledaču ili u aplikaciji.",
  openGraph: {
    title: "Kartaonica — Žandar, Raub, Poker",
    description:
      "Ko je za jednu? Pozovi prijatelje i igraj online — besplatno, bez instalacije.",
    // Novo ime fajla namjerno: WhatsApp/Facebook keširaju preview po URL-u slike.
    // JPEG < 300 KB — WhatsApp ne prikazuje preview za velike slike.
    images: [
      {
        url: "/og-share.jpg",
        width: 1200,
        height: 630,
        alt: "Ko je za jednu? Žandar, Raub, Poker",
      },
    ],
    type: "website",
    locale: "bs_BA",
  },
  manifest: "/manifest.webmanifest",
  // Uz `translate="no"` dolje: Chrome nudi prevod stranice `bs` → `hr`/`sr`, a
  // prevodilac zamjenjuje tekstualne čvorove, pa React pada na `removeChild`.
  other: { google: "notranslate" },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Kartaonica",
  },
  icons: {
    icon: "/icon-192.png",
    apple: "/apple-icon.png",
  },
};

// viewport-fit=cover — notch/home-indicator safe areas (DS §6, §1.5)
export const viewport: Viewport = {
  themeColor: "#18181b",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="bs"
      translate="no"
      className="h-full antialiased"
      style={fontVars}
    >
      <body className="min-h-full flex flex-col">
        <TutorialExperimentProvider>{children}</TutorialExperimentProvider>
        <PwaManager />
        <NativeShell />
        <AppSplash />
        <MetaConsentPrompt />
        <NativePush />
        <AuthBoot />
        <AdsBoot />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
