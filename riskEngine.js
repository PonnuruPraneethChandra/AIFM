// riskEngine.js
//
// This is a SKELETON stand-in for the "AI Risk-Scoring Engine" described in
// the source deck. It is a transparent, explainable, keyword + rubric based
// scorer — NOT a trained clinical NLP model, and NOT a diagnostic tool.
// It exists so the rest of the system (escalation, dashboards, alerts) has
// something real to run against. Swap `scoreFreeText` for a real model
// later without touching any route code.
//
// Every score returns a short human-readable `rationale` array, mirroring
// the "Explainability Layer (SHAP/LIME)" concept from the deck: every
// high-risk flag should be reviewable by a human, not a black box.

const NEGATIVE_WORDS = [
  'overwhelmed', 'exhausted', 'hopeless', 'worthless', 'anxious', 'anxiety',
  'panic', 'dread', 'numb', 'empty', 'alone', 'isolated', 'crying', 'cry',
  'insomnia', "can't sleep", 'cant sleep', 'not sleeping', 'burnt out',
  'burned out', 'stressed', 'stress', 'sad', 'depressed', 'depression',
  'tired', 'hate', 'angry', 'scared', 'afraid', 'failure', 'worried', 'worry',
];

const POSITIVE_WORDS = [
  'good', 'great', 'happy', 'calm', 'relaxed', 'grateful', 'excited',
  'proud', 'rested', 'better', 'hopeful', 'energized', 'fine', 'okay',
  'productive', 'supported', 'confident',
];

// Crisis phrases trigger an immediate high-risk classification and route
// straight to a human, matching the "AI flags, humans decide" rule in the
// deck. This list intentionally stays short and pattern-level, not a
// research corpus — the goal is a same-day human safety check, not
// linguistic completeness.
const CRISIS_PHRASES = [
  'want to die', 'wish i was dead', "don't want to be here", 'end it all',
  'end my life', 'kill myself', 'suicide', 'suicidal', 'self harm',
  'self-harm', 'hurt myself', 'no reason to live', 'better off without me',
];

function scoreFreeText(text) {
  const rationale = [];
  if (!text || !text.trim()) {
    return { sentiment: 0, crisisFlag: false, rationale: ['No free-text note provided.'] };
  }
  const lower = text.toLowerCase();

  const crisisFlag = CRISIS_PHRASES.some((p) => lower.includes(p));
  if (crisisFlag) rationale.push('Crisis-related language detected in free-text note.');

  let hits = 0;
  let neg = 0;
  let pos = 0;
  for (const w of NEGATIVE_WORDS) {
    if (lower.includes(w)) { neg += 1; hits += 1; }
  }
  for (const w of POSITIVE_WORDS) {
    if (lower.includes(w)) { pos += 1; hits += 1; }
  }

  let sentiment = 0;
  if (hits > 0) {
    sentiment = (pos - neg) / hits; // -1..1
  }

  if (neg > 0) rationale.push(`${neg} distress-related term(s) found (e.g. tone of exhaustion/overwhelm).`);
  if (pos > 0) rationale.push(`${pos} positive-affect term(s) found.`);
  if (hits === 0) rationale.push('Neutral free-text note; no strong sentiment markers found.');

  return { sentiment, crisisFlag, rationale };
}

/**
 * Combine a PHQ-2 style structured score with a free-text sentiment pass
 * into a single 0..1 risk score and low/moderate/high tier.
 *
 * @param {number} phqInterest 0-3 ("little interest or pleasure")
 * @param {number} phqMood     0-3 ("feeling down, depressed, hopeless")
 * @param {number} moodScore   1-5 self-reported mood slider
 * @param {string} freeText    optional free-text note
 */
function scoreCheckin({ phqInterest, phqMood, moodScore, freeText }) {
  const phqSum = phqInterest + phqMood; // 0..6
  const phqNorm = phqSum / 6; // 0..1, higher = worse

  const moodNorm = (5 - moodScore) / 4; // 1..5 -> 1..0 worse-to-better inverted to 0..1 worse

  const { sentiment, crisisFlag, rationale } = scoreFreeText(freeText);
  const sentimentNorm = (1 - sentiment) / 2; // sentiment -1..1 -> 1..0 -> normalize to 0..1 worse

  // Weighted blend: structured screener carries the most weight, mirroring
  // "reusing validated clinical instruments" from the deck.
  let riskScore = phqNorm * 0.5 + moodNorm * 0.2 + sentimentNorm * 0.3;
  riskScore = Math.max(0, Math.min(1, riskScore));

  let riskLevel;
  if (crisisFlag || riskScore >= 0.66) riskLevel = 'high';
  else if (riskScore >= 0.34) riskLevel = 'moderate';
  else riskLevel = 'low';

  if (crisisFlag) riskScore = Math.max(riskScore, 0.85);

  const fullRationale = [
    `PHQ-2 style score: ${phqSum}/6.`,
    `Mood slider: ${moodScore}/5.`,
    ...rationale,
    `Combined risk score: ${(riskScore * 100).toFixed(0)}/100 -> ${riskLevel.toUpperCase()}.`,
  ];

  return { riskScore, riskLevel, crisisFlag, sentiment, rationale: fullRationale };
}

// Static micro-intervention content shown for low/moderate risk check-ins —
// the "Micro-Intervention Chatbot" bucket in the deck. Kept as fixed,
// clinician-approved copy rather than generated text, deliberately.
const MICRO_INTERVENTIONS = [
  {
    title: 'Box breathing',
    body: 'Breathe in for 4 counts, hold for 4, exhale for 4, hold for 4. Repeat 4 times.',
  },
  {
    title: 'Grounding: 5-4-3-2-1',
    body: 'Name 5 things you can see, 4 you can touch, 3 you can hear, 2 you can smell, 1 you can taste.',
  },
  {
    title: 'Short walk',
    body: 'Step away from your desk for 5 minutes. Movement and a change of scenery lower stress hormones.',
  },
  {
    title: 'Write it down',
    body: "Jot down one thing that's weighing on you and one thing, however small, that's going okay.",
  },
];

function pickMicroIntervention() {
  return MICRO_INTERVENTIONS[Math.floor(Math.random() * MICRO_INTERVENTIONS.length)];
}

module.exports = { scoreCheckin, pickMicroIntervention };
