"use client";
import { useRef, useState } from "react";
import {
  LANGUAGES, SAMPLE_DOCUMENT, buildExplainMessages, buildFollowUpMessages,
  parseExplanation, groundingCheck,
} from "../lib/core.mjs";

// AI call: own server route first (Azure Foundry when configured), then the
// free Pollinations API straight from the browser (no key, per-visitor limit).
async function askAI(messages) {
  try {
    const r = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
    });
    if (r.ok) {
      const d = await r.json();
      if (d.text) return { text: d.text, engine: d.engine || "Azure AI Foundry" };
    }
  } catch {}
  const r2 = await fetch("https://text.pollinations.ai/openai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "openai", messages }),
  });
  if (!r2.ok) throw new Error(`AI service busy (${r2.status}). Wait a few seconds and try again.`);
  const d2 = await r2.json();
  const text = d2?.choices?.[0]?.message?.content || "";
  if (!text) throw new Error("AI returned an empty answer. Please try again.");
  return { text, engine: "Pollinations (free tier)" };
}

export default function Home() {
  const [lang, setLang] = useState("te");
  const [doc, setDoc] = useState("");
  const [result, setResult] = useState(null);
  const [engine, setEngine] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [chat, setChat] = useState([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [checked, setChecked] = useState([]);
  const fileRef = useRef(null);

  const langObj = LANGUAGES.find((l) => l.code === lang);

  async function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(""); setBusy(true);
    try {
      if (f.type.startsWith("image/")) {
        setStatus("Reading the photo (OCR)… this can take ~20 seconds first time.");
        const Tesseract = (await import("tesseract.js")).default;
        const { data } = await Tesseract.recognize(f, "eng");
        setDoc(data.text.trim());
        setStatus("Photo read. Check the text, fix anything wrong, then explain.");
      } else if (f.type === "application/pdf") {
        setStatus("Reading the PDF…");
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
        const buf = await f.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: buf }).promise;
        let text = "";
        for (let i = 1; i <= Math.min(pdf.numPages, 6); i++) {
          const page = await pdf.getPage(i);
          const tc = await page.getTextContent();
          text += tc.items.map((it) => it.str).join(" ") + "\n\n";
        }
        setDoc(text.trim());
        setStatus(text.trim() ? "PDF read. Now explain it." :
          "No text found in that PDF (it may be a scanned image — try a photo instead).");
      } else {
        setDoc(await f.text());
        setStatus("File loaded. Now explain it.");
      }
    } catch (err) {
      setError("Could not read that file: " + err.message);
    } finally { setBusy(false); }
  }

  async function explain() {
    if (doc.trim().length < 40) { setError("Paste or upload a document first (or try the sample)."); return; }
    setError(""); setBusy(true); setResult(null); setChat([]); setChecked([]);
    setStatus(`Explaining in ${langObj.name}…`);
    try {
      const { text, engine } = await askAI(buildExplainMessages(doc, lang));
      const parsed = parseExplanation(text);
      if (!parsed) throw new Error("The AI answer could not be read. Please try once more.");
      parsed._suspicious = groundingCheck(parsed, doc);
      setResult(parsed); setEngine(engine);
      setStatus("");
    } catch (err) { setError(err.message); setStatus(""); }
    finally { setBusy(false); }
  }

  async function ask() {
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true); setQuestion("");
    const history = [...chat, { role: "user", text: q }];
    setChat(history);
    try {
      const { text } = await askAI(buildFollowUpMessages(doc, lang, chat, q));
      setChat([...history, { role: "assistant", text: text.trim() }]);
    } catch (err) {
      setChat([...history, { role: "assistant", text: "⚠ " + err.message }]);
    } finally { setAsking(false); }
  }

  function speak() {
    if (!result) return;
    const u = new SpeechSynthesisUtterance(
      `${result.title}. ${result.summary} ${result.nextSteps.join(". ")}`);
    u.lang = langObj.speech;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }

  return (
    <div className="wrap">
      <header className="hero">
        <div className="logo">SaralPatra · సరళపత్రం</div>
        <h1>That official letter,<br /><span className="te">in your own words.</span></h1>
        <p className="sub">
          Photograph or paste any government letter, bank notice, bill or agreement.
          SaralPatra explains it in plain language — who sent it, what they want,
          every amount and deadline, and exactly what to do next.
          Nothing is invented: if the document doesn&apos;t say it, we say so.
        </p>
        <div className="langs" role="tablist" aria-label="Explanation language">
          {LANGUAGES.map((l) => (
            <button key={l.code} className={lang === l.code ? "on" : ""}
              onClick={() => setLang(l.code)}>{l.label}</button>
          ))}
        </div>
      </header>

      <div className="grid">
        <section className="card">
          <h2>1 · Your document</h2>
          <div className="drop" onClick={() => fileRef.current?.click()}>
            📷 Upload a photo or PDF of the document
            <input ref={fileRef} type="file" accept="image/*,application/pdf,.txt"
              hidden onChange={onFile} />
          </div>
          <textarea value={doc} onChange={(e) => setDoc(e.target.value)}
            placeholder="…or paste the document text here. The original stays visible beside the explanation, so you can always check." />
          <div className="row">
            <button className="btn" onClick={explain} disabled={busy}>
              {busy ? "Working…" : `Explain in ${langObj.name}`}
            </button>
            <button className="btn ghost" disabled={busy}
              onClick={() => { setDoc(SAMPLE_DOCUMENT); setError(""); setStatus("Sample electricity bill loaded — hit Explain."); }}>
              Try a sample bill
            </button>
          </div>
          {status && <div className="status">{status}</div>}
          {error && <div className="status error">{error}</div>}
        </section>

        <section className="card result" aria-live="polite">
          <h2>2 · Plain-words explanation
            {engine && <span className="badge">AI: {engine}</span>}</h2>
          {!result && <p className="sub" style={{ textAlign: "left", margin: 0 }}>
            Your explanation will appear here — summary, key facts, deadlines and
            next steps in {langObj.name}, with follow-up questions answered only
            from your document.</p>}
          {result && (<>
            <h2 className="title">{result.title}</h2>
            <p className="summary">{result.summary}</p>
            <div className="facts">
              <div className="fact"><b>From</b>{result.keyFacts.from || "Not stated"}</div>
              <div className="fact"><b>What they want</b>{result.keyFacts.wants || "Not stated"}</div>
              <div className="fact"><b>Amounts</b>
                {result.keyFacts.amounts.length
                  ? <ul>{result.keyFacts.amounts.map((a, i) => <li key={i}>{a}</li>)}</ul>
                  : "No amounts mentioned"}</div>
              <div className="fact"><b>Dates &amp; deadlines</b>
                {result.keyFacts.dates.length
                  ? <ul>{result.keyFacts.dates.map((d, i) => <li key={i}>{d}</li>)}</ul>
                  : "No dates mentioned"}</div>
            </div>
            <h2>What you need to do next</h2>
            <ol className="steps">
              {result.nextSteps.map((s, i) => (
                <li key={i}>
                  <label>
                    <input type="checkbox" checked={checked.includes(i)}
                      onChange={() => setChecked(checked.includes(i)
                        ? checked.filter((x) => x !== i) : [...checked, i])} /> {s}
                  </label>
                </li>))}
            </ol>
            {(result.warnings.length > 0 || result._suspicious?.length > 0) && (
              <div className="warnbox"><b>Careful</b>
                <ul className="warns">
                  {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  {result._suspicious?.map((s, i) => (
                    <li key={"s" + i}>Double-check against the original: “{s}” — this number was not found in your document text.</li>))}
                </ul>
              </div>)}
            <div className="row">
              <button className="btn ghost small" onClick={speak}>🔊 Read aloud</button>
              <button className="btn ghost small" onClick={() => speechSynthesis.cancel()}>Stop</button>
            </div>
            <div className="chat">
              <h2>Ask about this document</h2>
              {chat.map((m, i) => (
                <div className="msg" key={i}>
                  <b>{m.role === "user" ? "You: " : "SaralPatra: "}</b>{m.text}
                </div>))}
              <div className="askrow">
                <input value={question} onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && ask()}
                  placeholder="e.g. What happens if I pay late?" />
                <button className="btn small" onClick={ask} disabled={asking}>
                  {asking ? "…" : "Ask"}</button>
              </div>
            </div>
          </>)}
        </section>
      </div>

      <footer>
        Built solo for the Edvinci AI Hackathon 2026 · PS-03 Language AI<br />
        Your document text is sent to the AI model only to explain it; nothing is stored.
        Always verify amounts and deadlines against the original before paying.
      </footer>
    </div>
  );
}
