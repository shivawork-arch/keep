import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Markdown } from "./markdown.ts";

test("the health report's count table is drawn as a table", () => {
  const html = renderToStaticMarkup(createElement(Markdown, { text: "| | Count |\n|---|---|\n| Active decisions | 12 |" }));
  assert.match(html, /<td>Active decisions<\/td>/);
  assert.ok(!html.includes("|"));
});
