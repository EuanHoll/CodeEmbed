import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const safe = '123+sample@users.noreply.github.com'
const personal = 'sample@example.org'
const contact = 'sample' + '@' + 'mail.example'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'codeembed-privacy-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (/^GIT_/i.test(key)) delete env[key]
  Object.assign(env, { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(root, 'empty-config') })
  const run = (binary, args, extra) => spawnSync(binary, args, {
    cwd: root, encoding: 'utf8', env: { ...env, ...extra },
  })
  function ok(result) {
    assert.equal(result.status, 0, result.stderr)
    return result.stdout.trim()
  }
  const git = (...args) => ok(run('git', args))
  const install = () => run(process.execPath, ['scripts/git-privacy.mjs', 'install'])
  git('init', '-b', 'main')
  git('config', 'user.name', 'Sample')
  git('config', 'user.email', safe)
  cpSync('.githooks', join(root, '.githooks'), { recursive: true })
  cpSync('scripts', join(root, 'scripts'), { recursive: true })
  return { root, run, git, install, ok }
}

function rejected(result, reason) {
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /CodeEmbed email privacy error/)
  assert.match(result.stderr, reason)
  assert.ok(!result.stderr.includes(personal) && !result.stderr.includes(contact))
}

test('hooks install locally and reject unsafe identities without exposing them', t => {
  const { run, git, ok, install } = fixture(t)
  ok(install())
  ok(install())
  assert.equal(git('config', '--local', 'core.hooksPath'), '.githooks')
  const commit = ['commit', '--allow-empty', '-m', 'sample']
  rejected(run('git', [...commit, '--author', 'Sample <' + personal + '>']), /author email/)
  rejected(run('git', commit, { GIT_COMMITTER_EMAIL: personal }), /committer email/)
  rejected(run('git', commit, { GIT_AUTHOR_EMAIL: personal }), /author email/)
  git(...commit)
  assert.equal(git('rev-list', '--count', 'HEAD'), '1')
})

test('personal addresses in staged text and trailers fail without printing the address', t => {
  const { root, run, git, ok, install } = fixture(t)
  ok(install())
  writeFileSync(join(root, 'demo.txt'), contact)
  git('add', 'demo.txt')
  writeFileSync(join(root, 'demo.txt'), 'safe')
  rejected(run('git', ['commit', '-m', 'sample']), /staged changes/)
  git('add', 'demo.txt')
  rejected(run('git', ['commit', '-m', 'sample', '-m', 'Co-authored-by: Sample <' + contact + '>']), /commit message/)
  git('commit', '-m', 'sample')
  assert.equal(git('rev-list', '--count', 'HEAD'), '1')
})

test('a fresh clone catches an older unsafe commit even when the tip is safe', t => {
  const { root, run, git, ok, install } = fixture(t)
  const remote = join(root, 'local.git')
  git('init', '--bare', remote)
  // Simulate history that predates installation. The destination is local and disposable.
  git('commit', '--allow-empty', '-m', 'old', '--author', 'Sample <' + personal + '>')
  git('commit', '--allow-empty', '-m', 'new')
  ok(install())
  rejected(run(process.execPath, ['scripts/git-privacy.mjs', 'history']), /author email in commit/)
  rejected(run('git', ['push', remote, 'main']), /author email in commit/)
  assert.equal(git('ls-remote', remote), '')
})

test('clean pushes and branch deletions work, but unsafe annotated tags do not', t => {
  const { root, run, git, ok, install } = fixture(t)
  const remote = join(root, 'local.git')
  git('init', '--bare', '-b', 'main', remote)
  ok(install())
  git('commit', '--allow-empty', '-m', 'clean')
  git('push', remote, 'main', 'main:refs/heads/topic')
  git('push', remote, ':refs/heads/topic')
  assert.equal(git('ls-remote', remote, 'refs/heads/topic'), '')
  ok(run('git', ['tag', '-a', 'test', '-m', 'sample'], { GIT_COMMITTER_EMAIL: personal }))
  rejected(run('git', ['push', remote, 'refs/tags/test']), /tagger email/)
})

test('history checks catch a removed address without printing it', t => {
  const { root, run, git } = fixture(t)
  writeFileSync(join(root, 'demo.txt'), contact)
  git('add', 'demo.txt')
  git('commit', '-m', 'old')
  git('rm', 'demo.txt')
  git('commit', '-m', 'new')
  rejected(run(process.execPath, ['scripts/git-privacy.mjs', 'history']), /changes in commit/)
})

test('install refuses to replace another hooks path', t => {
  const { git, install } = fixture(t)
  git('config', 'core.hooksPath', 'custom-hooks')
  rejected(install(), /Existing Git hooks/)
  assert.equal(git('config', 'core.hooksPath'), 'custom-hooks')
})
