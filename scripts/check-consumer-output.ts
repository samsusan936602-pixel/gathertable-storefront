import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { load } from "cheerio";
import { launchConfig } from "../src/config/launch";

export type ConsumerOutputFinding = { file: string; match: string };
export type MerchantCapabilityContext = { shipping: boolean; returns: boolean; payment: boolean; inventory: boolean };

const protectedTerms = /Dungeons(?:\s*and\s*|\s*(?:&amp;|&)\s*)Dragons|D\s*(?:&amp;|&)\s*D|DnD|Pokémon|Pokemon|Magic\s*:\s*The\s+Gathering|Warhammer|Cthulhu|temporary-source|dicegamedepot\.com|darkwoodgaming\.com/giu;
const internalCopyTerms = /\b(?:demo|demonstration|test|testing|placeholder|production)\b/giu;
const nonEnglishScriptTerms = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}\p{Script=Cyrillic}]/gu;
const claimPatterns: Record<keyof MerchantCapabilityContext, RegExp> = {
  shipping: /\bFree(?:\s+US)?\s+shipping\b|\bTracked delivery\b/giu,
  returns: /\b\d+-day returns\b/giu,
  payment: /\bSecure checkout\b/giu,
  inventory: /\bIn stock\b/giu,
};

async function outputFiles(root: string, directory = root): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map(async (entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return outputFiles(root, target);
    return entry.isFile() && /\.(?:html|js)$/i.test(entry.name) ? [target] : [];
  }));
  return files.flat();
}

export async function scanConsumerOutput(root: string, capabilities: MerchantCapabilityContext = { shipping: true, returns: true, payment: true, inventory: true }): Promise<ConsumerOutputFinding[]> {
  const findings: ConsumerOutputFinding[] = [];
  for (const file of await outputFiles(root)) {
    const content = await readFile(file, "utf8");
    for (const match of content.matchAll(protectedTerms)) {
      findings.push({ file: path.relative(root, file).split(path.sep).join("/"), match: match[0] });
    }
    if (path.extname(file).toLowerCase() === ".html") {
      const document = load(content);
      document("script, style, noscript, template").remove();
      for (const match of document.root().text().matchAll(internalCopyTerms)) {
        findings.push({ file: path.relative(root, file).split(path.sep).join("/"), match: match[0] });
      }
      for (const match of document.root().text().matchAll(nonEnglishScriptTerms)) {
        findings.push({ file: path.relative(root, file).split(path.sep).join("/"), match: match[0] });
      }
      const visibleText = document.root().text();
      for (const [capability, pattern] of Object.entries(claimPatterns) as Array<[keyof MerchantCapabilityContext, RegExp]>) {
        if (capabilities[capability]) continue;
        for (const match of visibleText.matchAll(pattern)) findings.push({ file: path.relative(root, file).split(path.sep).join("/"), match: match[0] });
      }
    }
  }
  return findings.sort((left, right) => left.file < right.file ? -1 : left.file > right.file ? 1 : left.match < right.match ? -1 : left.match > right.match ? 1 : 0);
}

async function main() {
  const root = process.argv[2];
  if (!root) throw new Error("Usage: check-consumer-output <root>");
  const findings = await scanConsumerOutput(root, {
    shipping: launchConfig.shipping.destinations.length > 0 && launchConfig.shipping.methods.length > 0,
    returns: Boolean(launchConfig.returns.windowDays && launchConfig.returns.acceptedCondition && launchConfig.returns.method),
    payment: launchConfig.commerce.checkoutAvailable && launchConfig.commerce.conventionalPaymentAvailable,
    inventory: false,
  });
  if (findings.length) {
    for (const finding of findings) console.error(`${finding.file}: ${finding.match}`);
    process.exitCode = 1;
  } else {
    console.log("Consumer output scan passed.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
