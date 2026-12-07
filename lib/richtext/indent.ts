/**
 * Markdown strips leading whitespace from paragraph lines, so code typed
 * without a ``` fence loses its indentation. This converts the leading
 * whitespace of such lines to non-breaking spaces, which Markdown keeps and
 * CSS `white-space: pre-wrap` renders as typed.
 *
 * Left alone on purpose:
 *  - fenced code blocks (already preserved)
 *  - list items, so nested lists keep working
 *  - a line that follows a blank line (Markdown treats 4+ spaces there as a
 *    real indented code block, which already renders correctly)
 */
const NBSP = " ";
const LIST_ITEM = /^(?:[-*+]|\d+[.)])\s/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

export function preserveIndentation(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let fence: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const fenceMatch = FENCE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (fence === null) fence = marker;
      else if (fence === marker) fence = null;
      out.push(line);
      continue;
    }
    if (fence !== null) {
      out.push(line);
      continue;
    }

    const lead = /^[ \t]+/.exec(line)?.[0] ?? "";
    const previousIsBlank = i === 0 || lines[i - 1].trim() === "";
    const rest = line.slice(lead.length);

    if (lead && rest.length > 0 && !previousIsBlank && !LIST_ITEM.test(rest)) {
      out.push(lead.replace(/\t/g, "    ").replace(/ /g, NBSP) + rest);
    } else {
      out.push(line);
    }
  }

  return out.join("\n");
}
