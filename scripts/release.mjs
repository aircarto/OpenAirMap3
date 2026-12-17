#!/usr/bin/env node
/**
 * Prépare une release : version semver, CHANGELOG.md, commit et tag locaux.
 *
 *   npm run release                 # version calculée depuis les commits
 *   npm run release -- --version 1.4.0
 *   npm run release -- --yes        # sans confirmation interactive
 *
 * Ne pousse rien : les commandes à lancer ensuite sont affichées.
 * Procédure complète : docs/CHANGELOG_ET_RELEASES.md
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

/** Premier tag : les commits antérieurs ne figurent pas dans le changelog. */
const BASELINE_TAG = "v3.0.0";
const RELEASE_BRANCH = "main";
const CHANGELOG = "CHANGELOG.md";
/** Entrées « Quoi de neuf » (partie utilisateurs) — tamponnées si le fichier existe. */
const WHATS_NEW_ENTRIES = "src/config/whatsNew/entries.json";

const args = process.argv.slice(2);
const forcedVersion = readOption("--version");
const assumeYes = args.includes("--yes");

function readOption(name) {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function run(cmd, cmdArgs, options = {}) {
  const output = execFileSync(cmd, cmdArgs, { encoding: "utf8", ...options });
  return (output ?? "").trim();
}

const git = (...gitArgs) => run("git", gitArgs);
const cliff = (...cliffArgs) =>
  run("npx", ["--no", "--", "git-cliff", ...cliffArgs], {
    stdio: ["ignore", "pipe", "ignore"],
  });

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

// 1. Vérifications ---------------------------------------------------------
const branch = git("rev-parse", "--abbrev-ref", "HEAD");
if (branch !== RELEASE_BRANCH) {
  fail(`La release se fait depuis « ${RELEASE_BRANCH} » (branche actuelle : « ${branch} »).`);
}

if (git("status", "--porcelain", "--untracked-files=no") !== "") {
  fail("Des modifications suivies ne sont pas commitées.");
}

git("fetch", "--quiet", "--tags", "origin", RELEASE_BRANCH);
if (git("rev-parse", "HEAD") !== git("rev-parse", `origin/${RELEASE_BRANCH}`)) {
  fail(`« ${RELEASE_BRANCH} » n'est pas synchronisée avec origin/${RELEASE_BRANCH} (pull ou push d'abord).`);
}

try {
  git("rev-parse", "--verify", "--quiet", `refs/tags/${BASELINE_TAG}`);
} catch {
  fail(`Tag de départ ${BASELINE_TAG} introuvable (git fetch --tags).`);
}

// 2. Version ---------------------------------------------------------------
const semver = /^v?\d+\.\d+\.\d+$/;
let tag;
if (forcedVersion) {
  if (!semver.test(forcedVersion)) fail(`Version invalide : ${forcedVersion}`);
  tag = forcedVersion.startsWith("v") ? forcedVersion : `v${forcedVersion}`;
} else {
  tag = cliff("--bumped-version");
}
const version = tag.slice(1);

const latestTag = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*");

const notes = cliff(`${latestTag}..HEAD`, "--tag", tag, "--strip", "all");
if (!notes.includes("### ")) {
  fail(`Aucun changement à publier depuis ${latestTag} (commits ignorés ou hors format).`);
}
if (git("tag", "--list", tag) !== "") fail(`Le tag ${tag} existe déjà.`);

// 3. Confirmation ----------------------------------------------------------
console.log(`\nRelease ${tag} (précédente : ${latestTag})\n`);
console.log(notes);
console.log("");

if (!assumeYes) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`Créer le commit et le tag ${tag} ? [o/N] `);
  rl.close();
  if (!/^(o|oui|y|yes)$/i.test(answer.trim())) fail("Release annulée.");
}

// 4. Fichiers --------------------------------------------------------------
cliff(`${BASELINE_TAG}..HEAD`, "--tag", tag, "--output", CHANGELOG);
run("npm", ["version", version, "--no-git-tag-version", "--allow-same-version"], {
  stdio: "ignore",
});

const filesToCommit = [CHANGELOG, "package.json", "package-lock.json"];

if (existsSync(WHATS_NEW_ENTRIES)) {
  const entries = JSON.parse(readFileSync(WHATS_NEW_ENTRIES, "utf8"));
  let stamped = 0;
  for (const entry of entries) {
    if (entry.version === null) {
      entry.version = version;
      stamped += 1;
    }
  }
  if (stamped > 0) {
    writeFileSync(WHATS_NEW_ENTRIES, `${JSON.stringify(entries, null, 2)}\n`);
    filesToCommit.push(WHATS_NEW_ENTRIES);
    console.log(`${stamped} entrée(s) « Quoi de neuf » rattachée(s) à ${version}.`);
  }
}

// 5. Commit et tag ---------------------------------------------------------
git("add", ...filesToCommit);
git("commit", "--quiet", "-m", `🔖 chore(release): ${tag}`);
git("tag", "-a", tag, "-m", tag);

console.log(`
✔ Release ${tag} prête en local (commit + tag).

Étapes suivantes :
  1. git push origin ${RELEASE_BRANCH} --follow-tags
  2. GitHub Release : https://github.com/aircarto/OpenAirMap3/releases/new?tag=${tag}
     notes à coller : npx git-cliff --latest --strip all
  3. Mise en prod : fusionner le tag ${tag} dans preprod (livraison auto), vérifier, puis preprod → prod.
     Fusions en local : voir docs/DEPLOIEMENT_NEXT.md, « Livrer une version ».

Annuler avant le push : git tag -d ${tag} && git reset --hard HEAD~1
`);
