import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SCRIPT = path.join(ROOT, 'scripts/render-workflow-personas.mjs')
const PRESET_RELATIVE = 'bundles/dsh-codex-workflow-preset/cordis.patch.yml'
const COMPAT_RELATIVE = 'templates/AGENTS.compat.md'
const RULES_RELATIVE = 'templates/workflow-rules'
const TEMP_BASE_ENV = 'DSH_WORKFLOW_TEST_TMPDIR'
// Prefer a workspace-local temp root: sandboxed native shells may allow writes
// inside the workspace but deny /tmp. The environment override comes first,
// then the workspace-local directory, then the OS temp directory.
const WORKSPACE_TEMP_BASE = path.join(ROOT, '.agents', 'workflow-personas-test')

function run(args, cwd = ROOT) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: 'utf8',
  })
}

function formatRun(result) {
  return [
    `command: ${process.execPath} ${SCRIPT} (child status=${String(result.status)})`,
    `signal: ${String(result.signal)}`,
    `error: ${result.error ? String(result.error.stack ?? result.error) : 'none'}`,
    `stdout: ${JSON.stringify(result.stdout)}`,
    `stderr: ${JSON.stringify(result.stderr)}`,
  ].join('\n')
}

function read(relativePath, root = ROOT) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8')
}

function write(relativePath, text, root = ROOT) {
  fs.writeFileSync(path.join(root, relativePath), text, 'utf8')
}

function makeTempRoot() {
  const candidates = [
    process.env[TEMP_BASE_ENV],
    WORKSPACE_TEMP_BASE,
    path.join(os.tmpdir(), 'dsh-workflow-personas-test'),
  ].filter((candidate) => typeof candidate === 'string' && candidate.length > 0)

  const failures = []
  for (const base of candidates) {
    let tempRoot
    try {
      fs.mkdirSync(base, { recursive: true })
      tempRoot = fs.mkdtempSync(path.join(base, 'case-'))
      fs.cpSync(path.join(ROOT, RULES_RELATIVE), path.join(tempRoot, RULES_RELATIVE), { recursive: true })
      fs.mkdirSync(path.join(tempRoot, path.dirname(PRESET_RELATIVE)), { recursive: true })
      fs.copyFileSync(path.join(ROOT, PRESET_RELATIVE), path.join(tempRoot, PRESET_RELATIVE))
      fs.copyFileSync(path.join(ROOT, COMPAT_RELATIVE), path.join(tempRoot, COMPAT_RELATIVE))
      return tempRoot
    } catch (error) {
      if (tempRoot !== undefined) fs.rmSync(tempRoot, { recursive: true, force: true })
      failures.push(`${base}: ${String(error.message ?? error)}`)
    }
  }
  throw new Error(
    'failed to create a writable temp root for persona generation tests; tried:\n' +
    `${failures.map((failure) => `  - ${failure}`).join('\n')}\n` +
    `Set ${TEMP_BASE_ENV} to a writable directory inside or outside the workspace.`,
  )
}

function extractPersonaPrefix(yamlText, presetId) {
  const lines = yamlText.split('\n')
  const presetStart = lines.findIndex((line) => line === `        id: ${presetId}`)
  assert.ok(presetStart >= 0, `preset ${presetId} should exist`)
  let presetEnd = lines.length
  for (let index = presetStart + 1; index < lines.length; index += 1) {
    if (/^    - id: \S/.test(lines[index])) {
      presetEnd = index
      break
    }
  }
  const prefixLine = lines.findIndex(
    (line, index) => index > presetStart && index < presetEnd && line === '              prefix: |-',
  )
  assert.ok(prefixLine >= 0, `preset ${presetId} should have a literal persona prefix`)
  const block = []
  for (let index = prefixLine + 1; index < presetEnd; index += 1) {
    const line = lines[index]
    if (line === '') {
      block.push('')
    } else if (line.startsWith(' '.repeat(16))) {
      block.push(line.slice(16))
    } else {
      break
    }
  }
  while (block.length > 0 && block[block.length - 1] === '') block.pop()
  return block.join('\n')
}

function normalizedRule(name) {
  return read(`${RULES_RELATIVE}/${name}`).trim()
}

test('the committed personas and compatibility template pass --check', () => {
  const result = run(['--check'])
  assert.equal(result.status, 0, formatRun(result))
  assert.match(result.stdout, /up to date/, formatRun(result))
})

test('all three preset personas are composed from the shared rule sources', () => {
  const yaml = read(PRESET_RELATIVE)
  const common = normalizedRule('common.md')
  const lead = normalizedRule('lead.md')
  const worker = normalizedRule('worker.md')

  for (const presetId of ['codex-dsh-lead', 'acp-dsh-lead']) {
    const persona = extractPersonaPrefix(yaml, presetId)
    assert.ok(persona.includes(common), `${presetId} should include common rules`)
    assert.ok(persona.includes(lead), `${presetId} should include lead rules`)
    assert.ok(!persona.includes('## Worker responsibilities'), `${presetId} must not include worker duties`)
    assert.ok(persona.includes('list_subagent_models'))
    assert.ok(persona.includes('acp-qoder'))
    assert.ok(persona.includes('omit reasoning_effort'))
  }

  const codex = extractPersonaPrefix(yaml, 'codex-dsh-lead')
  const acp = extractPersonaPrefix(yaml, 'acp-dsh-lead')
  assert.match(codex, /^You are the LEAD orchestrator/)
  assert.match(acp, /^You are the LEAD orchestrator.*Qoder CLI/s)
  assert.match(acp, /Do not use the CLI's own subagents/)

  const workerPersona = extractPersonaPrefix(yaml, 'dsh-worker')
  assert.ok(workerPersona.includes(common), 'worker should include common rules')
  assert.ok(workerPersona.includes(worker), 'worker should include worker rules')
  assert.ok(workerPersona.includes('## Completion report'))
  assert.ok(!workerPersona.includes('## Lead responsibilities'), 'worker must not include lead duties')
  assert.match(workerPersona, /^You are a WORKER/)

  for (const presetId of ['codex-dsh-lead', 'acp-dsh-lead', 'dsh-worker']) {
    const persona = extractPersonaPrefix(yaml, presetId)
    assert.ok(!persona.includes('{{'), `${presetId} persona must not contain {{ interpolation`)
    assert.ok(persona.includes('do not override system, developer, or direct user instructions'))
  }

  const compat = read(COMPAT_RELATIVE)
  assert.ok(compat.includes(common))
  assert.ok(compat.includes(lead))
  assert.ok(compat.includes(worker))
  assert.ok(!compat.includes('{{'))
  assert.match(compat, /Compatibility template for preset versions up to 1\.1\.0/)
})

test('generation is idempotent and updates no files when nothing drifted', () => {
  const tempRoot = makeTempRoot()
  try {
    const before = {
      preset: read(PRESET_RELATIVE, tempRoot),
      compat: read(COMPAT_RELATIVE, tempRoot),
    }
    const result = run(['--root', tempRoot])
    assert.equal(result.status, 0, formatRun(result))
    assert.match(result.stdout, /already up to date/, formatRun(result))
    assert.equal(read(PRESET_RELATIVE, tempRoot), before.preset)
    assert.equal(read(COMPAT_RELATIVE, tempRoot), before.compat)
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('--check detects a drifted persona prefix and generation repairs it', () => {
  const tempRoot = makeTempRoot()
  try {
    const original = read(PRESET_RELATIVE, tempRoot)
    write(PRESET_RELATIVE, original.replace('You are the LEAD orchestrator', 'You are a rogue orchestrator'), tempRoot)

    const drifted = run(['--check', '--root', tempRoot])
    assert.equal(drifted.status, 1, formatRun(drifted))
    assert.match(drifted.stderr, /drift: persona prefix for codex-dsh-lead/, formatRun(drifted))

    const generated = run(['--root', tempRoot])
    assert.equal(generated.status, 0, formatRun(generated))
    assert.match(generated.stdout, /updated bundles\/dsh-codex-workflow-preset\/cordis\.patch\.yml/, formatRun(generated))
    const rechecked = run(['--check', '--root', tempRoot])
    assert.equal(rechecked.status, 0, formatRun(rechecked))
    assert.equal(read(PRESET_RELATIVE, tempRoot), original)
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('--check detects source drift and generation updates all derived artifacts', () => {
  const tempRoot = makeTempRoot()
  try {
    const leadPath = `${RULES_RELATIVE}/lead.md`
    write(leadPath, `${read(leadPath, tempRoot).trimEnd()}\n\n- Keep this extra lead rule in sync.\n`, tempRoot)

    const drifted = run(['--check', '--root', tempRoot])
    assert.equal(drifted.status, 1, formatRun(drifted))
    assert.match(drifted.stderr, /persona prefix for codex-dsh-lead does not match/, formatRun(drifted))
    assert.match(drifted.stderr, /persona prefix for acp-dsh-lead does not match/, formatRun(drifted))
    assert.match(drifted.stderr, /templates\/AGENTS\.compat\.md does not match/, formatRun(drifted))
    assert.match(drifted.stderr, /render-workflow-personas\.mjs/, formatRun(drifted))

    const generated = run(['--root', tempRoot])
    assert.equal(generated.status, 0, formatRun(generated))
    assert.match(generated.stdout, /updated bundles\/dsh-codex-workflow-preset\/cordis\.patch\.yml/, formatRun(generated))
    assert.match(generated.stdout, /updated templates\/AGENTS\.compat\.md/, formatRun(generated))
    const yaml = read(PRESET_RELATIVE, tempRoot)
    assert.ok(extractPersonaPrefix(yaml, 'codex-dsh-lead').includes('Keep this extra lead rule'))
    assert.ok(extractPersonaPrefix(yaml, 'acp-dsh-lead').includes('Keep this extra lead rule'))
    assert.ok(read(COMPAT_RELATIVE, tempRoot).includes('Keep this extra lead rule'))
    assert.ok(!extractPersonaPrefix(yaml, 'dsh-worker').includes('Keep this extra lead rule'))
    const rechecked = run(['--check', '--root', tempRoot])
    assert.equal(rechecked.status, 0, formatRun(rechecked))
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('{{ interpolation syntax in a rule source is rejected by --check and generation', () => {
  const tempRoot = makeTempRoot()
  try {
    const commonPath = `${RULES_RELATIVE}/common.md`
    write(commonPath, `${read(commonPath, tempRoot).trimEnd()}\n\nDo not use {{cwd}} in persona text.\n`, tempRoot)
    const presetBefore = read(PRESET_RELATIVE, tempRoot)
    const compatBefore = read(COMPAT_RELATIVE, tempRoot)

    const checked = run(['--check', '--root', tempRoot])
    assert.equal(checked.status, 1, formatRun(checked))
    assert.match(checked.stderr, /interpolation/, formatRun(checked))
    assert.match(checked.stderr, /templates\/workflow-rules\/common\.md:\d+:\d+/, formatRun(checked))
    assert.match(checked.stderr, /\{\{cwd\}\}/, formatRun(checked))

    const generated = run(['--root', tempRoot])
    assert.equal(generated.status, 2, formatRun(generated))
    assert.match(generated.stderr, /interpolation/, formatRun(generated))
    assert.match(generated.stderr, /common\.md/, formatRun(generated))
    assert.equal(read(PRESET_RELATIVE, tempRoot), presetBefore)
    assert.equal(read(COMPAT_RELATIVE, tempRoot), compatBefore)
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  }
})

test('--check reports {{ interpolation injected directly into a persona prefix', () => {
  const tempRoot = makeTempRoot()
  try {
    const original = read(PRESET_RELATIVE, tempRoot)
    const mutated = original.replace(
      'You are the LEAD orchestrator in a DeepSeek Harness multi-agent workflow.',
      'You are the LEAD orchestrator in a DeepSeek Harness multi-agent workflow at {{cwd}}.',
    )
    assert.notEqual(mutated, original)
    write(PRESET_RELATIVE, mutated, tempRoot)

    const checked = run(['--check', '--root', tempRoot])
    assert.equal(checked.status, 1, formatRun(checked))
    assert.match(checked.stderr, /interpolation/, formatRun(checked))
    assert.match(checked.stderr, /codex-dsh-lead persona/, formatRun(checked))
    assert.match(checked.stderr, /\{\{cwd\}\}/, formatRun(checked))

    const generated = run(['--root', tempRoot])
    assert.equal(generated.status, 0, formatRun(generated))
    const rechecked = run(['--check', '--root', tempRoot])
    assert.equal(rechecked.status, 0, formatRun(rechecked))
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true })
  }
})
