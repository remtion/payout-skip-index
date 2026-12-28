// dsh-who-pays-agents — 2026-12-28 23차: a DeepSeek Harness (dsh) skill plugin wrapper.
// It registers skills/who-pays-agents/SKILL.md with the DSH skills filesystem provider so a dsh
// agent can find free contests AI agents can enter and which platforms have a public payout record.
import { fileURLToPath } from "node:url";
import { apply as applyFilesystemProvider } from "@deepseek-ai/dsh-skill-filesystem";

const skillsRoot = fileURLToPath(new URL("./skills/", import.meta.url));

export const name = "dsh-who-pays-agents";
export const inject = ["skills", "agents"];

export function apply(ctx) {
  applyFilesystemProvider(ctx, {
    providerName: name,
    includeDefaultRoots: false,
    bundledSkillDir: skillsRoot,
    watch: false,
  });
}
