import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const site = new URL("../site/", import.meta.url);
const pages = readdirSync(site).filter((name) => name.endsWith(".html"));

const hasViewport = (html) => /<meta\b[^>]*\bname=["']viewport["'][^>]*>/i.test(html);
const titleOf = (html) => html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "";

test("site/ has pages to check", () => {
  assert.ok(pages.includes("index.html"));
});

for (const page of pages) {
  const html = readFileSync(new URL(page, site), "utf8");

  test(`${page} has a viewport meta tag`, () => {
    assert.ok(hasViewport(html), `${page} has no viewport meta tag`);
  });

  test(`${page} title contains Code Monkey Arcade`, () => {
    const title = titleOf(html);
    assert.ok(title.includes("Code Monkey Arcade"), `${page} title is "${title}"`);
  });
}
