import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const hooks = '.githooks'
const noreply = /^[a-z0-9+\[\]-]+@users\.noreply\.github\.com$/i
const diffOptions = ['--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '-U0']

function fail(reason) {
  // Don't include raw identities, patches, filenames or Git stderr in logs.
  console.error('CodeEmbed email privacy error: ' + reason)
  process.exit(1)
}

function git(...args) {
  const result = spawnSync('git', ['--no-replace-objects', ...args], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.status !== 0) fail('Could not inspect Git data. Check your Git identity and checkout.')
  return result.stdout
}

function install() {
  // Never redirect another project's hooks, including when using a source archive.
  if (!existsSync('.git')) return
  const path = git('rev-parse', '--git-path', 'hooks').trim()
  if (path !== hooks) {
    if (path !== git('rev-parse', '--git-common-dir').trim() + '/hooks' ||
        (existsSync(path) && readdirSync(path).some(name => !name.endsWith('.sample')))) {
      fail('Existing Git hooks detected. Integrate the privacy hooks without overwriting them.')
    }
    git('config', '--local', 'core.hooksPath', hooks)
  }
  if (git('rev-parse', '--git-path', 'hooks').trim() !== hooks) fail('Hooks are not active.')
  console.log('CodeEmbed email privacy hooks enabled in this clone.')
}

function checkEmail(email, role, revision = '') {
  if (noreply.test(email)) return
  // GitHub uses its own committer identity for web edits.
  if (revision && role === 'committer' && email === 'noreply@github.com') return
  fail('Unsafe ' + role + ' email' + revision + '. Use your GitHub noreply address from https://github.com/settings/emails with git config --local user.email "YOUR_NOREPLY_ADDRESS". Check Git environment overrides and fix any unpublished commits before pushing.')
}

function checkIdentity() {
  for (const role of ['author', 'committer']) {
    const ident = git('var', 'GIT_' + role.toUpperCase() + '_IDENT')
    checkEmail(ident.match(/<([^<>]*)>/)?.[1] ?? '', role)
    checkText(ident.split('<')[0], 'the ' + role + ' name')
  }
}

function checkText(text, location) {
  // Ignore documentation placeholders and GitHub's privacy addresses.
  const emails = text.match(/[\w.%+-]+@(?:[\w-]+\.)+[a-z]{2,}\b/gi) || []
  for (const address of emails) {
    if (noreply.test(address) || address === 'noreply@github.com') continue
    if (/@(?:example\.(?:org|com|net)|[\w.-]+\.(?:test|invalid))$/i.test(address)) continue
    fail('Email address detected in ' + location + '. Remove it or use a noreply address or a placeholder such as user@example.com.')
  }
}

function checkDiff(patch, location) {
  for (const line of patch.split('\n')) {
    if (line.startsWith('+') || line.startsWith('diff --git ')) checkText(line, location)
  }
}

function checkHistory(tips) {
  if (!tips.length) return
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
    fail('History is incomplete. Fetch full history with git fetch --unshallow before checking a push.')
  }
  // Lowercase %ae and %ce read the actual stored addresses, not .mailmap aliases.
  const history = git('log', '--no-notes', '--no-show-signature', '--root', '--diff-merges=first-parent',
    '--format=%x00%h%x00%ae%x00%ce%x00%an%n%cn%n%B%x00', '-p', ...diffOptions, ...tips, '--').split('\0')
  if (history.length === 1 || (history.length - 1) % 5) fail('Could not parse the commit history.')
  for (let i = 1; i < history.length; i += 5) {
    const revision = ' in commit ' + history[i]
    checkEmail(history[i + 1], 'author', revision)
    checkEmail(history[i + 2], 'committer', revision)
    checkText(history[i + 3], 'the names or message' + revision)
    checkDiff(history[i + 4], 'the changes' + revision)
  }
}

function checkPush() {
  const tips = new Set()
  for (const update of readFileSync(0, 'utf8').trim().split('\n')) {
    if (!update) continue
    const [local, oid, remote] = update.split(' ')
    if (/^0+$/.test(oid)) continue // Deletion
    if (!/^[\da-f]{40,64}$/.test(oid)) fail('Invalid push input.')
    checkText(local + ' ' + remote, 'a ref name')
    if (git('cat-file', '-t', oid).trim() === 'tag') {
      const tag = git('cat-file', 'tag', oid)
      checkEmail(tag.match(/^tagger .*<([^<>]+)>/m)?.[1] ?? '', 'tagger')
      checkText(tag, 'an annotated tag')
    }
    tips.add(git('rev-parse', '--verify', oid + '^{commit}').trim())
  }
  checkHistory([...tips])
}

switch (process.argv[2]) {
  case 'install': install(); break
  case 'pre-commit':
    checkIdentity()
    checkDiff(git('diff', '--cached', ...diffOptions), 'staged changes')
    break
  case 'prepare-commit-msg': checkIdentity(); break
  case 'commit-msg': checkText(readFileSync(process.argv[3], 'utf8'), 'the commit message'); break
  case 'pre-push': checkPush(); break
  case 'history': checkHistory(['HEAD']); break
  default: fail('Unknown check.')
}
