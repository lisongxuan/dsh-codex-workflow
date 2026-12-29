import test from 'node:test'
import assert from 'node:assert/strict'

import { apply } from '../bundles/dsh-codex-workflow-guard/index.js'

const LEAD_PRESETS = ['codex-dsh-lead', 'acp-dsh-lead']
const WORKER_PRESET = 'dsh-worker'

function createHarness(initialPreset) {
  let preset = initialPreset
  const registeredTools = new Map()
  const restrictions = []
  const writes = []
  const handlers = new Map()
  const agent = {
    id: 'agent-1',
    ctx: {
      tools: {
        restrict(filter) {
          restrictions.push(filter)
          return () => {}
        },
      },
    },
    session: {},
  }

  const ctx = {
    tools: {
      register(definition) {
        registeredTools.set(definition.name, definition)
        return () => {}
      },
    },
    agentPresets: {
      composedPreset() {
        return preset
      },
      presetForSession() {
        return undefined
      },
    },
    agents: {
      list() {
        return [agent]
      },
      get(id) {
        return id === agent.id ? agent : undefined
      },
    },
    fs: {
      async resolve(target, options = {}) {
        if (target.startsWith('/')) return target
        const cwd = options.cwd ?? '/'
        return `${cwd.replace(/\/$/, '')}/${target}`
      },
      contains(parent, child) {
        return child === parent || child.startsWith(`${parent.replace(/\/$/, '')}/`)
      },
      async stat() {
        return undefined
      },
      async readText() {
        return ''
      },
      async writeText(target, text) {
        writes.push({ target, text })
      },
    },
    workingDirectory: {
      async ensure() {
        return '/workspace/project'
      },
    },
    get() {
      return undefined
    },
    on(event, handler) {
      handlers.set(event, handler)
    },
    effect(setup) {
      setup()
    },
  }

  apply(ctx)
  return {
    agent,
    registeredTools,
    restrictions,
    writes,
    handlers,
    ledgerTool: registeredTools.get('workflow_record'),
    setPreset(next) {
      preset = next
      handlers.get('agent-preset/selected')?.(agent.id, next)
    },
  }
}

function ledgerArguments(overrides = {}) {
  return {
    task_id: 'T01',
    verdict: 'ACCEPTED',
    summary: 'Reviewed the actual diff and reran the focused tests.',
    evidence: ['tests/guard.test.mjs'],
    ...overrides,
  }
}

function executeContext(agent) {
  return { agent, signal: new AbortController().signal }
}

for (const preset of LEAD_PRESETS) {
  test(`${preset} keeps the lead tool boundary and can write the workflow ledger`, async () => {
    const harness = createHarness(preset)
    assert.ok(harness.ledgerTool, 'workflow_record should be registered')
    assert.equal(harness.restrictions.length, 1)

    const [{ deny }] = harness.restrictions
    assert.ok(deny.includes('ssh_exec'))
    assert.ok(deny.includes('reading_search'))
    assert.ok(deny.includes('create_agent_session'))
    assert.ok(!deny.includes('workflow_record'))

    const result = await harness.ledgerTool.execute(
      ledgerArguments(),
      executeContext(harness.agent),
    )
    assert.equal(result.path, '.agents/workflow/ledger.jsonl')
    assert.equal(result.task_id, 'T01')
    assert.equal(result.verdict, 'ACCEPTED')
    assert.equal(harness.writes.length, 1)
    assert.equal(harness.writes[0].target, '/workspace/project/.agents/workflow/ledger.jsonl')
    const record = JSON.parse(harness.writes[0].text.trim())
    assert.equal(record.task_id, 'T01')
    assert.equal(record.verdict, 'ACCEPTED')
    assert.equal(record.session_id, 'agent-1')
  })
}

test('dsh-worker cannot use workflow_record and keeps the worker tool boundary', async () => {
  const harness = createHarness(WORKER_PRESET)
  assert.equal(harness.restrictions.length, 1)
  const [{ deny }] = harness.restrictions
  assert.ok(deny.includes('workflow_record'))
  assert.ok(deny.includes('ssh_exec'))
  assert.ok(deny.includes('reading_search'))
  assert.ok(deny.includes('create_agent_session'))

  await assert.rejects(
    harness.ledgerTool.execute(ledgerArguments(), executeContext(harness.agent)),
    /workflow_record is available only to a workflow lead preset/,
  )
  assert.equal(harness.writes.length, 0)
})

test('other presets only lose workflow_record', () => {
  const harness = createHarness('standard')
  assert.equal(harness.restrictions.length, 1)
  assert.deepEqual(harness.restrictions[0], { deny: ['workflow_record'] })
})

test('switching from an ACP lead to the worker preset updates restrictions and ledger access', async () => {
  const harness = createHarness('acp-dsh-lead')
  assert.equal(harness.restrictions.length, 1)
  assert.ok(!harness.restrictions[0].deny.includes('workflow_record'))

  harness.setPreset(WORKER_PRESET)
  assert.equal(harness.restrictions.length, 2)
  assert.ok(harness.restrictions[1].deny.includes('workflow_record'))
  await assert.rejects(
    harness.ledgerTool.execute(ledgerArguments(), executeContext(harness.agent)),
    /workflow lead preset/,
  )

  harness.setPreset('acp-dsh-lead')
  assert.equal(harness.restrictions.length, 3)
  assert.ok(!harness.restrictions[2].deny.includes('workflow_record'))
  await harness.ledgerTool.execute(ledgerArguments(), executeContext(harness.agent))
  assert.equal(harness.writes.length, 1)
})
