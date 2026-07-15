export const CANDIDATE_CATALOG_USER_AGENT =
  "GatherTable-CandidateCatalog/1.0 (research-only; respects robots.txt)";

export type AccessDecision = {
  allowed: boolean;
  reason:
    | "allowed-by-robots"
    | "disallowed-by-robots"
    | "robots-not-published"
    | "robots-unavailable";
  robotsUrl: string;
  robotsStatus?: number;
  error?: string;
};

export type AccessOptions = RequestTiming & {
  fetch?: typeof globalThis.fetch;
  userAgent?: string;
};

type RobotsRule = { allow: boolean; path: string };

function applicableRules(text: string, userAgent: string): RobotsRule[] {
  const groups: Array<{ agents: string[]; rules: RobotsRule[] }> = [];
  let group: { agents: string[]; rules: RobotsRule[] } | undefined;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const separator = line.indexOf(":");
    if (separator < 0) continue;
    const field = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (field === "user-agent") {
      if (!group || group.rules.length > 0) {
        group = { agents: [], rules: [] };
        groups.push(group);
      }
      group.agents.push(value.toLowerCase());
    } else if ((field === "allow" || field === "disallow") && group && value) {
      group.rules.push({ allow: field === "allow", path: value });
    }
  }

  const token = userAgent.split(/[\s/]/, 1)[0].toLowerCase();
  const specific = groups.filter(({ agents }) => agents.includes(token));
  const selected = specific.length > 0
    ? specific
    : groups.filter(({ agents }) => agents.includes("*"));
  return selected.flatMap(({ rules }) => rules);
}

function pathAllowed(path: string, rules: RobotsRule[]): boolean {
  const matching = rules.filter((rule) => {
    const anchored = rule.path.endsWith("$");
    const pattern = anchored ? rule.path.slice(0, -1) : rule.path;
    const expression = pattern
      .split("*")
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    return new RegExp(`^${expression}${anchored ? "$" : ""}`).test(path);
  });
  if (matching.length === 0) return true;
  const specificity = (rule: RobotsRule) => rule.path.replace(/[*$]/g, "").length;
  matching.sort((left, right) => specificity(right) - specificity(left) || Number(right.allow) - Number(left.allow));
  return matching[0].allow;
}

export async function checkSourceAccess(
  url: string,
  options: AccessOptions = {},
): Promise<AccessDecision> {
  const target = new URL(url);
  const robotsUrl = new URL("/robots.txt", target.origin).toString();
  const userAgent = options.userAgent ?? CANDIDATE_CATALOG_USER_AGENT;
  try {
    const result = await coordinateHostRequest(robotsUrl, options, () =>
      (options.fetch ?? globalThis.fetch)(robotsUrl, {
        headers: { "user-agent": userAgent },
      }));
    if (result.status === 404) {
      return { allowed: true, reason: "robots-not-published", robotsUrl, robotsStatus: 404 };
    }
    if (!result.ok) {
      return { allowed: false, reason: "robots-unavailable", robotsUrl, robotsStatus: result.status };
    }
    const rules = applicableRules(await result.text(), userAgent);
    const allowed = pathAllowed(`${target.pathname}${target.search}`, rules);
    return {
      allowed,
      reason: allowed ? "allowed-by-robots" : "disallowed-by-robots",
      robotsUrl,
      robotsStatus: result.status,
    };
  } catch (error) {
    return {
      allowed: false,
      reason: "robots-unavailable",
      robotsUrl,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
import { coordinateHostRequest, type RequestTiming } from "./request-coordinator";
