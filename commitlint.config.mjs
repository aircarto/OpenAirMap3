/**
 * Validation des messages de commit (hook `.husky/commit-msg`).
 *
 * Format : `<emoji> <type>(<scope>): <résumé>` — voir
 * `.claude/rules/tickets-et-commits.mdc`. Les messages alimentent le
 * CHANGELOG (git-cliff) et le calcul de version : toute évolution des types
 * ou scopes doit être répercutée dans la règle.
 */

/** Emoji attendu(s) pour chaque type. */
const EMOJI_BY_TYPE = {
  feat: ["✨"],
  fix: ["🐛"],
  perf: ["⚡"],
  refactor: ["♻️", "♻"],
  style: ["💄"],
  docs: ["📝"],
  test: ["✅"],
  build: ["🔧"],
  ci: ["🔧"],
  chore: ["🔧", "🔖"],
  revert: ["⏪"],
};

const SCOPES = [
  "atmomicro",
  "mobileair",
  "signalair",
  "nebuleair",
  "purpleair",
  "sensorcommunity",
  "carte",
  "charts",
  "panels",
  "rail",
  "campagnes",
  "comparaison",
  "historique",
  "auth",
  "i18n",
  "export",
  "geocoding",
  "tour",
  "a11y",
  "perf",
  "deps",
  "ci",
  "release",
  "whatsnew",
];

/** Mentions d'IA refusées (trailers d'attribution, signatures d'outils). */
const AI_MENTION_PATTERNS = [
  /co-authored-by:.*(claude|cursor|copilot|chatgpt|openai|anthropic|gemini|codeium|windsurf)/i,
  /generated (with|by) .*(claude|cursor|copilot|chatgpt|ai\b)/i,
  /🤖 generated/i,
];

export default {
  extends: ["@commitlint/config-conventional"],
  parserPreset: {
    parserOpts: {
      // Emoji unicode obligatoire (les codes `:bug:` ne passent pas).
      headerPattern:
        /^(\p{Extended_Pictographic}️?) (\w+)(?:\(([\w-]+)\))?(!)?: (.+)$/u,
      breakingHeaderPattern:
        /^(\p{Extended_Pictographic}️?) (\w+)(?:\(([\w-]+)\))?(!): (.+)$/u,
      headerCorrespondence: ["emoji", "type", "scope", "breaking", "subject"],
      noteKeywords: ["BREAKING CHANGE", "BREAKING-CHANGE"],
    },
  },
  plugins: [
    {
      rules: {
        "emoji-type-match": (parsed) => {
          const { type, emoji } = parsed;
          if (!type || !emoji) return [true];
          const expected = EMOJI_BY_TYPE[type];
          if (!expected) return [true];
          return [
            expected.includes(emoji),
            `l'emoji « ${emoji} » ne correspond pas au type « ${type} » (attendu : ${expected[0]})`,
          ];
        },
        "no-ai-mention": (parsed) => {
          const raw = parsed.raw ?? "";
          const hit = AI_MENTION_PATTERNS.some((re) => re.test(raw));
          return [
            !hit,
            "pas de mention d'IA dans les commits (trailer Co-authored-by, « Generated with »…)",
          ];
        },
      },
    },
  ],
  rules: {
    "type-enum": [2, "always", Object.keys(EMOJI_BY_TYPE)],
    "type-empty": [2, "never"],
    "scope-enum": [2, "always", SCOPES],
    "scope-empty": [2, "never"],
    "subject-empty": [2, "never"],
    "subject-case": [0],
    "subject-full-stop": [2, "never", "."],
    "header-max-length": [2, "always", 100],
    "body-max-line-length": [0],
    "footer-max-line-length": [0],
    "emoji-type-match": [2, "always"],
    "no-ai-mention": [2, "always"],
  },
};
