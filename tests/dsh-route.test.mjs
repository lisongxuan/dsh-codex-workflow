import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

// These checks exercise the installed DSH packages instead of copying their
// route-selection rules into this repository. They are skipped on machines
// without the DSH 0.3.0-rc.2 package tree.
const DSH_SERVER_ROOT = [
  process.env.DSH_SERVER_ROOT,
  '/vol1/@appdata/Harness/server/0.3.0-rc.2',
].filter(Boolean).find((root) =>
  existsSync(path.join(root, 'node_modules/@deepseek-ai/dsh-tool-subagent/lib/index.js')),
)

const ACP_ADAPTER_ROOT = [
  process.env.DSH_ACP_ADAPTER_ROOT,
  '/vol1/@appshare/Harness/.dsh/profiles/web/node_modules/@zaimokuza/dsh-acp-adapter',
].filter(Boolean).find((root) =>
  existsSync(path.join(root, 'lib/contract/model-selection.js')),
)

const dshSkip = DSH_SERVER_ROOT === undefined
  ? 'DSH 0.3.0-rc.2 packages are not available at DSH_SERVER_ROOT'
  : false
const adapterSkip = ACP_ADAPTER_ROOT === undefined
  ? 'the DSH ACP adapter package is not available at DSH_ACP_ADAPTER_ROOT'
  : false

async function loadDshSubagentTool() {
  const base = path.join(DSH_SERVER_ROOT, 'node_modules/@deepseek-ai')
  const tool = await import(pathToFileURL(path.join(base, 'dsh-tool-subagent/lib/index.js')).href)
  const subagent = await import(pathToFileURL(path.join(base, 'dsh-subagent/lib/index.js')).href)
  return { tool, subagent }
}

function createSubagentToolHarness(tool) {
  const registeredTools = new Map()
  const handlers = new Map()
  const activations = []
  const allowedRoutes = [
    { provider: 'opencode-go', model: 'deepseek-v4.1-flash' },
    { provider: 'acp-qoder', model: 'auto' },
  ]
  const spawnProvider = {
    name: 'spawn',
    capabilities: { agentOptions: true, agentPreset: true, outputSchema: true, depthLimit: true },
    inheritsParentContext: false,
    continuable: true,
  }

  const ctx = {
    tools: {
      register(definition) {
        registeredTools.set(definition.name, definition)
        return () => {}
      },
    },
    on(name, handler) {
      handlers.set(name, handler)
    },
    effect(setup) {
      return setup()
    },
    logger: { info() {}, warn() {}, error() {}, debug() {} },
    systemPrompt: {
      context() {},
      getContextOrder() {
        return undefined
      },
    },
    get(name) {
      if (name === 'agentPresets') return {}
      if (name === 'subagentModelSelection') {
        return {
          allowedRoutes: () => allowedRoutes,
          defaultRoute: () => undefined,
        }
      }
      if (name === 'llm') {
        return {
          async resolveCallConfig() {
            return {}
          },
        }
      }
      return undefined
    },
    subagents: {
      getProvider(name) {
        return name === 'spawn' ? spawnProvider : undefined
      },
      resolveMaxDepth() {
        return 1
      },
      maxActiveSubagents: 8,
      async startActivation(request) {
        activations.push(request)
        return { name: 'agent-1', childId: 'child-1' }
      },
    },
  }

  tool.apply(ctx, {
    provider: 'spawn',
    toolName: 'subagent',
    modelSelection: true,
    modelDiscovery: true,
    agentPreset: 'dsh-worker',
    agentOptions: {
      provider: 'opencode-go',
      model: 'deepseek-v4.1-flash',
      reasoningEffort: 'high',
    },
  })

  const subagentTool = registeredTools.get('subagent')
  assert.ok(subagentTool, 'the subagent tool should be registered')
  const parent = {
    options: { maxTokens: 1234 },
    model: {
      current: () => ({
        provider: 'acp-codex-acp',
        model: 'gpt-6-astra',
        reasoningEffort: 'medium',
      }),
    },
  }
  return {
    registeredTools,
    activations,
    subagentTool,
    parent,
    async delegate(args) {
      return subagentTool.execute(args, {
        agent: parent,
        signal: new AbortController().signal,
      })
    },
  }
}

test('an explicit ACP worker route clears the configured high reasoning effort', { skip: dshSkip }, async () => {
  const { tool, subagent } = await loadDshSubagentTool()
  const harness = createSubagentToolHarness(tool)

  const result = await harness.delegate({
    description: 'run the qoder worker',
    prompt: 'Implement and test the assigned change.',
    provider: 'acp-qoder',
    model: 'auto',
  })
  assert.deepEqual(result, { kind: 'activation', name: 'agent-1' })
  assert.equal(harness.activations.length, 1)
  const requested = harness.activations[0].agentOptions
  assert.equal(requested.provider, 'acp-qoder')
  assert.equal(requested.model, 'auto')
  assert.equal(requested.reasoningEffort, undefined)
  assert.notEqual(requested.reasoningEffort, 'high')

  // The child-agent option resolver must not reintroduce the parent's effort
  // or the tool's DeepSeek default when the route was selected explicitly.
  const childOptions = subagent.resolveChildAgentOptions(harness.parent, requested, 1)
  assert.equal(childOptions.provider, 'acp-qoder')
  assert.equal(childOptions.model, 'auto')
  assert.equal(Object.hasOwn(childOptions, 'reasoningEffort'), false)
  assert.equal(childOptions.subagentDepth, 1)
})

test('the default DeepSeek worker keeps its configured high reasoning effort', { skip: dshSkip }, async () => {
  const { tool, subagent } = await loadDshSubagentTool()
  const harness = createSubagentToolHarness(tool)

  await harness.delegate({
    description: 'run the default worker',
    prompt: 'Implement and test the assigned change.',
  })
  const requested = harness.activations[0].agentOptions
  assert.equal(requested.provider, 'opencode-go')
  assert.equal(requested.model, 'deepseek-v4.1-flash')
  assert.equal(requested.reasoningEffort, 'high')

  const childOptions = subagent.resolveChildAgentOptions(harness.parent, requested, 1)
  assert.equal(childOptions.reasoningEffort, 'high')
})

test('an explicit ACP effort is still validated by the subagent tool contract', { skip: dshSkip }, async () => {
  const { tool } = await loadDshSubagentTool()
  const harness = createSubagentToolHarness(tool)
  await harness.delegate({
    description: 'run the qoder worker',
    prompt: 'Implement and test the assigned change.',
    provider: 'acp-qoder',
    model: 'auto',
    reasoning_effort: 'high',
  })
  assert.equal(harness.activations[0].agentOptions.reasoningEffort, 'high')
})

test('Qoder profile id maps to the acp-qoder provider route and ordinary model ids stay declared', { skip: adapterSkip }, async () => {
  const base = ACP_ADAPTER_ROOT
  const agentConfig = await import(pathToFileURL(path.join(base, 'lib/domain/session/agent-config.js')).href)
  const modelSelection = await import(pathToFileURL(path.join(base, 'lib/contract/model-selection.js')).href)
  assert.equal(agentConfig.acpRouteId('qoder'), 'acp-qoder')
  assert.deepEqual(modelSelection.acpModelSelection('auto'), {
    kind: 'declared-model',
    value: 'auto',
  })
  assert.deepEqual(modelSelection.acpModelSelection('dsh-acp:current-config'), {
    kind: 'current-config',
  })
})
