import { createElement } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** KEEP's reports are GitHub Markdown, which adds tables to the basic kind. */
export function Markdown({ text }: { text: string }) {
  return createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, text);
}
