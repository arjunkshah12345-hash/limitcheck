import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installAgentGuidance, installGlobalAgentGuidance } from "../src/install.mjs";

test("installs agent guidance without overwriting workspace files", () => {
  const workspace = mkdtempSync(join(tmpdir(), "limitcheck-"));
  try {
    const first = installAgentGuidance(workspace);
    assert.equal(first.filter((entry) => entry.status === "created").length, 6);
    assert.match(readFileSync(join(workspace, "AGENTS.md"), "utf8"), /lowest `remainingPercent`/);
    assert.match(readFileSync(join(workspace, ".cursor/rules/limitcheck.mdc"), "utf8"), /alwaysApply: true/);

    const customAgents = "# Existing workspace guidance\n";
    const agentsPath = join(workspace, "AGENTS.md");
    rmSync(agentsPath);
    writeFileSync(agentsPath, customAgents);
    const second = installAgentGuidance(workspace);
    assert.equal(readFileSync(agentsPath, "utf8").startsWith(customAgents), true);
    assert.equal(second.filter((entry) => entry.status === "exists").length, 5);
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("installs global guidance where agent homes are present", () => {
  const home = mkdtempSync(join(tmpdir(), "limitcheck-home-"));
  try {
    mkdirSync(join(home, ".codex"), { recursive: true });
    mkdirSync(join(home, ".cursor"), { recursive: true });
    const result = installGlobalAgentGuidance(home);
    assert.equal(result.some((entry) => entry.path === "~/.agents/skills/limitcheck/SKILL.md"), true);
    assert.equal(result.some((entry) => entry.path === "~/.codex/skills/limitcheck/SKILL.md"), true);
    assert.equal(result.some((entry) => entry.path === "~/.cursor/rules/limitcheck.mdc"), true);
    assert.match(readFileSync(join(home, ".codex/skills/limitcheck/SKILL.md"), "utf8"), /mcp__codex_app__get_usage_limits/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("adds managed guidance to legacy skills without discarding user content", () => {
  const home = mkdtempSync(join(tmpdir(), "limitcheck-legacy-home-"));
  const path = join(home, ".agents/skills/limitcheck/SKILL.md");
  try {
    mkdirSync(join(home, ".agents/skills/limitcheck"), { recursive: true });
    writeFileSync(path, "---\nname: limitcheck\n---\n\n# My extra rules\nKeep this text.\n");

    const first = installGlobalAgentGuidance(home);
    const installed = readFileSync(path, "utf8");
    assert.equal(first.find((entry) => entry.path === "~/.agents/skills/limitcheck/SKILL.md").status, "updated");
    assert.match(installed, /Keep this text\./);
    assert.match(installed, /mcp__codex_app__get_usage_limits/);
    assert.equal((installed.match(/<!-- limitcheck:skill-begin -->/g) ?? []).length, 1);

    const second = installGlobalAgentGuidance(home);
    assert.equal(second.find((entry) => entry.path === "~/.agents/skills/limitcheck/SKILL.md").status, "exists");
    assert.equal(readFileSync(path, "utf8"), installed);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("adopts an existing unmarked provider section instead of duplicating it", () => {
  const home = mkdtempSync(join(tmpdir(), "limitcheck-adopt-home-"));
  const path = join(home, ".agents/skills/limitcheck/SKILL.md");
  try {
    mkdirSync(join(home, ".agents/skills/limitcheck"), { recursive: true });
    const source = readFileSync(new URL("../skills/limitcheck/SKILL.md", import.meta.url), "utf8");
    const marker = "<!-- limitcheck:skill-begin -->";
    const start = source.indexOf(marker) + marker.length + 1;
    const end = source.indexOf("<!-- limitcheck:skill-end -->", start);
    const managed = source.slice(start, end).trim();
    writeFileSync(path, "---\nname: limitcheck\n---\n\n# My extra rules\nKeep this text.\n\n" + managed + "\n");

    const result = installGlobalAgentGuidance(home);
    const installed = readFileSync(path, "utf8");
    assert.equal(result.find((entry) => entry.path === "~/.agents/skills/limitcheck/SKILL.md").status, "updated");
    assert.equal((installed.match(/## Live Codex provider bridge/g) ?? []).length, 1);
    assert.equal((installed.match(/<!-- limitcheck:skill-begin -->/g) ?? []).length, 1);
    assert.match(installed, /Keep this text\./);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("refreshes only the managed skill block", () => {
  const home = mkdtempSync(join(tmpdir(), "limitcheck-refresh-home-"));
  const path = join(home, ".agents/skills/limitcheck/SKILL.md");
  try {
    mkdirSync(join(home, ".agents/skills/limitcheck"), { recursive: true });
    writeFileSync(
      path,
      "---\nname: limitcheck\n---\n\n# My extra rules\nKeep this text.\n\n<!-- limitcheck:skill-begin -->\nOld managed guidance.\n<!-- limitcheck:skill-end -->\n",
    );

    const result = installGlobalAgentGuidance(home);
    const installed = readFileSync(path, "utf8");
    assert.equal(result.find((entry) => entry.path === "~/.agents/skills/limitcheck/SKILL.md").status, "updated");
    assert.match(installed, /Keep this text\./);
    assert.doesNotMatch(installed, /Old managed guidance\./);
    assert.match(installed, /mcp__codex_app__get_usage_limits/);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
