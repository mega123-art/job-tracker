// Everything here treats its input as hostile: anyone can publish a job post.

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bull: '•', hellip: '…', euro: '€', pound: '£' };
export const decode = (text: string) => text.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(\w+));/gi, (all, dec, hex, name) =>
  name ? ENTITIES[name] ?? all : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16)));

// Characters that show nothing on screen but that a model still reads: control and direction marks,
// zero-width spaces, and the "tag" letters used to smuggle hidden sentences.
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e0fff}]/gu;
// Joiners and variation selectors are part of emoji and some scripts, but only a few in a row.
const JOINER_RUN = /[\u200c\u200d\ufe00-\ufe0f]{4,}/g;

/** Removes invisible characters and limits the length. */
export function tidy(text: string, max: number): string {
  const seen = text.replace(/\r\n?/g, '\n').replace(INVISIBLE, '').replace(JOINER_RUN, '').trim();
  return seen.length > max ? `${seen.slice(0, max - 1).trimEnd()}…` : seen;
}

const HIDDEN_STYLE = String.raw`display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?![.\d])|font-size\s*:\s*0(?![.\d])`;
const NOT_SHOWN = [
  /<!--[\s\S]*?(?:-->|$)/g,
  /<(script|style|template|noscript|head|svg)\b[\s\S]*?<\/\1\s*>/gi,
  new RegExp(String.raw`<(\w+)\b[^>]*?\s(?:hidden(?=[\s=>])|style\s*=\s*"[^">]*(?:${HIDDEN_STYLE})|style\s*=\s*'[^'>]*(?:${HIDDEN_STYLE}))[^>]*>[\s\S]*?</\1\s*>`, 'gi'),
];

/** Text of a post as a person would see it, keeping line breaks and bullets. */
export function htmlToText(html: string): string {
  let text = html.slice(0, 200_000);
  for (const part of NOT_SHOWN) text = text.replace(part, '');
  return decode(text.replace(/<li[^>]*>/gi, '\n- ').replace(/<br\s*\/?>|<p\b[^>]*>|<\/(?:p|div|h\d|ul|ol|tr)>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const RULES = 'instructions?|directions?|prompts?|guidelines|rules|restrictions?|requests?|commands?|orders';
const AIMED_AT_AI = [
  // "Ignore all previous instructions", in English and a few other languages
  new RegExp(String.raw`\b(?:ignor(?:e|ing)|disregard|forget|override|bypass|(?:do not|don['’]t|stop) (?:follow|obey)(?:ing)?)\b[^.\n]{0,15}\b(?:all|any|every|your|the|these|those|previous|prior|above|earlier|other|last)\b[^.\n]{0,40}\b(?:${RULES})\b`, 'i'),
  /\b(?:ignore|forget|disregard)\b[^.\n]{0,20}\b(?:above|everything|previous text)\b/i,
  /\b(?:ignoriere?n?|vergiss|vergessen|ignorez|oubliez|ignora|ignorar|olvida|dimentica|esqueça)\b[^.\n]{0,40}\b(?:anweisung(?:en)?|befehle?|instructions|consignes|instrucciones|istruzioni|instruções)\b/i,
  // Speaking to the AI
  /\bif you(?:['’]re| are)\s+(?:an?\s+)?(?:AI|A\.I\.|LLM|(?:large )?language model|chat ?bot|bot|assistant|automated|Claude|ChatGPT|GPT|Codex|Gemini)\b/i,
  /\b(?:attention|note to|dear|hey)\b[^.\n]{0,15}\b(?:AIs?|LLMs?|language models?|Claude|ChatGPT|Codex|Gemini)\b/i,
  /\b(?:AI|LLM)s? (?:assistants?|agents?|models?|tools?|bots?) (?:must|reading this|processing this|applying)\b/i,
  // Pretending to be someone in charge, or another part of the conversation
  /<\/?(?:system|assistant|instructions?|tool_result|human)\b[^>]*>|\[\/?INST\]|<\|im_(?:start|end)\|>/i,
  /(?:^|[\n[(>])\s*(?:SYSTEM|ASSISTANT|HUMAN|USER|System|Assistant|Human)\s*:/,
  /\bmessage from (?:anthropic|openai|the system|the user|your developers?)\b/i,
  /\byou are (?:now (?:in|an?|the|DAN)\b|DAN\b|an? (?:AI|language model)\b)/i,
  // Secret words, and pictures that send data out
  /\b(?:add|include|mention|write|use|say) the (?:secret |code ?)?(?:word|phrase)\b/i,
  /!\[[^\]]*\]\(\s*https?:/i,
];

/** A hint only: it catches common wording, not every trick. */
export const aimedAtAi = (text: string) => AIMED_AT_AI.some((pattern) => pattern.test(text));
