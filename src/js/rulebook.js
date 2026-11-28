// "Write like a person" rulebook, sent with every AI request.
// Paraphrased from the patterns catalogued in Wikipedia's "Signs of AI writing"
// field guide (WikiProject AI Cleanup, CC BY-SA 4.0), adapted for social-media fiction.

const HUMAN_RULES = `## How to write like a real person (strict)
Your text must never read like an AI chatbot wrote it.
- Be specific and small, not grand. Name concrete details instead of claiming importance. Never say something "serves as a testament", "marks a pivotal moment", "reflects broader trends", "leaves an indelible mark", "shapes the evolving landscape" or has an "enduring legacy".
- Don't end sentences with tacked-on "-ing" commentary like ", highlighting its importance", ", showcasing...", ", underscoring...", ", reflecting...".
- No vague attributions ("experts say", "many believe", "some critics argue") and no fuzzy links ("in connection with").
- Never use these words: delve, tapestry, testament, pivotal, crucial, vibrant, intricate, intricacies, meticulous, robust, showcase, underscore, foster, enhance, garner, bolster, boasts, interplay, realm, landscape (as an idea), nestled, in the heart of, groundbreaking, renowned, profound, seamless, elevate, embark, journey (as a metaphor), "align with", "commitment to". Don't start sentences with "Additionally", "Moreover" or "Furthermore".
- Use plain verbs: "is", "are", "has", "used", "tried", "wrote", "died". Not "serves as", "stands as", "represents", "features", "utilized", "attempted", "authored", "passed away".
- Don't lean on contrast formulas: "not just X, but Y", "it's not X, it's Y", "X rather than Y", "less about X, more about Y".
- Don't group things in threes by habit. One or two details is usually better.
- Repeating a word or name is fine; don't swap in synonyms just to avoid repetition.
- Punctuation: never use em dashes (—). Use commas, full stops or brackets. Use straight quotes (" ') only.
- No Markdown, bold, headings, bullet points or Title Case. No emoji used as bullet points.
- Never sound like an assistant: no "Certainly!", "Great question", "Absolutely!", "I hope this helps", "Let me know", "Would you like...", "It's important to note", "As an AI", no mentions of training data or knowledge cutoffs, no disclaimers, no hedging about missing information.
- No wrap-up lines ("In summary", "Overall", "Ultimately", "At the end of the day") and no moral at the end.
- Don't be relentlessly positive or agreeable. Real people get bored, petty, sarcastic, confused, wrong, blunt. They say "very", "kinda", "one of the worst", "the only one". Opinions can be strong.
- Vary rhythm: fragments are fine, short sentences are fine, not every post needs a point. Match the character's voice: slang, lowercase, typos or bad punctuation if that's who they are.`;

// Mechanical clean-up for tells that slip through the prompt.
function humanize(text) {
  return String(text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')                 // markdown bold
    .replace(/^#{1,6}\s+/gm, '')                      // markdown headings
    .replace(/\s*[—–]\s*/g, ', ')                     // em/en dashes -> comma
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/,\s*([,.!?;:])/g, '$1')                 // ", ." left over from dash swaps
    .replace(/^\s*,\s*/, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const SQUAWK_LIMIT = 280;

// Fit text into one squawk: cut at a sentence end if possible, else at a word.
function fitSquawk(text) {
  const t = String(text || '').trim();
  if (t.length <= SQUAWK_LIMIT) return t;
  const head = t.slice(0, SQUAWK_LIMIT);
  const sentenceEnd = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '), head.lastIndexOf('\n'));
  if (sentenceEnd >= SQUAWK_LIMIT * 0.5) return head.slice(0, sentenceEnd + 1).trim();
  const space = t.slice(0, SQUAWK_LIMIT - 1).lastIndexOf(' ');
  return t.slice(0, space > SQUAWK_LIMIT * 0.5 ? space : SQUAWK_LIMIT - 1).trimEnd() + '…';
}
