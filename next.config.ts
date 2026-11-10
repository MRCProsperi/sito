import type { NextConfig } from "next";

// Static export: the site is built to ./out and uploaded to the Aruba (Apache) hosting.
// Redirects from the old WordPress URLs live in public/.htaccess, because
// next.config redirects are not applied to static exports.
const nextConfig: NextConfig = {
  output: "export",
  // Build ID fisso: di default cambia a ogni build e finisce dentro TUTTE le pagine HTML,
  // quindi il deploy ricaricava ~1400 file anche per una modifica da una riga.
  generateBuildId: async () => "virtus-static",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;
