import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import RichText from "@/components/RichText";
import { preserveIndentation } from "@/lib/richtext/indent";

const NBSP = "\u00a0";

describe("preserveIndentation", () => {
  it("keeps leading spaces on continuation lines typed without a fence", () => {
    const out = preserveIndentation("What prints?\nfor i in range(3):\n    print(i)\n        done()");
    expect(out).toBe(
      `What prints?\nfor i in range(3):\n${NBSP.repeat(4)}print(i)\n${NBSP.repeat(8)}done()`
    );
  });

  it("converts a tab to four spaces", () => {
    expect(preserveIndentation("if x:\n\treturn 1")).toBe(`if x:\n${NBSP.repeat(4)}return 1`);
  });

  it("does not touch fenced code blocks", () => {
    const text = "Code:\n```\nif x:\n    return 1\n```";
    expect(preserveIndentation(text)).toBe(text);
  });

  it("does not touch nested list items", () => {
    const text = "- parent\n  - child";
    expect(preserveIndentation(text)).toBe(text);
  });

  it("does not touch a line that follows a blank line (real indented code block)", () => {
    const text = "Intro\n\n    indented block";
    expect(preserveIndentation(text)).toBe(text);
  });

  it("leaves text without indentation unchanged", () => {
    const text = "Plain question?\nSecond line.";
    expect(preserveIndentation(text)).toBe(text);
  });
});

describe("RichText — indentation end to end", () => {
  it("renders unfenced indented code with its indentation intact", () => {
    const html = renderToStaticMarkup(
      RichText({ text: "Output?\nfor i in range(3):\n    print(i)" })
    );
    expect(html).toContain(`${NBSP.repeat(4)}print(i)`);
  });

  it("still renders nested lists as nested lists", () => {
    const html = renderToStaticMarkup(RichText({ text: "- parent\n  - child" }));
    expect((html.match(/<ul>/g) ?? []).length).toBe(2);
  });
});
