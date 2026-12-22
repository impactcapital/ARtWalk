// Run: node --experimental-strip-types --test tests/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { NODES, choicesFor, choose, newRun } from "../src/lib/neon/story.ts";

test("every possible path reaches an ending, and every page and ending can be found", () => {
  const seen = new Set(), endings = new Set();
  let paths = 0, longest = 0;
  const walk = (run, depth) => {
    seen.add(run.node);
    assert.ok(depth < 15, "story loops");
    if (NODES[run.node].ending) { endings.add(run.node); paths++; longest = Math.max(longest, depth); return; }
    const choices = choicesFor(run);
    assert.ok(choices.length > 0, `dead end at ${run.node}`);
    for (const c of choices) walk(choose(run, c), depth + 1);
  };
  walk(newRun(), 0);
  assert.deepEqual([...seen].sort(), Object.keys(NODES).sort());
  assert.equal(endings.size, 4);
  console.log(`paths=${paths} longest=${longest}`);
});
test("an ending stays locked until earned", () => {
  const run = { node: "tower", traits: { color: 0, memory: 2, tide: 0 }, visited: ["ocho", "circle"] };
  assert.deepEqual(choicesFor(run).map((c) => c.to), ["end_memory", "end_vice"]);
});
