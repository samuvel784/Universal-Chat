import DOMPurify from 'dompurify';

// DOMPurify drops `target` and `rel` while sanitising, so every surviving link is re-marked here.
// Links open in a new tab without sharing the opener, and are flagged as user-generated content.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.hasAttribute('href')) {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer nofollow ugc');
  }
});

function linkTarget(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' || url.protocol === 'mailto:' ? url.href : null;
  } catch {
    return null;
  }
}

function destinationLabel(href: string): string {
  const url = new URL(href);
  const label = url.protocol === 'mailto:' ? url.pathname : url.hostname;
  return label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderMarkdown(text: string): string {
  const html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/```(\w*)\n([\s\S]*?)```/g, '<pre><code>$2</code></pre>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/~~(.+?)~~/g, '<del>$1</del>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match: string, label: string, rawUrl: string) => {
      // Text was HTML-escaped above, so undo only the entities needed to parse the URL.
      const href = linkTarget(rawUrl.replace(/&amp;/g, '&'));
      if (!href) return `[${label}](${rawUrl})`; // unsupported scheme or malformed: show as plain text
      const safe = href.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      // The real destination is always shown so a friendly label cannot hide where a link goes (scam/phishing defence).
      return `<a href="${safe}" target="_blank" rel="noopener noreferrer nofollow ugc">${label}</a> <code>(${destinationLabel(href)})</code>`;
    })
    .replace(/\n/g, '<br/>');

  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['strong', 'em', 'del', 'code', 'pre', 'a', 'br'],
    ALLOWED_ATTR: ['href', 'target', 'rel'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):)/i,
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: [],
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'input'],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover'],
  });
}
