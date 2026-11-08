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
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
    ];
  },
};

export default nextConfig;
