// The English and French home pages are two files. This catches a change made to only one of them:
// a role, bullet, link or skill tag that was added, removed or moved.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const outline = async (file) => {
  const html = await readFile(new URL(`../../${file}`, import.meta.url), "utf8");
  const body = html.slice(html.indexOf("<body>"));
  return [...body.matchAll(/<([a-z]\w*)([^>]*)>/g)].map(([, tag, attrs]) => {
    if (attrs.includes("lang-switch")) return "language switch";
    const get = (name) => attrs.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? "";
    const link = (get("href") || get("src")).replace(/^\/(?=assets|script)/, "").replace(/\?.*/, "");
    return [tag, get("class"), get("id"), link].filter(Boolean).join(" ");
  });
};

test("the French home page has the same structure as the English one", async () => {
  assert.deepEqual(await outline("fr/index.html"), await outline("index.html"));
});
