import { execFile } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { scanConsumerOutput } from "../scripts/check-consumer-output";

const execFileAsync = promisify(execFile);
const fixtureRoots: string[] = [];

const protectedVariants = [
  { input: "D&D", match: "D&D" },
  { input: "D&amp;D", match: "D&amp;D" },
  { input: "D & D", match: "D & D" },
  { input: "D &amp; D", match: "D &amp; D" },
  { input: "DnD", match: "DnD" },
  { input: "Dungeons and Dragons", match: "Dungeons and Dragons" },
  { input: "Dungeons & Dragons", match: "Dungeons & Dragons" },
  { input: "Dungeons &amp; Dragons", match: "Dungeons &amp; Dragons" },
  { input: "Dungeons&Dragons", match: "Dungeons&Dragons" },
  { input: "Dungeons&amp;Dragons", match: "Dungeons&amp;Dragons" },
  { input: "Pokémon", match: "Pokémon" },
  { input: "Pokemon", match: "Pokemon" },
  { input: "Magic: The Gathering", match: "Magic: The Gathering" },
  { input: "Magic : The Gathering", match: "Magic : The Gathering" },
  { input: "Warhammer", match: "Warhammer" },
  { input: "dUnGeOnS AnD dRaGoNs", match: "dUnGeOnS AnD dRaGoNs" },
  { input: "Pokemon-themed", match: "Pokemon" },
  { input: "Pokémon-themed", match: "Pokémon" },
  { input: "Warhammer-style", match: "Warhammer" },
  { input: "DnD-compatible", match: "DnD" },
  { input: "Cthulhu", match: "Cthulhu" },
  { input: "cThUlHu-themed", match: "cThUlHu" },
  { input: "PokemonGo", match: "Pokemon" },
  { input: "PokémonGo", match: "Pokémon" },
  { input: "warhammers", match: "warhammer" },
  { input: "Cthulhus", match: "Cthulhu" },
  { input: "DnDTools", match: "DnD" },
  { input: "DungeonsAndDragons", match: "DungeonsAndDragons" },
] as const;

async function fixture(files: Record<string, string>) {
  const root = await mkdtemp(path.join(tmpdir(), "consumer-output-"));
  fixtureRoots.push(root);
  await Promise.all(Object.entries(files).map(async ([file, content]) => {
    const target = path.join(root, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content);
  }));
  return root;
}

describe("consumer output scan", () => {
  afterEach(async () => {
    await Promise.all(fixtureRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  it("finds named, encoded, and hyphenated protected franchises case-insensitively", async () => {
    const root = await fixture({ "index.html": protectedVariants.map(({ input }) => input).join(" | ") });

    expect(await scanConsumerOutput(root)).toEqual(
      protectedVariants
        .map(({ match }) => ({ file: "index.html", match }))
        .sort((left, right) => left.match < right.match ? -1 : left.match > right.match ? 1 : 0),
    );
  });

  it("finds source markers independently and sorts by file then match", async () => {
    const root = await fixture({
      "z.js": "darkwoodgaming.com temporary-source",
      "nested/a.html": "DICEGAMEDEPOT.COM",
    });

    expect(await scanConsumerOutput(root)).toEqual([
      { file: "nested/a.html", match: "DICEGAMEDEPOT.COM" },
      { file: "z.js", match: "darkwoodgaming.com" },
      { file: "z.js", match: "temporary-source" },
    ]);
  });

  it("only inspects html and js files and allows ordinary magic language", async () => {
    const root = await fixture({
      "safe.html": "A little magic, a magical gathering, and ordinary dice.",
      "ignored/data.json": "Pokemon temporary-source",
      "ignored/Magic.png": "Warhammer",
      "ignored/dnd.jpg": "dicegamedepot.com",
    });

    expect(await scanConsumerOutput(root)).toEqual([]);
  });

  it("finds standalone internal implementation language in rendered HTML", async () => {
    const root = await fixture({ "index.html": "Demo demonstration TEST testing placeholder production" });

    expect(await scanConsumerOutput(root)).toEqual(
      ["Demo", "TEST", "demonstration", "placeholder", "production", "testing"]
        .sort()
        .map((match) => ({ file: "index.html", match })),
    );
  });

  it("finds positive commerce promises when merchant capabilities are unconfigured", async () => {
    const root = await fixture({ "index.html": "Free US shipping $75+. Tracked delivery. 30-day returns. Secure checkout. In stock." });
    const findings = await scanConsumerOutput(root, { shipping: false, returns: false, payment: false, inventory: false });
    expect(findings.map((finding) => finding.match)).toEqual(expect.arrayContaining([
      "Free US shipping",
      "Tracked delivery",
      "30-day returns",
      "Secure checkout",
      "In stock",
    ]));
  });

  it("allows words that only contain an internal-term sequence", async () => {
    const root = await fixture({ "index.html": "contest testimonial protesting demography productive" });
    expect(await scanConsumerOutput(root)).toEqual([]);
  });

  it("does not treat dependency JavaScript identifiers as customer copy", async () => {
    const root = await fixture({ "framework.js": "function test(){ return 'production'; }" });
    expect(await scanConsumerOutput(root)).toEqual([]);
  });

  it("does not treat HTML attribute names as visible customer copy", async () => {
    const root = await fixture({ "index.html": '<input placeholder="Email address"><script>const production = true</script>' });
    expect(await scanConsumerOutput(root)).toEqual([]);
  });

  it("finds non-English scripts in visible customer copy", async () => {
    const root = await fixture({ "index.html": "English navigation <p>客户服务</p>" });
    expect(await scanConsumerOutput(root)).toEqual([
      { file: "index.html", match: "务" },
      { file: "index.html", match: "客" },
      { file: "index.html", match: "户" },
      { file: "index.html", match: "服" },
    ]);
  });

  it("prints the exact success message from the CLI", async () => {
    const root = await fixture({ "index.html": "Generic tabletop accessories." });
    const script = path.resolve("scripts/check-consumer-output.ts");

    const { stdout, stderr } = await execFileAsync(process.execPath, ["--import", "tsx", script, root]);

    expect(stderr).toBe("");
    expect(stdout).toBe("Consumer output scan passed.\n");
  }, 15_000);
});
