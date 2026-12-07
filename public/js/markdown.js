// Lightweight Safe Markdown Renderer with Code Copy Buttons

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderMarkdown(md) {
  if (!md) return "";
  const codeBlocks = [];

  let text = md.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const safeLang = escapeHtml(lang || "code");
    const safeCode = escapeHtml(code.trimEnd());
    codeBlocks.push(
      `<div class="code-block-wrap"><div class="code-block-head"><span>${safeLang}</span><button type="button" class="copy-code-btn">Copy</button></div><pre><code>${safeCode}</code></pre></div>`
    );
    return `@@CODE_BLOCK_${idx}@@`;
  });

  text = escapeHtml(text);

  // Inline code
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
  // Bold & Italic
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  // Headings
  text = text.replace(/^### (.+)$/gm, "<h4>$1</h4>");
  text = text.replace(/^## (.+)$/gm, "<h3>$1</h3>");
  // Bullet lists
  text = text.replace(/^- (.+)$/gm, "<li>$1</li>");
  text = text.replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`);

  // Paragraphs
  const parts = text.split(/\n{2,}/).map((block) => {
    if (block.startsWith("<h") || block.startsWith("<ul") || block.includes("@@CODE_BLOCK_")) {
      return block;
    }
    return `<p>${block.replace(/\n/g, "<br/>")}</p>`;
  });

  let html = parts.join("");
  codeBlocks.forEach((block, idx) => {
    html = html.replace(`@@CODE_BLOCK_${idx}@@`, block);
  });
  return html;
}
