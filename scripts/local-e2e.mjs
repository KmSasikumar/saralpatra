import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { buildExplainMessages, parseExplanation, groundingCheck, SAMPLE_DOCUMENT } from "../lib/core.mjs";

const env = { ...process.env };
for (const line of readFileSync(process.env.HOME + "/workspace/azure-foundry/.env", "utf8").split("\n")) {
  const i = line.indexOf("=");
  if (i > 0) env[line.slice(0, i)] = line.slice(i + 1);
}
env.AZURE_FOUNDRY_MODEL = "gpt-oss-120b";
const server = spawn("npm", ["run", "start", "--", "-p", "3100"], { env, stdio: "ignore" });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  for (let i = 0; i < 30; i++) {
    try { const r = await fetch("http://localhost:3100/"); if (r.ok) break; } catch {}
    await wait(1000);
  }
  const page = await (await fetch("http://localhost:3100/")).text();
  console.log("PAGE OK:", page.includes("SaralPatra"));
  const r = await fetch("http://localhost:3100/api/ai", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: buildExplainMessages(SAMPLE_DOCUMENT, "te") }),
  });
  const d = await r.json();
  console.log("API HTTP", r.status, "engine:", d.engine);
  console.log((d.text || JSON.stringify(d)).slice(0, 1600));
  const parsed = parseExplanation(d.text || "");
  console.log("PARSED:", parsed ? "yes" : "NO");
  if (parsed) console.log("SUSPICIOUS:", groundingCheck(parsed, SAMPLE_DOCUMENT));
} finally { server.kill(); }
