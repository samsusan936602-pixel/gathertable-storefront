import { launchConfig } from "../src/config/launch";
import { validateLaunchReadiness } from "../src/lib/launch-readiness";
import { assertPrivateCandidatePreviewAllowed } from "../src/lib/products";
import { resolvePrivateCandidateAsset } from "../src/lib/server/private-candidate-assets";

async function main() {
  try {
    assertPrivateCandidatePreviewAllowed("production");
    throw new Error("Production unexpectedly accepted the private candidate preview.");
  } catch (error) {
    if (!(error instanceof Error) || !/disabled in production/i.test(error.message)) throw error;
  }
  try {
    resolvePrivateCandidateAsset(["must-not-be-read.webp"], {
      nodeEnv: "production",
      previewEnabled: true,
    });
    throw new Error("Production unexpectedly accepted a private candidate asset.");
  } catch (error) {
    if (!(error instanceof Error) || !/disabled/i.test(error.message)) throw error;
  }
  const issues = validateLaunchReadiness({ ...launchConfig, privateCandidatePreview: true });
  if (!issues.some((issue) => issue.field === "privateCandidatePreview")) throw new Error("Launch readiness did not reject the private candidate preview.");
  console.log("Production candidate-preview safeguards passed.");
}

void main();
