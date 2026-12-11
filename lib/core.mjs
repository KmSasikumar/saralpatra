// Shared prompt + parsing logic for SaralPatra.
// Grounding rule: the model may only use facts present in the document.
// Anything absent must be reported as not stated — never invented.

export const LANGUAGES = [
  { code: "te", label: "తెలుగు", name: "Telugu", speech: "te-IN" },
  { code: "hi", label: "हिन्दी", name: "Hindi", speech: "hi-IN" },
  { code: "en", label: "English", name: "English", speech: "en-IN" },
  { code: "ta", label: "தமிழ்", name: "Tamil", speech: "ta-IN" },
  { code: "bn", label: "বাংলা", name: "Bengali", speech: "bn-IN" },
  { code: "kn", label: "ಕನ್ನಡ", name: "Kannada", speech: "kn-IN" },
  { code: "mr", label: "मराठी", name: "Marathi", speech: "mr-IN" },
  { code: "ml", label: "മലയാളം", name: "Malayalam", speech: "ml-IN" },
];

export function languageName(code) {
  return (LANGUAGES.find((l) => l.code === code) || LANGUAGES[0]).name;
}

export function buildExplainMessages(documentText, langCode) {
  const lang = languageName(langCode);
  return [
    {
      role: "system",
      content:
        "You explain official documents (government letters, bank notices, bills, insurance, legal agreements) " +
        "to ordinary readers in simple everyday language. STRICT GROUNDING: use only facts present in the document. " +
        "Never invent amounts, dates, names, deadlines or obligations. If something is not in the document, say it is not stated. " +
        "Copy proper names, place names and organisation names exactly as written in the document — do not translate or alter them. " +
        "Reply with a single valid JSON object only — no markdown, no commentary.",
    },
    {
      role: "user",
      content:
        `Explain this document in simple ${lang} (write the summary, key facts and next steps in ${lang} script; ` +
        `keep numbers, dates and proper names exactly as in the document).\n\n` +
        `Return JSON with exactly these keys:\n` +
        `{\n` +
        `  "title": "short plain title of what this document is, in ${lang}",\n` +
        `  "summary": "3-5 short sentences in simple ${lang}: what this is and why it matters",\n` +
        `  "keyFacts": {\n` +
        `    "from": "who sent it, or 'not stated'",\n` +
        `    "wants": "what they want from the reader, in ${lang}",\n` +
        `    "amounts": ["every amount with what it is for, e.g. '₹1,240 — electricity bill'"],\n` +
        `    "dates": ["every date/deadline with what it is for"]\n` +
        `  },\n` +
        `  "nextSteps": ["clear action steps in ${lang}, most urgent first"],\n` +
        `  "warnings": ["anything risky or easy to miss, in ${lang}; empty array if none"]\n` +
        `}\n\nDOCUMENT:\n"""\n${documentText.slice(0, 12000)}\n"""`,
    },
  ];
}

export function buildFollowUpMessages(documentText, langCode, history, question) {
  const lang = languageName(langCode);
  const convo = history
    .map((h) => `${h.role === "user" ? "Reader" : "Assistant"}: ${h.text}`)
    .join("\n");
  return [
    {
      role: "system",
      content:
        `Answer questions about one official document, in simple ${lang}. STRICT GROUNDING: answer only from the document. ` +
        `If the document does not say, clearly say it is not mentioned in the document — never guess amounts, dates or consequences. ` +
        `Keep answers to 2-4 short sentences.`,
    },
    {
      role: "user",
      content:
        `DOCUMENT:\n"""\n${documentText.slice(0, 12000)}\n"""\n\n` +
        (convo ? `Conversation so far:\n${convo}\n\n` : "") +
        `Reader's question: ${question}`,
    },
  ];
}

// Tolerant JSON extraction: models sometimes wrap JSON in fences or prose.
export function parseExplanation(raw) {
  if (!raw || typeof raw !== "string") return null;
  let text = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  let obj;
  try {
    obj = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const arr = (v) =>
    Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : [];
  const kf = obj.keyFacts && typeof obj.keyFacts === "object" ? obj.keyFacts : {};
  const out = {
    title: str(obj.title),
    summary: str(obj.summary),
    keyFacts: {
      from: str(kf.from),
      wants: str(kf.wants),
      amounts: arr(kf.amounts),
      dates: arr(kf.dates),
    },
    nextSteps: arr(obj.nextSteps),
    warnings: arr(obj.warnings),
  };
  if (!out.summary && !out.title) return null;
  return out;
}

// Cross-check: flag amounts/dates in the explanation that do not appear
// anywhere in the source document (possible hallucinations).
export function groundingCheck(explanation, documentText) {
  const doc = documentText.replace(/,/g, "");
  const suspicious = [];
  const numbersIn = (s) => (s.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) || []);
  for (const item of [...explanation.keyFacts.amounts, ...explanation.keyFacts.dates]) {
    for (const n of numbersIn(item)) {
      if (n.length >= 2 && !doc.includes(n)) suspicious.push(item);
    }
  }
  return [...new Set(suspicious)];
}

export const SAMPLE_DOCUMENT = `ANDHRA PRADESH SOUTHERN POWER DISTRIBUTION COMPANY LIMITED
Electricity Bill cum Notice — Service Connection No. 1234567890
Consumer: K. Subramanyam Yadav, Railway Kodur, Annamayya District — 516101

Bill for the month of November 2026. Units consumed: 214.
Energy charges: Rs. 1,068. Fixed charges: Rs. 75. Electricity duty: Rs. 42.
Previous balance: Rs. 0. Total amount payable: Rs. 1,185.

Last date for payment without late fee: 28 December 2026.
A late payment surcharge of 1.5% per month will be charged after the due date.
If payment is not received by 12 January 2027, the service connection is liable
for disconnection without further notice, and reconnection will attract a fee of Rs. 250.

Payment can be made at any MeeSeva centre, through the APSPDCL mobile app,
or at the sub-division office on working days between 10 AM and 5 PM.
For billing complaints, contact the Assistant Engineer (Operations) within 15 days
of the bill date with this bill and the meter reading photograph.`;
