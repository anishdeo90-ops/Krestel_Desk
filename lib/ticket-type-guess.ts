// Guesses a new ticket's type from its words, the way each company's team labelled past emails.
// TRUEREVO: checked against its 144 Freshdesk tickets. Navin Group: built from the MIS sheet (Jun–Dec 2026).
// A rule only applies when the ticket's org has that type, so one list serves every org.
// ponytail: keyword rules; swap in the AI agent if accuracy stops being good enough.
const RULES: [type: string, words: RegExp][] = [
  // TRUEREVO (shop orders)
  ["Incorrect order received", /\b(wrong|incorrect|different) (item|product|colou?r|order|article)s?\b|\bincorrect order/i],
  ["Product Defects", /\b(defect|defective|damaged?|torn|tear|hole|stitch(ing)?|broken|faulty|quality issue|fad(ed|ing))/i],
  // Size problems are filed as returns/exchanges by the team, not as incorrect orders.
  ["Returns/Exchanges", /\b(return|exchange|refund|replace(ment)?|wrong size|size (issue|change|mismatch)|too (small|big|tight|loose)|oversize|undersize)/i],
  ["Shipping/Tracking Inquiry", /\b(where'?s my|where is my|not (yet )?(been )?(received|delivered)|haven'?t (yet )?received|order status|status of (my )?order|update on (my )?order|track(ing)?|awb|in transit|out for delivery|non.?delivery|pickup scheduled|deliver|courier|shipment|shipping|dispatch|delay)/i],
  ["Business/Partnership Inquiry", /\b(collaborat|partnership|sponsor|influencer|wholesale|bulk order|distribut|vendor|supplier|manufacturer|proposal|marketing services|website design|backlink)/i],
  ["Career Inquiry", /\b(job|career|intern(ship)?|vacanc|hiring|resume|cv|opening)\b/i],

  // Navin Group (staffing payroll). Newsletters first: they mention salary, hiring and the rest.
  ["General", /^(automatic reply|out of office)|unsubscribe|view (this|it|the) (email|message|content)|in your browser|newsletter|webinar|\bno-?reply@/i],
  ["F&F", /\b(f\s?(&|and|n)\s?f|fnf|ful+\s*(and|&|n)\s*fa?i?nal|final settle|handover|no[-\s]?claim|settlement report|resign|relieving|releaving|experience (letter|certificate)|last working day|separation|discontinu|exit)/i],
  ["Attendance", /\b(att[ea]nd[ae]n[cs]e|punch|miss[-\s]?punch|regulari[sz]|lop|absent|weekly off)/i],
  ["Mapping", /\b(approver|reporting manager|reporting|mapping|line manager)\b/i],
  ["Expense", /\b(expens|expanse|reimburs|ta\s?\/?\s?da|tada|claim|night stay|conveyance)/i],
  ["Statutory Compliance", /\b(invoice|po|purchase order|vikrix|kronos?|epfo?|pf|uan|esic?|wc policy|workmen|gst|lwf|compliance|checklist|clms|credit note|bill)\b/i],
  ["Insurance", /\b(insurance|mediclaim|medical (card|policy)|gmc|gpa)\b/i],
  ["Salary", /\b(sall?ary|salaray|wages?|payment advice|utr|pay ?slip|ctc|arrears?|deduction|increment|payment)/i],
  ["Software", /\b(log ?in|app|application|staffing ?go|staffingo|credentials?|password|otp|portal|error)\b/i],
  ["Onboarding", /\b(offer letter|appointment letter|on ?board|joining|joinee|bgv|background verification|cv|manpower|recruit|interview|candidate)/i],
  ["Leave", /\bleaves?\b/i],
  ["Other", /\bform\s?16\b/i],
];

/** Type name, or null when no rule fits (the agent picks one). `types` = the org's type names; omitted = all rules. */
export function guessType(subject: string | null, body: string | null, types?: string[]): string | null {
  const has = (t: string) => !types || types.includes(t);
  const rules = RULES.filter(([t]) => has(t));
  const full = `${subject ?? ""}\n${(body ?? "").slice(0, 1500)}`;
  // Subject first: bodies carry quoted trails that mention every topic.
  for (const text of [subject ?? "", full]) for (const [type, words] of rules) if (words.test(text)) return type;
  return has("Question") && /\?|\b(how|what|which|can i|do you|is there)\b/i.test(full) ? "Question" : null;
}
