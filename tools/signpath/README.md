# Windows code signing (SignPath)

Signed installers stop most antivirus false alarms and Windows' "unknown publisher" warning.
SignPath Foundation signs open-source projects for free. The release workflow is already set up;
it signs only once the settings below exist, and builds unsigned until then.

## 1. Apply (you)
- Apply at https://signpath.org/apply with the repo https://github.com/ealmeida1024/AniRecall.
- They check that the project is open source (MIT), public and built from source by GitHub Actions.
- Approval can take a few weeks.

## 2. Set up the project in SignPath (after approval)
- Project slug: `AniRecall`.
- Artifact configuration slug `installer`: paste `artifact-configuration.xml` from this folder.
- Signing policy slug `release-signing`, using the certificate SignPath Foundation gives you.
- Trusted build system: add GitHub.com and link this repository.
- Create a CI user (or API token) with submitter rights on the policy.

## 3. Add to the GitHub repo (Settings → Secrets and variables → Actions)
- Secret `SIGNPATH_API_TOKEN`: the API token from step 2.
- Variable `SIGNPATH_ORGANIZATION_ID`: your SignPath organization ID.
- Only if you used different slugs: variables `SIGNPATH_PROJECT_SLUG`, `SIGNPATH_POLICY_SLUG`, `SIGNPATH_ARTIFACT_SLUG`.

The next tagged release then signs the Windows installer, re-makes its updater signature
and publishes it as usual. If a signing request needs manual approval in SignPath, the build
waits up to an hour for it.
