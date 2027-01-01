---
name: release
description: Cut a pulsr release - bump the version, commit, tag, and hand over the push that starts the release build, then follow the build to its draft. Use only when asked to release or bump the version.
disable-model-invocation: true
---

# Cut a release

The `v*` tag starts `.github/workflows/release.yml`, which builds the installers into a draft
release; the draft is looked over and published by hand. The tag has to equal `package.json`'s
version with a `v` in front, or the workflow's first job fails.

1. `git fetch`, and check `main` is level with `origin/main` before starting: the README is
   also edited on GitHub's site.
2. `npm run check`. Stop if it fails.
3. `npm version <version> --no-git-tag-version`. This changes `package.json` and
   `package-lock.json` together and makes no commit or tag of its own. A version with a suffix
   after a hyphen (`0.3.0-rc1`) becomes a pre-release.
4. Commit the two files with the `commit` skill. The headline is the bare version (`0.2.7`); the
   body says "Version <old> to <new> in package.json and package-lock.json."
5. Tag that commit with a lightweight tag: `git tag v<version>`.
6. Hand over the push, for the maintainer to run: `git push origin main v<version>`.
7. Once it is pushed, follow the build: `gh run list --workflow release.yml --limit 1`, then
   `gh run watch <run-id>`.
8. When the macOS job is cancelled because GitHub's macOS runners are short,
   `gh run rerun <run-id> --failed` builds only the failed jobs again, into the same draft.
9. When every job is green, the draft has one `.dmg`, one `.exe`, two `.deb`, two `.rpm`, one `.apk`, a
   `.sha256` beside each, and the control list PDF. Say so, and leave publishing the draft to
   the maintainer.
