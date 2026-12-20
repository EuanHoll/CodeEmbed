# CodeEmbed

## Git privacy

- In every fresh checkout, run `npm run hooks` before committing or pushing. This is also part of `npm run setup`. Use a full clone.
- Use your own GitHub noreply address for **both** author and committer. Use repository-local Git configuration. Never guess an address, reuse a correspondence address or commit under another person's identity.
- Before committing, run `npm run privacy`. Keep personal email addresses out of file contents, filenames, commit messages, trailers and tags. Use reserved example addresses for documentation and tests.
- If a check fails, stop and fix the source of the error. Never bypass hooks, weaken the checks, or echo a private address in logs. Run `npm run privacy:history` before pushing and keep the protection enabled in worktrees too.
- Never put credentials or personal contact details into this file. It is public.
