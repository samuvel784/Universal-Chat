// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../../src/lib/markdown';

describe('renderMarkdown (message text only; no media is ever rendered)', () => {
  it('formats text and escapes HTML', () => {
    expect(renderMarkdown('**hi** <script>alert(1)</script>')).toBe('<strong>hi</strong> &lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('never produces image, video, audio or iframe elements, even from hostile input', () => {
    const html = renderMarkdown('![x](https://a/b.png) <img src=x onerror=alert(1)> <video src=x> <iframe src=x>');
    expect(html).not.toMatch(/<(img|video|audio|iframe|source|object|embed)/i);
  });

  it('links always reveal their real destination so a friendly label cannot hide a scam link', () => {
    const html = renderMarkdown('[https://mybank.com](https://evil.example/login)');
    expect(html).toContain('href="https://evil.example/login"');
    expect(html).toContain('(evil.example)');
    expect(html).toContain('rel="noopener noreferrer nofollow ugc"');
  });

  it('refuses javascript: and data: links and leaves them as plain text', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html;base64,AAAA', 'vbscript:x']) {
      const html = renderMarkdown(`[click](${bad})`);
      expect(html).not.toMatch(/<a /);
      expect(html).not.toMatch(/href=/);
    }
  });
});
