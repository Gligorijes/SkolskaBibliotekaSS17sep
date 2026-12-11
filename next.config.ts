import type { NextConfig } from "next";

/**
 * Next.js konfiguracija.
 * - securityHeaders: strogi HTTP headeri (CSP bez unsafe-inline, HSTS, itd.)
 * - Team HTTP security headers se takođe mogu postaviti na reverse proxy (vidi deploy/).
 */
const securityHeaders = [
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin",
  },
  {
    key: "Cross-Origin-Resource-Policy",
    value: "same-origin",
  },
  {
    // Bez „preload“: sajt nije registrovan na hstspreload.org, pa preload direktiva
    // samo „obećava“ browserima HSTS za domen koji ne kontrolišemo u potpunosti.
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  output: "standalone", // za mali Docker image
  // pdfkit (preko fontkit-a) koristi SWC dekoratore koje Turbopack ne ume
  // da prevede; na serveru ga ostavljamo kao običan Node.js paket.
  // exceljs: učitava se samo dinamički za XLSX uvoz; kao eksterni paket izbegavamo
  // da Turbopack bundluje unzipper-ov LAZY require('@aws-sdk/client-s3') — S3
  // putanju ne koristimo i paket namerno NIJE zavisnost projekta.
  serverExternalPackages: ["pdfkit", "exceljs"],
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // Next 16 podrazumevano uključuje MCP dev server, koji piše
    // `.next/dev/logs/next-development.log`. Na Windows-u taj upis pokreće
    // Turbopack watcher, pa se stranica u `next dev` reload-uje u petlji.
    mcpServer: false,
  },
  images: {
    // Slike se služe direktno (bez /_next/image optimizera) — taj endpoint je
    // zatvoren u proxy.ts (403), čime se uklanja SSRF/bandwidth vektor zloupotrebe.
    unoptimized: true,
    // Dozvoljene domene za korice; optimizator slika je isključen, pa se
    // eksterni URL-ovi ne proxy-uju kroz server.
    remotePatterns: [
      { protocol: "https", hostname: "tehnika.edu.rs" },
      { protocol: "https", hostname: "covers.openlibrary.org" },
      { protocol: "https", hostname: "books.google.com" },
      { protocol: "https", hostname: "books.googleusercontent.com" },
    ],
  },
  async redirects() {
    return [
      {
        // Stara putanja sa dijakritikom (pre naziva bez dijakritike).
        source: "/bibliotekar/kašnjenja",
        destination: "/bibliotekar/kasnjenja",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
