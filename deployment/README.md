# Production

The static site is served by Nginx behind the proxied Cloudflare DNS record for codeembed.euanh.com. No Node or Python application runs for page requests. The browser does the highlighting. No Cloudflare credentials or account-wide SSH keys are stored in Actions.

## Release and rollback

1. Review the changes, especially the workflow, build script, dependency lock and deployment code. Keep the owner as the only repository writer.
2. Push to main and copy the full SHA with `git rev-parse origin/main` after fetching. Pushes run checks only.
3. In Actions, open **CodeEmbed checks and production**, choose **Run workflow** on main, select **deploy** or **rollback** and paste the full main SHA. A rollback switches to the previous verified release. It requires an earlier successful deployment. Start a fresh run for retries.
4. Review the successful checks, requested operation and SHA in the workflow run. Approve the pending production deployment only if they match the intended release.
5. Check the production job summary for the active SHA. Check the homepage and its versioned assets through HTTPS. Cloudflare may serve the prior landing page for an hour. Purge only the homepage and /index.html if immediate cutover is needed. Old /v/ URLs are deliberately retained for existing embeds. Monitor disk use before removing anything.

The workflow checks the owner, original repository, manual trigger, public visibility and current main SHA. The owner can approve their own release. CI uses GitHub-hosted runners and pinned actions. Only the production job uses the main-only production environment. It never checks out source or runs the artifact. The SSH identity has a forced command, a pinned server host key and a dedicated unprivileged account. The server verifies GitHub's short-lived signed OIDC token against the repository, visibility, production environment, first run attempt, workflow, actor, event, branch, revision and command including the archive digest. It rejects non-static paths, oversize archives and changed versions, serializes activations, and restores the previous link on failed local HTTPS checks.

## Operator notes

Server setup is separate from application releases. The reviewed server.py is installed by an administrator as /usr/local/lib/app-deploy/codeembed.py (root owned, Python 3, PyJWT with cryptography). The codeembed-deploy user owns /var/www/codeembed and its v subdirectory. Its home and authorized_keys are root owned. Restrict its unique public key with `restrict,command="/usr/bin/python3 -I /usr/local/lib/app-deploy/codeembed.py"`. Store only the matching key and previously verified known-hosts line in production environment secrets VPS_DEPLOY_KEY and VPS_KNOWN_HOSTS. Never install a controller supplied by a workflow artifact.

Use nginx.conf with the Certbot webroot /var/www/certbot and a renewal hook to test and reload Nginx. The Cloudflare Cache Rule is restricted to public HTTPS GET/HEAD paths for this hostname without query strings or authorization. Respect origin browser TTL and bypass edge caching when headers are absent. The landing page uses a 60-second browser TTL and one-hour shared TTL. Unversioned assets use a day and /v/ files use one year. No blanket HTML caching on the parent domain.

## Repository controls

Keep pull requests disabled and issue forms enabled. Protect main against deletion and force pushes. Require the owner's approval for production and disable administrator bypass. Keep deployment secrets scoped to production. Keep the workflow restricted to owner pushes on main and manual dispatch, with read-only default permissions and all actions pinned. Review interaction limits when they expire. No npm publishing is configured.
