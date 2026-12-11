import { buildExplainMessages, parseExplanation, groundingCheck, SAMPLE_DOCUMENT } from "../lib/core.mjs";
// Live smoke test: sample bill -> Telugu explanation via Pollinations free API.
const r = await fetch("https://text.pollinations.ai/openai", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ model: "openai", messages: buildExplainMessages(SAMPLE_DOCUMENT, "te") }),
});
console.log("HTTP", r.status);
const d = await r.json().catch(() => null);
const text = d?.choices?.[0]?.message?.content || JSON.stringify(d).slice(0, 500);
console.log(text.slice(0, 2000));
const parsed = parseExplanation(text);
console.log("PARSED:", parsed ? "yes" : "NO");
if (parsed) console.log("SUSPICIOUS:", groundingCheck(parsed, SAMPLE_DOCUMENT));
