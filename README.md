# pi-ai fork (pi-ai / pi-agent-core / pi-coding-agent)

Private fork of the `@earendil-works/*` packages, carrying the changes
PI-Desktop needs that upstream has not published. It replaces the
`patchedDependencies` entries in the main repository so upgrades become a
merge instead of a re-application of a 1486-line patch.

Upstream license: MIT. The contents are the published npm dist of the
three packages with the changes below applied.

## Changes over 1.9.1

Four features that the main repository previously carried as
`pnpm.patchedDependencies`:

- **Hosted web search** inside the provider adapters (Anthropic messages and
  OpenAI completions/responses), plus the `hosted_search_update` forwarding in
  `pi-agent-core`.
- **Local request error classification** (`local-request-error`), so a failure
  raised while building or serializing a request is reported as a
  local-preparation problem instead of a provider outage.
- **Reasoning replay placeholders** for OpenAI-compatible endpoints.
- **Model-scoped token estimation** (`estimateTokens(message, model)`), which
  upstream still treats as model-independent.

One upstream behavior restored:

- `pi-coding-agent`'s client identity honors the analytics opt-out again. 1.9.1
  always sends `PI_ATTRIBUTION`; PI-Desktop deliberately sends no attribution
  header, so `getClientIdentity(settingsManager)` returns `null` when
  `enableAnalytics()` is `false`.

Three changes upstream had already absorbed were dropped during the port:
`deepseek.json`'s `supportsMidConvoSystemMessages` for flash,
`simple-options.js`'s `serviceTier` passthrough, and the `claudeCodeVersion`
bump.

## Layout

```text
packages/ai            @earendil-works/pi-ai
packages/agent-core    @earendil-works/pi-agent-core
packages/coding-agent  @earendil-works/pi-coding-agent
```

All three live here on purpose: `pi-agent-core` and `pi-coding-agent` pin
`pi-ai` to an exact version, so upgrading one alone installs a second copy.

## Upgrading upstream

```bash
git remote add upstream https://github.com/earendil-works/pi   # once
git fetch upstream --tags
git merge upstream/<new-tag>
```

Resolve conflicts in the files listed under "Changes over 1.9.1". Expect
`estimate.js`, `types.d.ts` and the OAuth files to apply cleanly; the adapters
and `compat-schema` need manual attention.

## Releasing

Releases carry one tarball per package, produced with `pnpm pack`. The main
repository pins them through `pnpm.overrides` so transitive dependencies on
`pi-ai` resolve to the same fork instead of the registry copy.