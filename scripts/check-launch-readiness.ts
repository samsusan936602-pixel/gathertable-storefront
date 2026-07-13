import { launchConfig } from "../src/config/launch";
import { validateLaunchReadiness } from "../src/lib/launch-readiness";
const issues=validateLaunchReadiness(launchConfig);
if(issues.length){console.error("Launch readiness check failed:");for(const issue of issues)console.error(`- ${issue.field}: ${issue.message}`);process.exitCode=1}else console.log("Launch readiness check passed.");
