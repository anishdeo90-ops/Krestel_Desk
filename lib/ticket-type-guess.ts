// Guesses a new ticket's type from its words, the way TRUEREVO's agents labelled tickets in Freshdesk.
// Checked against the 144 imported tickets (see core.test.ts and the accuracy check in the scratchpad).
// ponytail: keyword rules; swap in the AI agent if accuracy stops being good enough.
const RULES: [type: string, words: RegExp][] = [
  ["Incorrect order received", /\b(wrong|incorrect|different) (item|product|colou?r|order|article)s?\b|\bincorrect order/i],
  ["Product Defects", /\b(defect|defective|damaged?|torn|tear|hole|stitch(ing)?|broken|faulty|quality issue|fad(ed|ing))/i],
  // Size problems are filed as returns/exchanges by the team, not as incorrect orders.
  ["Returns/Exchanges", /\b(return|exchange|refund|replace(ment)?|wrong size|size (issue|change|mismatch)|too (small|big|tight|loose)|oversize|undersize)/i],
  ["Shipping/Tracking Inquiry", /\b(where'?s my|where is my|not (yet )?(been )?(received|delivered)|haven'?t (yet )?received|order status|status of (my )?order|update on (my )?order|track(ing)?|awb|in transit|out for delivery|non.?delivery|pickup scheduled|deliver|courier|shipment|shipping|dispatch|delay)/i],
  ["Business/Partnership Inquiry", /\b(collaborat|partnership|sponsor|influencer|wholesale|bulk order|distribut|vendor|supplier|manufacturer|proposal|marketing services|website design|backlink)/i],
  ["Career Inquiry", /\b(job|career|intern(ship)?|vacanc|hiring|resume|cv|opening)\b/i],
];

/** Type name, or null when no rule fits (the agent picks one, as Freshdesk required). */
export function guessType(subject: string | null, body: string | null): string | null {
  const text = `${subject ?? ""}\n${(body ?? "").slice(0, 1500)}`;
  for (const [type, words] of RULES) if (words.test(text)) return type;
  return /\?|\b(how|what|which|can i|do you|is there)\b/i.test(text) ? "Question" : null;
}
