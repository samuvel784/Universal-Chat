// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MessageInput from '../../src/components/chat/MessageInput';

afterEach(() => { cleanup(); localStorage.clear(); });

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? sourceFiles(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

describe('text-only chat (media removed)', () => {
  it('the message composer offers text and emoji only: no file input, no attachment/voice/GIF/image controls', async () => {
    const { container } = render(<MessageInput onSendMessage={() => undefined} onTyping={() => undefined} />);
    expect(container.querySelector('input[type="file"]')).toBeNull();
    const labels = screen.getAllByRole('button').map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').toLowerCase());
    expect(labels.some((l) => /attach|upload|image|photo|gif|video|voice|audio|record|file|camera/.test(l))).toBe(false);
    expect(labels).toContain('add emoji');
    expect(labels).toContain('send message');
    expect(screen.getByRole('textbox', { name: 'Message' })).toBeTruthy();
  });

  it('sends text with Enter, and Shift+Enter adds a line', async () => {
    const onSend = vi.fn();
    render(<MessageInput onSendMessage={onSend} onTyping={() => undefined} />);
    const box = screen.getByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'hello{Shift>}{Enter}{/Shift}world');
    expect(onSend).not.toHaveBeenCalled();
    await userEvent.type(box, '{Enter}');
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend.mock.calls[0][0]).toBe('hello\nworld');
  });

  it('honours the “Press Enter to send” setting', async () => {
    localStorage.setItem('chat_settings', JSON.stringify({ enterToSend: false }));
    const onSend = vi.fn();
    render(<MessageInput onSendMessage={onSend} onTyping={() => undefined} />);
    const box = screen.getByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'hi{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    await userEvent.type(box, '{Control>}{Enter}{/Control}');
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('no source file in the app or the API contains upload/attachment/media-sharing code', () => {
    const banned = /multer|formidable|busboy|\.storage\.from\(|createSignedUrl|getUserMedia|MediaRecorder|type=["']file["']|FileReader|attachment_url|attachmentUrl|<video|<audio|upload/i;
    const offenders: string[] = [];
    for (const file of [...sourceFiles('src'), ...sourceFiles('api')]) {
      const text = readFileSync(file, 'utf8');
      const m = text.match(banned);
      if (m) offenders.push(`${file}: ${m[0]}`);
    }
    expect(offenders).toEqual([]);
  });

  it('the legacy media-capable dependency list is clean (no upload/recording packages)', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => /multer|busboy|formidable|react-dropzone|wavesurfer|recordrtc|ffmpeg|video\.js|react-player|giphy|tenor/.test(d))).toEqual([]);
  });

  it('no API route exists for uploads, attachments or media', () => {
    const routes = sourceFiles('server/routes').map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(routes).not.toMatch(/['"`]\/(upload|attachments?|media|files?)['"`/]/i);
  });
});
