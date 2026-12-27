/** @type {import('next').NextConfig} */
export default {
  // Engine, Sandbox und Hausbots werden zur Laufzeit als Dateien gelesen und müssen mit in die Vercel-Funktionen.
  outputFileTracingIncludes: { "/api/**": ["./engine/**", "./bots/**"] },
  // PGlite ist nur die lokale Ersatzdatenbank.
  outputFileTracingExcludes: { "/**": ["./node_modules/@electric-sql/**", "./.data/**"] },
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  poweredByHeader: false,
  agentRules: false,
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ] }];
  },
};
