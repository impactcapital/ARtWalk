// Run: node --experimental-strip-types --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { cleanSource, normalizeLink, parseApplication } from "../src/lib/apply/validate.ts";

const good = {
  kind: "artist", name: " Ana ", email: "ana@example.org", links: ["@ana.art"], workDescription: "A mural",
  rightsConfirmed: true, contactOk: true,
};
const errs = (patch) => {
  const r = parseApplication({ ...good, ...patch });
  return r.ok ? {} : r.errors;
};

test("accepts a minimal application and normalizes it", () => {
  const r = parseApplication(good);
  assert.ok(r.ok);
  assert.equal(r.value.name, "Ana");
  assert.deepEqual(r.value.links, ["https://instagram.com/ana.art"]);
  assert.equal(r.value.registryOptIn, false);
});
test("required fields and consent", () => {
  assert.deepEqual(Object.keys(errs({ name: "", email: "", workDescription: " " })).sort(), ["email", "name", "workDescription"]);
  assert.equal(errs({ rightsConfirmed: false }).rightsConfirmed, "consent");
  assert.equal(errs({ contactOk: "true" }).contactOk, "consent");
});
test("needs a link or an image", () => {
  assert.equal(errs({ links: [] }).links, "need_work_link");
  const path = "pending/11111111-2222-3333-4444-555555555555/0.jpg";
  assert.ok(parseApplication({ ...good, links: [], imagePaths: [path] }).ok);
});
test("rejects image paths outside the upload area", () => {
  assert.equal(errs({ imagePaths: ["../secrets/x.jpg"] }).imagePaths, "invalid");
  assert.equal(errs({ imagePaths: ["pending/x/0.svg"] }).imagePaths, "invalid");
});
test("links: dangerous schemes are refused", () => {
  assert.equal(normalizeLink("javascript:alert(1)"), null);
  assert.equal(normalizeLink("data://text/html,x"), null);
  assert.equal(normalizeLink("instagram.com/ana"), "https://instagram.com/ana");
  assert.equal(normalizeLink("nonsense"), null);
});
test("unknown option ids are refused", () => {
  assert.equal(errs({ causes: ["hacking"] }).causes, "invalid");
  assert.equal(errs({ mediums: "painting" }).mediums, "invalid");
});
test("source tags are sanitized", () => {
  assert.equal(cleanSource("Poster-Wynwood"), "poster-wynwood");
  assert.equal(cleanSource("x&y=<script>"), null);
});
test("survives junk input", () => {
  for (const junk of [null, 5, "x", [], { links: "a", affiliations: [null, 3] }]) assert.equal(parseApplication(junk).ok, false);
});
