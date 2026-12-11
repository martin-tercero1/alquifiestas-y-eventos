import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // @react-pdf/renderer renders PDFs with Node-native machinery (fontkit,
  // streams). Bundling it through the server compiler breaks that; keep it
  // external so the comprobante route (Brief 04 §9) can require it at runtime.
  serverExternalPackages: ["@react-pdf/renderer"],

  // Wedding invitations (Brief 06) carry guests' names and private links.
  // The pages say noindex in their metadata; this header covers what has no
  // <head> — the share image and the .ics file.
  async headers() {
    return [
      {
        source: "/boda/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          // A party's URL carries its token; "Cómo llegar" must not hand it to Maps.
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
      {
        // The couple's page: the URL is a credential. No indexing, and no
        // Referer leaking it to Google Maps or WhatsApp when they tap out.
        source: "/mi-boda/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
