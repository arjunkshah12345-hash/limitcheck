---
name: limitcheck
description: Check remaining provider runway before long coding-agent work and plan around weekly or monthly rate limits.
---

# Limitcheck runway check

Use this before starting any task that may take more than one meaningful action. The goal is to protect the agent's remaining provider quota, especially the weekly or monthly window—not to make the human inspect a dashboard.

## Run the check

```bash
limitcheck status --json
```

If the workspace or harness exposes a provider payload in `LIMITCHECK_SNAPSHOT`, the command reads it automatically. Otherwise, use the provider adapter or native usage command already available to the harness and pipe its JSON into the command:

```bash
printf '%s' "$USAGE_JSON" | limitcheck status --json --provider codex
```

Never invent a limit value. If there is no usage source, report that the check is unavailable and continue only when the task is safe to start without quota information.

## Decide how much work to do

1. Read every `windows[]` entry in the JSON.
2. Treat `weekly`, `monthly`, `secondary`, and similarly long-lived windows as hard runway. Do not look only at the shortest window.
3. Use the lowest `remainingPercent` as the conservative runway for the task.
4. Above 25%: proceed, but checkpoint before a long multi-step operation.
5. Between 10% and 25%: reduce scope, split the work, and save a checkpoint.
6. At or below 10%: avoid starting a large task; finish a small safe step or wait for the relevant `resetAt`.
7. Keep the status summary short. Say which window is tight and when it resets; do not dump the full payload unless asked.

The command is intentionally shell-and-JSON only so the same behavior works in Codex, Claude Code, Cursor, OpenCode, CrocBot, and custom harnesses.

<!-- limitcheck:skill-begin -->
## Live Codex provider bridge

`limitcheck status --json` only parses a payload; it does not fetch Codex usage. Inspect the current tool inventory for the read-only provider tool documented in the Notion handoff (`mcp__codex_app__get_usage_limits`). Use it only if it is actually exposed in this session. Feed its fresh response to `limitcheck status --json --provider codex` and use the lowest remaining percentage across every returned window.

If the tool is absent, `No input` means usage is unknown. For a user-set numerical boundary, stop before long or quota-heavy work and ask for a fresh provider payload or an explicit waiver. Never use sample output, token counts, screenshots, or a stale `usage.json` as a live value. Save only sanitized provider, `checkedAt`, window names, used/remaining percentages, units, and reset times; do not persist credentials or raw account identifiers.
<!-- limitcheck:skill-end -->

