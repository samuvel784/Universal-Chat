const blockedWords: string[] = [
  'fuck', 'shit', 'ass', 'bitch', 'damn', 'crap', 'dick', 'bastard',
  'piss', 'slut', 'whore', 'cock', 'cunt', 'douche', 'fag', 'motherfucker',
  'nigger', 'nigga', 'porn', 'porno', 'sex', 'xxx',
];

export function filterProfanity(text: string): string {
  let result = text;
  for (const word of blockedWords) {
    const regex = new RegExp(`\\b${word}\\b`, 'gi');
    result = result.replace(regex, (match) => '*'.repeat(match.length));
  }
  return result;
}


