export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return;
  // Node.js runtime: node-only kod (process.exit, fs, ...) živi u posebnom fajlu,
  // jer Turbopack instrumentation kompajlira i za edge bundle — tamo
  // `process.env.NEXT_RUNTIME` je konstanta "edge", pa se ova grana uklanja
  // kao mrtav kod i edge bundle ne vidi process.exit().
  const { registerNode } = await import("./instrumentation.node");
  await registerNode();
}
