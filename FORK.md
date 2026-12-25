# Personal fork of Orca

This repository is a **personal fork** of [stablyai/orca](https://github.com/stablyai/orca),
maintained for self-use. It tracks upstream releases and carries a small set of
personal patches on top. The upstream project is MIT-licensed; see
[LICENSE](./LICENSE). Upstream's contribution guide
([.github/CONTRIBUTING.md](./.github/CONTRIBUTING.md)) is kept unchanged as the
reference for code conventions.

**Issues are disabled in this repository, and pull requests from the public
are not accepted.** Pull request creation is restricted to collaborators, and
collaborator pull requests are how this fork's own patches are proposed and
gated by the PR Checks workflow. Please report bugs and feature requests to
the [upstream repository](https://github.com/stablyai/orca) instead.

## Purpose

Upstream Orca assembles the bot system prompt from a fixed template. The
template includes sections for every platform feature (each connector's
procedures, platform how-tos, and so on), regardless of what an individual bot
is actually configured to use. For bots that use only a small part of the
platform, most of that fixed text is dead weight in every session.

This fork's main patch makes the prompt assembly connector-aware, so a bot only
receives the sections that match the connectors configured on that bot. A few
smaller personal changes ride along on the same patch branch and release
pipeline.

## Branch layout

| Branch         | Role                                                                                                       |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `main`         | Mirrors upstream `main`. Fast-forward only; no fork commits, no force-push.                                |
| `fork/patches` | The permanent patch branch. Based on the latest upstream release tag, plus the patch commits listed below. |

The repository's **default branch is `fork/patches`**, so the scheduled
workflow runs from it and the patch state is what visitors land on. `main`
still mirrors upstream exactly; it is just not the default branch.

Rules:

- Force-push is used **only** by CI, only on `fork/patches`, as part of the
  daily rebase onto a new upstream release. Humans push normally and never
  force-push by hand.
- `fork/patches` has no branch protection (CI must be able to force-push the
  rebase result).
- Published release tags are immutable: never moved, deleted, or re-created.
- Short-lived topic branches, when needed, follow upstream's naming
  (`feat/…`, `fix/…`, `chore/…`).

## Differences from upstream

### Permanent patches (kept across upstream releases)

| #   | Patch                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Status                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 1   | **Connector-aware bot preamble.** When assembling a bot's system prompt, include only the parts that correspond to connectors configured on that bot (slack / linear / github / google, decided from the bot record alone: its Slack and Linear links (the app lists, or the legacy single link) non-empty, the github link non-null, the google flag true). Since upstream v1.4.314 restructured the preamble into delegation / identity / core rules / on-demand guides, gating works at sentence and fragment level without rewriting any text: in identity, the GitHub and Linear fragments of the "Everything else is work" bullet are gated separately (the bullet drops when both are off) and the Slack bullet is gated on slack; in core rules, the leave-thread rule is gated on slack and the PR rule is split at the sentence boundary — the PR-ownership sentences stay for every bot, only the "watch a PR yourself" part (signed-off prompt included) is gated on github; in the guides, the slack and google pointer lines are gated, while the final line (google-setup · composio · bot-import · orchestration) stays whole for every bot, because google-setup is read by bots google is not set up for. Gated-off text is removed by composition, never rewritten; with every connector set the rendering is character-identical to upstream v1.4.322 (the split B2 and PR-rule pieces are pinned character-for-character by a test; every other gated line is an unchanged upstream literal), and the default rendering (no bot/connectors argument) is upstream v1.4.322's own default block, keeping upstream's budget/mcp-route/performance tests unmodified and green. Since v1.4.319 (upstream #75991), upstream also gates the four wake-only lines on the bot having a wake connection; that gating lives on the default (owner) rendering path and composes with this patch's connector gate, which applies wherever a caller passes the bot record's connectors explicitly — in production, the rules-update re-derivation that reaches running chats (the launch block itself follows upstream's wake/chat-app rendering, as upstream's budget test pins connected preambles byte-identical). Since v1.4.316 (upstream #73846), the Slack question-card guidance inside the Items rule is likewise gated on the bot actually having a Slack connection, so a bot without Slack loses both that guidance and this patch's Slack sections — and nothing else changes or dangles. Measured on this build (static block, upstream v1.4.322): with every connector, 10,762 chars for agent claude (10,799 for antigravity); a bot with no connectors configured gets 8,025 (−2,737, −25%; antigravity 8,062); github-only 9,745; slack-only 8,730. A mid-session (dis)connect reaches running chats through the rules-update path: the turn context re-derives the block from the bot record's current connectors. The Composio pointer stays whole with the final guides line: it has no bot-record field, so it is not gated. | In place                                      |
| 2   | **On-demand procedure references — absorbed upstream in v1.4.314.** Up to v1.4.312 this fork moved rarely needed procedure detail out of the resident preamble into new "Procedures the preamble points to" sections of the bots reference, leaving one trigger line per procedure in the preamble. Upstream v1.4.314 restructured its own preamble the same way: procedure detail now lives in topic references (slack / items / automations / takeover / google and others, reached via `orca skills get orca-cli --reference <name>`, with bots.md as the index), and the preamble's guides section carries only the pointer lines. The fork's eighteen 312-era reference sections were inventoried against v1.4.314's references and index; each has an upstream counterpart (the signed-off PR watch recipe stays resident in core rules for github bots, as upstream's budget test requires, and the workflow-wait recipe is generated by the CLI at runtime rather than residing in the preamble). No fork-side procedure text remains to port and no trigger lines are added — the preamble budget headroom is as little as 11 characters worst-case — so the remaining fork contribution here is patch 1's gating of the slack/google guide pointer lines. The 312-era trigger lines, bots.md sections and recipe-pinning test are gone with that implementation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | In place (upstream)                           |
| 3   | **Self-hosted update feed.** Repoint the built-in auto-updater from upstream's release feed to this fork's own Releases (Windows/Linux), so fork builds update to newer fork builds. If that proves unworkable, fall back to disabling the upstream-pointing updater entirely; the outcome is recorded here. macOS is updated manually (unsigned builds cannot auto-update).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | In place (see "Update feed repointing" below) |
| 4   | **`chat delete` CLI for bots.** Add a `chat delete` command, and allow a bot to delete chats that live in a bot home workspace (ownership is determined by which bot's home a chat runs in, not by who created it). The permission is **not** limited to the caller's own bot: an agent whose caller chat lives in any bot home may delete a chat that lives in any bot home, so one bot can clean up chats across homes. That cross-bot reach is a deliberate choice for this personal fork — upstream's same-home isolation is not adopted. The CLI addition and the permission change land as separate commits, the latter only after dedicated safety checks. Follow-up fix: the original CLI commit defined the `chat delete` handler and spec but never registered the command in the CLI handler-group manifest, so shipped builds up to v1.4.31103 answered `Unknown command: chat delete`; a later `fix(cli)` commit adds the missing manifest key, and upstream's manifest test (every spec routed, group exports matching declared keys) covers the gap.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | In place (pilot)                              |
| 5   | **Separate provider/model for memory tidy-up jobs.** A bot's scheduled memory tidy-up can carry its own agent and launch (model and options) in its setting; its run then starts on those instead of the bot's. Unset means "the bot's own", so existing bots are unaffected, and an update's null clears either field back to inheriting. The same resolution helper (`botWithRunOverride`) is shared with Look around (patch 9). Changing the bot's own agent drops a launch-only override's launch, as it drops the bot's launch: a launch belongs to its agent. Note: a host build without this patch strips the two fields when it re-saves a bot, so the override does not survive a downgrade round-trip.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | In place                                      |
| 6   | **App icon badge.** Overlay a small badge on the original app icon so fork builds are visually distinguishable. Asset-only change; the app id, app name, and data locations are unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Planned                                       |
| 7   | **In-app logo badge.** The same dining-fork badge is overlaid on the in-app Orca logo (titlebar, onboarding, landing, settings icon) via a shared `OrcaLogo` renderer component, so a running window shows whether it is the fork build. The badge is overlaid, not baked into `resources/logo.svg`: call sites invert the white logo in light mode, which would invert a baked-in badge too. The badge artwork is the single source in `resources/icon-source/fork-badge.svg`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | In place                                      |
| 8   | **First message on a new Home Chat.** `bots.chat.reset` and `orca bot new-chat` accept an optional first message (`--prompt <text>` / `--prompt-file <path>` on the CLI). When given, the server starts the new Home's turn with that message as the Chat is created, through the native create's first message — the same seam automation sessions start with — instead of leaving the Chat at rest until something else wakes it (waits of 65–119 seconds were measured). Carried-over queued messages from the old Home queue behind it. No prompt means exactly the previous behavior; a blank prompt is treated as none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | In place                                      |
| 9   | **Separate provider/model for Look around.** The same run override as Tidy-up (patch 5), on the same shared helper: a bot's Look around setting can carry its own agent and launch, and its looks start on those. Eligibility and account picks still judge the bot's own agent, as before; a named agent a look cannot run on (`lookAroundSupported`) reads as no override, so the look runs as the bot itself.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | In place                                      |
| 10  | **Per-bot switch for the unanswered-question (Needs you) reminder.** A bot record may carry `unansweredQuestionReminder: false`, set through `bots.update` or the toggle in the bot's Items settings; its owner chats then never get the every-fifth-person-turn note asking it to put a question its owner left unanswered on a Needs you item, and the person-turn count pauses while off. Absent or true is upstream's behavior, and nothing else in the turn notes or the preamble changes. The switch is read as each turn is planned, so it reaches running chats on their next turn. Reimplemented from the reminder half of upstream PR #70386 only (its item-rules gating and wish-line trims are not taken); if upstream ships an equivalent, drop this patch at that rebase. A host without this patch drops the field when it re-saves a bot and rejects the key in bots.update.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | In place                                      |
| 11  | **MEMORY.md delivered without Orca's source marks.** Orca tags facts it writes into a bot's MEMORY.md with a ` · from: <source>` provenance suffix. The suffix is the owner's provenance (the settings UI renders it from the file), not the bot's reading, so delivery cuts it from fact lines: the launch preamble's MEMORY.md rendering and the changed-memory notices (full resend and added/removed lines alike) show facts without marks, while the file itself, the tagging that writes the marks, and the delivery record (`botMemoryKnown`, kept in file form, so change detection works exactly as before) are all untouched. Non-fact and fenced lines are delivered byte for byte, and the tidy-up prompt keeps receiving the file verbatim, marks included, as its instructions require. Measured at adoption, marks were 5.6–10.3% of a bot's MEMORY.md (up to about 3.2 KB per delivery). The delivery rendering (`botMemoryForDelivery`, `quotedBotMemory`) lives in `src/main/bots/bot-memory-delivery.ts`, split out of `bot-preamble.ts`, which sits at the max-lines cap.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | In place                                      |
| 12  | **MEMORY.md as an index in automation-run sessions.** A session an automation runs in — a built-in Look around or tidy-up session, or a chat an automation run started (first prompt `origin: 'automation-run'`; wait runs are excluded, as they target an existing chat) — loads MEMORY.md as an index: the first 40 lines plus the usual omitted-lines note, instead of the 200-line allowance a conversation gets. The bot can still read the whole file from its home whenever it needs it, the delivery record keeps the file form (patch 11's principle), so mid-session change notices work exactly as before, and SOUL.md and the rules are untouched. On any doubt about whether a session is an automation's, MEMORY.md loads whole. Measured on the owner's bots (2026-12-22 files, full preamble assembled with the real code): 3.2–3.4 KB saved per run on the mid-size memories and 12.6 KB on the largest. The judgment lives in `src/main/bots/bot-automation-session.ts`; the cap is `BOT_MEMORY_AUTOMATION_LINE_CAP` in `bot-memory-delivery.ts`. Takes up upstream issue #57958, which has no upstream PR; if upstream ships a light preamble, drop this patch at that rebase.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | In place                                      |
| 13  | **Bulk model settings for bots and their chats.** A button in the Bots sidebar section header (shown only when the host advertises `bots.bulk-model-settings.v1`) opens a panel listing every bot and, expandable, its chats (home and side chats). Each row changes agent/model in place: a bot row writes through `bots.update`, so the existing launch sync propagates it to the chats that follow the bot default; a chat row shows a "this chat only" badge when it carries its own pick, can change its agent through the same staged target selection the composer uses, and can reset to the bot default. Bot and chat rows both carry checkboxes — the chat boxes indent one step so the two columns never align — where checking a bot checks all its chats, unchecking clears them, and a partial selection leaves the bot box indeterminate. A bulk bar applies a chosen agent/model to the checked rows only, so bots the owner keeps pinned (e.g. one that always runs DeepSeek) are untouched unless checked. On a host without the capability the button is hidden and the rows render disabled. UI strings live in the en/ja catalogs under `bots.bulkModel.*`. | In place                                      |
| —   | This file, the README fork notice, and the fork's own CI workflow (`.github/workflows/fork-release.yml`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | In place                                      |

### Temporary patches

None at present. Policy: a temporary patch is an upstream change cherry-picked
ahead of its release (for example an unreleased upstream pull request). It is
listed here, marked as temporary, and dropped as soon as the change ships in an
upstream release. Cherry-picking is done manually, case by case; it is not
automated.

## Update feed repointing

The auto-updater's destinations were repointed from `stablyai/orca` to this
fork (`i-shinya/orca`). A full inventory of the `stablyai/orca` string in
`src/main/updater/`, `src/shared/updater/`, and `config/` was taken; every
occurrence is accounted for below.

**Repointed (runtime feed destinations):**

- `src/main/updater/lifecycle/updater-setup.ts` — initial generic feed URL.
- `src/main/updater/releases/updater-release-feed-fetch.ts` — release Atom
  feed URL and the tag-link extraction pattern.
- `src/main/updater/releases/updater-latest-stable-release.ts` — latest
  release URL and the redirect-path validation pattern.
- `src/main/updater/releases/updater-release-readiness.ts` — release
  download base URL and the asset-URL validation pattern.
- `src/shared/updater/release-channel.ts` — `MAIN_RELEASE_REPO` (plus the
  hourly/adhoc repo constants, now `i-shinya/orca-hourly` /
  `i-shinya/orca-adhoc`, so no channel can resolve to an upstream feed).
- `config/electron-builder.config.cjs` — the `publish.owner` written into
  `app-update.yml`; `config/dev-app-update.yml` — the dev feed owner.
- Test fixtures in the updater directories that mirror these destinations
  were updated to match. After the change, no `stablyai` string remains in
  `src/main/updater/` or `src/shared/updater/`.

**Intentionally kept (not feed destinations):**

- `config/` — upstream release-cut tooling under `config/scripts/release/`
  (13 files): it resolves the repository from the `GITHUB_REPOSITORY`
  environment variable with an upstream default, belongs to upstream's own
  release machinery, and is not used by this fork's pipeline.
- `config/` — historical references (upstream issue/PR links and recorded
  source strings) in `config/reliability-gates.jsonc`,
  `config/i18n-translation-source.md`,
  `config/mobile-localization-coverage-allowlist.json`, the patch provenance
  comments in `config/patches/`, and a few diagnostic/CI helper scripts
  under `config/scripts/` (9 files in total). These document upstream
  history; nothing at runtime resolves them as an update destination.
- `config/electron-builder.config.cjs` — the app id `com.stablyai.orca`
  (kept so fork builds keep the installed app's identity and data) and the
  Linux package `maintainer` string (package metadata, not a destination).

**Unsigned Windows updates:** fork CI builds with `ORCA_FORK_BUILD=1`, which
makes the Windows packaging omit the baked-in `publisherName` (the same
treatment upstream gives its unsigned dev channels) so electron-updater does
not reject the fork's own unsigned installers. Build-side conditions were
verified from the CI artifacts of `v1.4.30901`: the packaged
`app-update.yml` names this fork as owner and carries no `publisherName`,
and the release manifests (`stable.yml`, `latest.yml`, `latest-linux.yml`)
are fetchable from the release and carry the fork version. The end-to-end
step — a Windows machine running `v1.4.30901` actually downloading and
applying the next fork release — is **not yet verified**. To verify: install
`v1.4.30901` on Windows, wait for (or trigger) the next fork release, and
confirm the app offers and applies it; record the outcome here.

**macOS builds:** the Fork Release workflow also builds both Mac
architectures (arm64 on `macos-15`, x64 on `macos-15-intel`) and ships
`orca-macos-<arch>.dmg` (plus the zip, blockmaps, and per-arch
`latest-mac.yml` / `latest-arm64.yml` manifests, following upstream's
naming). The builds are unsigned — the fork has no Apple signing identity,
so the builder config's local-build path ad-hoc signs nested helpers and
the app itself is left unsigned — and they are for manual installation
only: macOS auto-update does not apply to unsigned builds. First launch
needs the usual Gatekeeper bypass for unsigned apps (right-click → Open,
or `xattr -dr com.apple.quarantine`).

The Mac legs are, however, the follow-up half of the release split
described under "Syncing with upstream": they build only when the orcad
template came out complete. A release cut while the macOS arm64 runners
were starved ships Windows/Linux only — no macOS assets and no macOS
update manifests, so a Mac resolving that release finds nothing to
download rather than a manifest pointing at assets that are not there —
and the next build on the same upstream base (next sequence number)
retries for the complete release.

**orcad template:** the Fork Release workflow bundles the merged orcad
template into the packaged app; packaging fails
(`ORCA_REQUIRE_ORCAD_TEMPLATE=1`) when the template is missing. The fork
builds the template by calling upstream's `node-server-tests.yml` slot
lanes directly with `build_template: true` and a fork-added
`skip_tests: true` input, instead of going through upstream's qualified
orcad-template wrapper: a personal release does not need the cross-OS
qualification test suites (or the template cache) that upstream gates its
releases on, and one flaky qualification lane should not block it.

When that full path succeeds, the template is the complete one: every
target slot, including the darwin ones, which only macOS runners can
compile. When it fails — in practice because the `macos-15` lane was
never assigned a runner — a fallback job in `fork-release.yml` merges the
slots the lanes did produce and builds a **main-line template** from
exactly those. The fallback decides from the run's artifacts (was an
`orcad-template` artifact produced?) rather than from the caller job's
result, which proved unreliable as downstream gating when a lane is
cancelled while queued: in run 49726293330 the caller job failed, yet a
dependent job conditioned on that result was skipped anyway and nothing
shipped. The fallback now always runs and no-ops when the artifact
already exists. The fallback gates on every Linux and Windows slot
(`--require-slots` naming them, plus the glibc 2.17 compat slot), so the
main line never ships short on the platforms it serves; darwin slots are
included only when their lanes actually ran, and nothing is ever built
for a target on a host of a different architecture. The template manifest
inventories exactly the targets included, so a missing target is visible
in the artifact itself. At packaging time the fork scopes upstream's
template verification to the bundled targets
(`ORCA_TEMPLATE_VERIFY_TARGETS`, read by
`config/scripts/orcad-distribution/template/verify-packaged-orcad-template.cjs`
only when set; unset keeps upstream's full-matrix default): every bundled
target is still verified completely — file inventory, checksums, native
binary formats, pinned-runtime markers — only the "manifest must
inventory the whole matrix" policy is relaxed, and only for these builds.
Deploying orcad from a main-line build to a host whose target is missing
(the darwin-arm64 slot, i.e. an Apple Silicon Mac remote) fails cleanly
with "Packaged orcad template does not support \<target\>"; every other
target, and all local use, is unaffected. Whether a fork build actually
deploys orcad to a remote host is **not yet verified** on a real machine
either way.

## Syncing with upstream

- A GitHub Actions workflow (`Fork Release`) runs daily at **12:30 UTC**
  (and on manual dispatch). It detects the latest upstream release, rebases
  `fork/patches` onto that release tag, builds, and publishes the result to
  this fork's Releases under a fresh, unique tag.
- If the rebase conflicts, the workflow stops there: no build, no publish, and
  previously published releases are left untouched. Conflicts are resolved
  manually.
- **Main-line / complete split.** The release is split so the macOS arm64
  runners cannot gate Windows/Linux. The full orcad template path runs
  first; if it succeeds, the release is _complete_ and the Mac legs build
  and ship with everything else. If it fails, the template fallback (see
  "orcad template" above) produces the main-line template, the
  Windows/Linux legs build and publish on their own, and the Mac legs are
  skipped. A run that publishes main-line-only still shows as _failed_ in
  the Actions list — the full-template job did fail; `continue-on-error`
  is not available on reusable-workflow caller jobs — so the publish job,
  not the run conclusion, is the source of truth for "did a release ship".
  Downstream of the template resolver, the build and publish jobs gate on
  its result explicitly (`!cancelled()` plus a result comparison) rather
  than on the implicit `success()` gate, which counts every ancestor
  job — including the failed full-template job — and skipped them on
  exactly the runs the split exists for until this was made explicit.
- The schedule skip counts only complete releases: when the newest fork
  release on the current upstream base has no macOS assets, the next
  scheduled run builds the next sequence number on that base instead of
  skipping, and keeps doing so until a complete release lands (or upstream
  moves the base). A complete release satisfies the skip only when it was
  built from the current `fork/patches` tip, checked via the release's
  `target_commitish`; fork-side commits merged after that release make the
  next scheduled run build the next sequence number on the same base, so
  fork changes ship on the schedule instead of waiting for upstream to
  move. Published tags are still never re-created; completion always
  arrives as a new sequence number, never as assets added to an existing
  tag.
- A companion workflow (`Fork Release Retry`,
  `.github/workflows/fork-release-retry.yml`) watches for failed Fork Release
  runs. GitHub's macOS arm64 runners are capacity-constrained, so a job can
  be cancelled while still queued — never assigned a runner, zero steps
  executed — and fail an otherwise healthy run. When a failed run contains
  such a job, the workflow reruns only the failed jobs
  (`gh run rerun --failed`). The cap is the run's attempt count: at most
  **3 attempts total** (the initial run plus 2 reruns), after which nothing
  further is triggered. Failures whose jobs actually executed steps (rebase
  conflicts, build errors) are never auto-retried. A run that already
  published its release (a main-line-only ship under the split above) is
  never rerun either: the release is final, and the Mac legs it skipped
  are owed to a later build, not to a rerun.
- The base the patch series sits on is recorded in `.fork-base` at the repo
  root. Upstream release tags can diverge (v1.4.309 is not an ancestor of
  v1.4.310), so the workflow rebases `--onto` the new tag from the recorded
  base, replaying exactly the fork commits, and then records the new base.
  Keep `.fork-base` accurate when moving the base by hand.
- Upstream workflows other than the fork's own are enabled individually, only
  where they are useful in the fork.

## Version numbering

Fork builds use their own version numbers so the updater can always order them
after the upstream build they are based on:

> **fork version = upstream patch number × 100 + build sequence (1–99)**
> within that upstream base. Tags are `v<fork version>`.

| Upstream base | Fork builds (tags)            |
| ------------- | ----------------------------- |
| `v1.4.309`    | `v1.4.30901`, `v1.4.30902`, … |
| `v1.4.310`    | `v1.4.31001`, `v1.4.31002`, … |
| `v1.4.314`    | `v1.4.31401`, `v1.4.31402`, … |
| `v1.4.316`    | `v1.4.31601`, `v1.4.31602`, … |
| `v1.4.319`    | `v1.4.31901`, `v1.4.31902`, … |
| `v1.4.322`    | `v1.4.32201`, `v1.4.32202`, … |

The sequence restarts at 01 for each new upstream base, and the result stays
monotonic across bases (the largest `…309xx` is still smaller than the smallest
`…310xx`). The first fork build on a machine that runs the official build is
installed manually; after that, fork builds update among themselves.

Correction note: the pipeline's first run (2026-12-15) published a release
tagged `v1.4.3090001` because of an arithmetic slip in the workflow (the
sequence was appended to `patch × 100` instead of added to it). That release
was deleted, tag included, on the same day — before any machine had installed
it — because its number would have sorted above every correctly numbered
build up to base `v1.4.30900` and silently blocked all future updates. This
is a one-time correction of a not-yet-used release, not a precedent: the
immutability rule above applies to every release from `v1.4.30901` onward.

## Capability gating

- New features that add fields to host (orcad) RPCs, or other settings a
  host persists - anything the UI sends to a host that may still run an
  older build - must follow upstream's capability pattern: the host
  advertises a runtime capability for the feature, and the UI offers the
  control only when the connected host advertises it (see
  `bot-runtime-capabilities` / `useBotHostHas`, and upstream's gated
  fields such as `avatarColor`). A control that a newer app can show but
  an older host rejects is a defect: host daemons update lazily (an
  update is deferred while chats are running), so version skew between
  the app and a host is a normal state, not an edge case. (Learned
  2026-12-21: the fork's `unansweredQuestionReminder` toggle and the
  tidy-up / look-around "Runs on" overrides shipped without capabilities
  and failed to save against a 1.4.31202 host, surfacing only a generic
  error.)

## Completion conditions

- A feature or fix is complete only after the built artifact itself has been
  run and the new behavior observed in it (for example, the built CLI
  answering the new command instead of `Unknown command`), on top of the
  usual tests, typecheck, and lint. Unit tests that bypass the built
  artifact's entry path do not count as this check.
- A feature that adds host-facing fields is complete only when its
  capability gating is in place (see "Capability gating" above) and the
  built app has been checked against a host that does not advertise the
  capability: the control must be absent or disabled there, never a
  save-time error.

## Commit conventions

- Author is a GitHub `users.noreply.github.com` address.
- Messages follow Conventional Commits (`type(scope): summary`), matching
  upstream practice; formatting and lint use upstream's oxfmt/oxlint setup.
- No build artifacts are committed (upstream's `.gitignore` is kept as-is),
  except assets that upstream itself commits, such as the app icon files under
  `resources/build/`.
