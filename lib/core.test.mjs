import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildExplainMessages,
  buildFollowUpMessages,
  parseExplanation,
  groundingCheck,
  SAMPLE_DOCUMENT,
} from "./core.mjs";

test("explain prompt carries grounding rule and document", () => {
  const msgs = buildExplainMessages(SAMPLE_DOCUMENT, "te");
  assert.match(msgs[0].content, /Never invent/);
  assert.match(msgs[1].content, /Telugu/);
  assert.match(msgs[1].content, /1,185/);
});

test("follow-up prompt forbids guessing", () => {
  const msgs = buildFollowUpMessages(SAMPLE_DOCUMENT, "hi", [], "Late fee?");
  assert.match(msgs[0].content, /not mentioned/);
  assert.match(msgs[1].content, /Late fee\?/);
});

test("parseExplanation handles fenced JSON", () => {
  const raw = "```json\n{\"title\":\"Bill\",\"summary\":\"Pay it.\",\"keyFacts\":{\"from\":\"APSPDCL\",\"wants\":\"Payment\",\"amounts\":[\"₹1,185\"],\"dates\":[\"28 Dec 2026\"]},\"nextSteps\":[\"Pay\"],\"warnings\":[]}\n```";
  const out = parseExplanation(raw);
  assert.equal(out.title, "Bill");
  assert.deepEqual(out.keyFacts.amounts, ["₹1,185"]);
});

test("parseExplanation rejects garbage", () => {
  assert.equal(parseExplanation("no json here"), null);
  assert.equal(parseExplanation(""), null);
  assert.equal(parseExplanation(null), null);
});

test("groundingCheck flags invented numbers, passes real ones", () => {
  const good = { keyFacts: { amounts: ["₹1,185 — total"], dates: ["28 December 2026"] } };
  assert.deepEqual(groundingCheck(good, SAMPLE_DOCUMENT), []);
  const bad = { keyFacts: { amounts: ["₹9,999 — invented"], dates: [] } };
  assert.equal(groundingCheck(bad, SAMPLE_DOCUMENT).length, 1);
});
