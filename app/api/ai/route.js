// AI route. Primary: Azure AI Foundry (gpt-oss-120b) when server env vars are
// set. Otherwise returns 501 and the browser calls the free Pollinations API
// directly (per-visitor rate limit, no key needed) — so the public demo
// always works end to end.
export async function POST(req) {
  const { messages } = await req.json().catch(() => ({}));
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "messages required" }, { status: 400 });
  }
  const endpoint = process.env.AZURE_FOUNDRY_ENDPOINT;
  const key = process.env.AZURE_FOUNDRY_API_KEY;
  const model = process.env.AZURE_FOUNDRY_MODEL || "gpt-oss-120b";
  if (!endpoint || !key) {
    return Response.json({ fallback: "pollinations" }, { status: 501 });
  }
  const body = {
    model,
    input: messages.map((m) => ({
      type: "message",
      role: m.role,
      content: [{ type: "input_text", text: m.content }],
    })),
  };
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-key": key, Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    return Response.json({ fallback: "pollinations", upstream: r.status }, { status: 501 });
  }
  const data = await r.json();
  let text = "";
  for (const o of data.output || []) {
    for (const c of o.content || []) {
      if (c.type === "output_text") text += c.text;
    }
  }
  return Response.json({ text, engine: model });
}
