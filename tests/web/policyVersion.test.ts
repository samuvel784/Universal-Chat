import { describe, expect, it } from 'vitest';
import { POLICY_DOCUMENTS, POLICY_VERSION } from '../../server/policy/versions';
import { DAILY_RESET_NOTICE, POLICIES, POLICY_CONTENT_VERSION, SAFETY_NOTICE } from '../../src/content/policies';

describe('policy content', () => {
  it('frontend content version matches the version the server enforces', () => {
    expect(POLICY_CONTENT_VERSION).toBe(POLICY_VERSION);
  });

  it('has exactly the five required documents, in the server’s order, with matching titles', () => {
    expect(POLICIES.map((p) => p.id)).toEqual(POLICY_DOCUMENTS.map((d) => d.id));
    expect(POLICIES.map((p) => p.title)).toEqual(POLICY_DOCUMENTS.map((d) => d.title));
    expect(POLICIES.map((p) => p.title)).toEqual(['Terms of Service', 'Privacy Policy', 'Daily Chat Deletion Policy', 'Community Guidelines', 'User Safety Guidelines']);
  });

  it('uses the exact notice wording required by the brief', () => {
    expect(DAILY_RESET_NOTICE).toBe('Your conversations are automatically cleared every day at 3:00 AM IST. Your friends and chat rooms remain available.');
    expect(SAFETY_NOTICE).toBe('Be careful when communicating with people you do not know. Other users may not be who they claim to be. Do not share passwords, OTPs, financial details or sensitive personal information. Avoid suspicious links and report inappropriate behaviour. Universal Chat Area cannot guarantee the identity, intentions or behaviour of other users.');
    const safety = POLICIES.find((p) => p.id === 'safety')!;
    expect(safety.sections.some((s) => s.paragraphs?.includes(SAFETY_NOTICE))).toBe(true);
  });

  it('daily deletion policy covers every required point', () => {
    const text = JSON.stringify(POLICIES.find((p) => p.id === 'daily-deletion')).toLowerCase();
    for (const phrase of ['next scheduled daily reset', '3:00 am', 'accounts', 'friendships', 'chat rooms', 'immediately after cleanup', 'permanent storage']) {
      expect(text, phrase).toContain(phrase.toLowerCase());
    }
  });

  it('privacy policy covers the required topics and avoids promising total erasure', () => {
    const text = JSON.stringify(POLICIES.find((p) => p.id === 'privacy')).toLowerCase();
    for (const phrase of ['what we collect', 'why we use it', 'how sign-in works', 'how messages are handled', 'how reports are handled', 'how support tickets are handled', 'how long we keep', 'delete your account', 'supabase', 'vercel', 'google', 'does not guarantee']) {
      expect(text, phrase).toContain(phrase);
    }
    // The only mention of erasing every copy is the disclaimer that it can't be guaranteed.
    expect(text).toContain('cannot guarantee that every copy everywhere is erased');
    expect(text).not.toMatch(/we (will|do) (permanently )?(erase|delete) (every|all) cop/);
    expect(text).not.toContain('permanently erased from all');
  });

  it('community guidelines prohibit every listed behaviour', () => {
    const text = JSON.stringify(POLICIES.find((p) => p.id === 'community-guidelines')).toLowerCase();
    for (const w of ['harassment', 'bullying', 'threat', 'spam', 'impersonation', 'scam', 'malicious', 'unwanted repeated contact', 'abusive']) expect(text, w).toContain(w);
  });

  it('describes a text-only service and never mentions media sharing as a feature', () => {
    const text = JSON.stringify(POLICIES).toLowerCase();
    expect(text).toContain('text only');
    expect(text).not.toMatch(/share (images|photos|videos|files|media)/);
  });
});
