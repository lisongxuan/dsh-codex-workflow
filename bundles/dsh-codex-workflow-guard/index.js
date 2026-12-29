export const name = 'codex-workflow-guard'
export const inject = ['tools', 'agentPresets', 'agents', 'fs', 'workingDirectory']

const LEAD_PRESETS = new Set(['codex-dsh-lead', 'acp-dsh-lead'])
const WORKER_PRESET = 'dsh-worker'
const LEDGER_TOOL = 'workflow_record'
const LEDGER_PATH = '.agents/workflow/ledger.jsonl'
const VERDICTS = ['ACCEPTED', 'REWORK_REQUIRED', 'REJECTED', 'INFO']

/**
 * Host-global tools that are outside the workflow's role boundary. Deny names
 * may be absent from an Agent; the tools registry accepts those so the list can
 * cover all roles and optional host integrations.
 */
const HOST_TOOL_DENY = [
  'create_agent_session',
  'reading_add_source',
  'reading_digest',
  'reading_digest_stats',
  'reading_discover_feed',
  'reading_import_opml',
  'reading_instruction',
  'reading_list_sources',
  'reading_mark',
  'reading_pending',
  'reading_read_page',
  'reading_recall',
  'reading_rule',
  'reading_run',
  'reading_save_digest',
  'reading_search',
  'reading_status',
  'ssh_cluster',
  'ssh_download',
  'ssh_exec',
  'ssh_list',
  'ssh_tunnel',
  'ssh_upload',
]

class ToolArgumentError extends Error {
  constructor(violations) {
    super(`invalid arguments: ${violations.join('; ')}`)
    this.name = 'ToolArgsError'
    this.violations = violations
  }
}

class ToolContextError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ToolContextUnavailableError'
  }
}

function nonEmptyString(value, field, max) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ToolArgumentError([`${field} must be a non-empty string`])
  }
  const trimmed = value.trim()
  if (trimmed.length > max) {
    throw new ToolArgumentError([`${field} must be at most ${max} characters`])
  }
  return trimmed
}

export function apply(ctx) {
  // Serialize ledger read/modify/write within this Host process. Tool calls
  // may be concurrent across several lead sessions in the same project.
  let ledgerQueue = Promise.resolve()
  const enqueue = (operation) => {
    const run = ledgerQueue.then(operation, operation)
    ledgerQueue = run.then(() => undefined, () => undefined)
    return run
  }

  ctx.tools.register({
    name: LEDGER_TOOL,
    host: 'independent',
    description: 'Persist a workflow lead review or acceptance decision in the project workflow ledger. Use after independently checking the worker\'s actual artifacts; the Agent Teams board does not store result text or review states. Appends one JSON line to .agents/workflow/ledger.jsonl under the current working directory.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['task_id', 'verdict', 'summary'],
      properties: {
        task_id: {
          type: 'string',
          description: 'Task identifier from the worker report or task board.',
        },
        verdict: {
          type: 'string',
          enum: VERDICTS,
          description: 'ACCEPTED (ready), REWORK_REQUIRED (return to the same worker), REJECTED, or INFO (note only).',
        },
        summary: {
          type: 'string',
          description: 'Decision, the actual findings, and the verification that supports it.',
        },
        evidence: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional file paths, commit ids, commands, or concise result excerpts.',
        },
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['path', 'task_id', 'verdict', 'recorded_at'],
        properties: {
          path: { type: 'string' },
          task_id: { type: 'string' },
          verdict: { type: 'string' },
          recorded_at: { type: 'string' },
        },
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Recorded ${value.verdict} for ${value.task_id} in ${value.path} at ${value.recorded_at}.`,
      }],
    },
    async execute(args, exec) {
      if (exec.agent === undefined) {
        throw new ToolContextError('workflow_record requires an owning lead agent session')
      }
      if (!LEAD_PRESETS.has(ctx.agentPresets.composedPreset(exec.agent.ctx))) {
        throw new ToolContextError('workflow_record is available only to a workflow lead preset')
      }

      const taskId = nonEmptyString(args.task_id, 'task_id', 200)
      const summary = nonEmptyString(args.summary, 'summary', 8000)
      if (!VERDICTS.includes(args.verdict)) {
        throw new ToolArgumentError([`verdict must be one of ${VERDICTS.join(', ')}`])
      }
      const evidence = Array.isArray(args.evidence) ? args.evidence.map(String).map(item => item.trim()).filter(Boolean) : []
      if (evidence.length > 20) {
        throw new ToolArgumentError(['evidence may contain at most 20 items'])
      }
      if (evidence.some(item => item.length > 1000)) {
        throw new ToolArgumentError(['each evidence item must be at most 1000 characters'])
      }

      const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      const cwdTarget = await ctx.fs.resolve(cwd, { signal: exec.signal })
      const ledgerTarget = await ctx.fs.resolve(LEDGER_PATH, { cwd, signal: exec.signal })
      if (!ctx.fs.contains(cwdTarget, ledgerTarget)) {
        throw new ToolContextError('workflow ledger resolves outside the session working directory')
      }
      // Apply the same per-session sandbox boundary as the ordinary file tools.
      // An unsandboxed filesystem ignores the fifth argument; a confined one
      // denies read-only sessions and requires this path to stay inside the
      // session's workspace-write roots.
      const sandboxPolicy = ctx.get('sandboxPolicy')?.resolve({ session: exec.agent.session })

      return enqueue(async () => {
        const existing = await ctx.fs.stat(ledgerTarget, exec.signal)
        let previous = existing === undefined ? '' : await ctx.fs.readText(ledgerTarget, exec.signal)
        if (previous.length > 0 && !previous.endsWith('\n')) previous += '\n'
        const recordedAt = new Date().toISOString()
        const record = {
          version: 1,
          recorded_at: recordedAt,
          task_id: taskId,
          verdict: args.verdict,
          summary,
          evidence,
          session_id: exec.agent.id,
        }
        await ctx.fs.writeText(ledgerTarget, previous + JSON.stringify(record) + '\n', undefined, exec.signal, sandboxPolicy)
        return {
          path: LEDGER_PATH,
          task_id: taskId,
          verdict: args.verdict,
          recorded_at: recordedAt,
        }
      })
    },
  })

  const active = new Map()
  let disposed = false

  function filterFor(preset) {
    if (LEAD_PRESETS.has(preset)) return { deny: HOST_TOOL_DENY }
    if (preset === WORKER_PRESET) return { deny: [...HOST_TOOL_DENY, LEDGER_TOOL] }
    return { deny: [LEDGER_TOOL] }
  }

  function presetOf(agent) {
    return ctx.agentPresets.composedPreset(agent.ctx)
      ?? ctx.agentPresets.presetForSession(agent.session)
      ?? undefined
  }

  function disposeCurrent(agentId) {
    const current = active.get(agentId)
    if (current === undefined) return
    active.delete(agentId)
    current.disposer()
  }

  function applyFor(agent, preset) {
    if (disposed || agent === undefined || ctx.agents.get(agent.id) !== agent) return
    const current = active.get(agent.id)
    if (current !== undefined && current.preset === preset) return
    if (current !== undefined) disposeCurrent(agent.id)
    const disposer = agent.ctx.tools.restrict(filterFor(preset))
    active.set(agent.id, { preset, disposer })
  }

  ctx.on('agent/created', ({ agent }) => {
    applyFor(agent, presetOf(agent))
  })

  ctx.on('agent-preset/selected', (sessionId, preset) => {
    const agent = ctx.agents.get(sessionId)
    if (agent !== undefined) applyFor(agent, preset)
  })

  ctx.on('agent/disposed', ({ agent }) => {
    // The Agent context owns the restriction effect and unwinds it on disposal.
    active.delete(agent.id)
  })

  for (const agent of ctx.agents.list()) {
    applyFor(agent, presetOf(agent))
  }

  ctx.effect(() => () => {
    disposed = true
    for (const [agentId, current] of active) {
      active.delete(agentId)
      current.disposer()
    }
  }, 'codex-workflow-guard restrictions')
}
