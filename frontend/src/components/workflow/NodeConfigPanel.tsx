/**
 * Side panel for configuring control-flow nodes (If, Switch, Fail).
 * Opens when a control-flow node is clicked in WorkflowBuilder.
 */
import { useState, useEffect } from 'react'
import { X, Plus, Trash2, GitBranch, Shuffle, AlertTriangle, Repeat, Filter, SplitSquareHorizontal, Columns, CheckSquare, Variable, Database, GitMerge, Clock, Globe, Bell, ShieldAlert, RotateCcw, UserCheck, Search, FileText, Archive, FolderOpen, HardDrive, Layers, Radio, Inbox, Hash, CheckCircle, ClipboardList, Bot, MessageSquare, Tag } from 'lucide-react'
import type { SwitchCase } from '../../types'

// ─── Types ───────────────────────────────────────────────────────────────────

export type NodeConfig = Record<string, any>

export interface ConfigPanelProps {
  nodeId: string
  nodeType: string
  label: string
  config: NodeConfig
  onSave: (nodeId: string, label: string, config: NodeConfig) => void
  onClose: () => void
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function uid() {
  return `case-${Math.random().toString(36).slice(2, 8)}`
}

// ─── IF Config ───────────────────────────────────────────────────────────────

function IfConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1.5">
          Condition Expression <span className="text-red-500">*</span>
        </label>
        <textarea
          value={config.condition || ''}
          onChange={e => onChange({ ...config, condition: e.target.value })}
          rows={3}
          placeholder='e.g. status == "success" and count > 0'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400 placeholder:text-gray-300"
        />
        <p className="text-[10px] text-gray-400 mt-1">
          Supports: ==, !=, &lt;, &gt;, &lt;=, &gt;=, and, or, not, in, string methods
        </p>
      </div>

      <div className="rounded-lg border border-amber-100 bg-amber-50 p-3 space-y-1.5">
        <p className="text-xs font-semibold text-amber-700 flex items-center gap-1.5">
          <GitBranch className="w-3 h-3" /> Output Branches
        </p>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-green-500" />
          <span className="text-xs text-gray-600"><strong>TRUE</strong> — right top handle (green)</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-red-500" />
          <span className="text-xs text-gray-600"><strong>FALSE</strong> — right bottom handle (red)</span>
        </div>
      </div>
    </div>
  )
}

// ─── SWITCH Config ───────────────────────────────────────────────────────────

function SwitchConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const cases: SwitchCase[] = config.cases ?? []

  const addCase = () => {
    onChange({ ...config, cases: [...cases, { id: uid(), label: '', value: '' }] })
  }

  const removeCase = (id: string) => {
    onChange({ ...config, cases: cases.filter(c => c.id !== id) })
  }

  const updateCase = (id: string, field: keyof SwitchCase, value: string) => {
    onChange({ ...config, cases: cases.map(c => c.id === id ? { ...c, [field]: value } : c) })
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1.5">
          Switch Expression <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={config.expression || ''}
          onChange={e => onChange({ ...config, expression: e.target.value })}
          placeholder='e.g. country or status_code'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400 placeholder:text-gray-300"
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-xs font-semibold text-gray-700">Cases</label>
          <button
            type="button"
            onClick={addCase}
            className="flex items-center gap-1 text-[11px] text-purple-600 hover:text-purple-700 font-medium"
          >
            <Plus className="w-3 h-3" /> Add case
          </button>
        </div>

        <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
          {cases.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-3">No cases yet — add one above</p>
          )}
          {cases.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2 bg-gray-50 rounded-lg p-2">
              <span className="text-[10px] text-gray-400 w-4 shrink-0 text-center">{i + 1}</span>
              <input
                type="text"
                value={c.label}
                onChange={e => updateCase(c.id, 'label', e.target.value)}
                placeholder="Label"
                className="w-20 px-2 py-1 text-xs border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-purple-400"
              />
              <span className="text-[10px] text-gray-400">=</span>
              <input
                type="text"
                value={c.value}
                onChange={e => updateCase(c.id, 'value', e.target.value)}
                placeholder="Value"
                className="flex-1 px-2 py-1 text-xs font-mono border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-purple-400"
              />
              <button
                type="button"
                onClick={() => removeCase(c.id)}
                className="text-gray-300 hover:text-red-500 transition-colors shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-2 flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-1.5">
          <span className="text-[10px] text-gray-500 font-medium">Default</span>
          <span className="text-[10px] text-gray-400 flex-1">— runs when no case matches (gray handle)</span>
        </div>
      </div>
    </div>
  )
}

// ─── FAIL Config ─────────────────────────────────────────────────────────────

function FailConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1.5">Error Message</label>
        <textarea
          value={config.error_message || ''}
          onChange={e => onChange({ ...config, error_message: e.target.value })}
          rows={3}
          placeholder="Describe why execution failed..."
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-red-400/30 focus:border-red-400 placeholder:text-gray-300"
        />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1.5">Error Code</label>
        <input
          type="text"
          value={config.error_code || ''}
          onChange={e => onChange({ ...config, error_code: e.target.value })}
          placeholder="e.g. VALIDATION_FAILED"
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-400/30 focus:border-red-400 placeholder:text-gray-300"
        />
      </div>
      <div className="rounded-lg border border-red-100 bg-red-50 p-3">
        <p className="text-xs text-red-600">
          This node explicitly terminates the workflow. Downstream nodes can still run with an <code className="font-mono">on_failure</code> edge condition.
        </p>
      </div>
    </div>
  )
}

// ─── ForEach Config ──────────────────────────────────────────────────────────

function ForEachConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Items Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.items_var || ''} onChange={e => onChange({ ...config, items_var: e.target.value })}
          placeholder="e.g. items" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400/30 focus:border-green-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Variable name containing the list to iterate over</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Item Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.item_var || ''} onChange={e => onChange({ ...config, item_var: e.target.value })}
          placeholder="e.g. item" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400/30 focus:border-green-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Variable name set to current item for downstream nodes</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Max Iterations</label>
        <input type="number" min={1} value={config.max_iterations || ''} onChange={e => onChange({ ...config, max_iterations: parseInt(e.target.value) || undefined })}
          placeholder="Unlimited" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400/30 focus:border-green-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Until Config ─────────────────────────────────────────────────────────────

function UntilConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Exit Condition <span className="text-red-500">*</span></label>
        <textarea value={config.condition || ''} onChange={e => onChange({ ...config, condition: e.target.value })} rows={3}
          placeholder='e.g. retry_count >= 3 or status == "done"'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-cyan-400/30 focus:border-cyan-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">When true → EXIT branch; when false → LOOP branch</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Max Iterations</label>
        <input type="number" min={1} value={config.max_iterations || ''} onChange={e => onChange({ ...config, max_iterations: parseInt(e.target.value) || undefined })}
          placeholder="Unlimited" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400/30 focus:border-cyan-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Filter Config ───────────────────────────────────────────────────────────

function FilterConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Input Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.input_var || ''} onChange={e => onChange({ ...config, input_var: e.target.value })}
          placeholder="e.g. items" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. filtered" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Filter Condition <span className="text-red-500">*</span></label>
        <textarea value={config.condition || ''} onChange={e => onChange({ ...config, condition: e.target.value })} rows={2}
          placeholder='e.g. item > 0 or item["active"] == True'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Use <code className="font-mono">item</code> to reference the current element</p>
      </div>
    </div>
  )
}

// ─── Conditional Split Config ────────────────────────────────────────────────

function SplitConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Condition <span className="text-red-500">*</span></label>
        <textarea value={config.condition || ''} onChange={e => onChange({ ...config, condition: e.target.value })} rows={3}
          placeholder='e.g. status == "ready"'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-orange-400/30 focus:border-orange-400 placeholder:text-gray-300" />
      </div>
      <div className="rounded-lg border border-orange-100 bg-orange-50 p-3 space-y-1.5">
        <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-green-500" /><span className="text-xs text-gray-600"><strong>TRUE</strong> branch</span></div>
        <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-500" /><span className="text-xs text-gray-600"><strong>FALSE</strong> branch</span></div>
      </div>
    </div>
  )
}

// ─── Derive Column Config ─────────────────────────────────────────────────────

function DeriveConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Expression <span className="text-red-500">*</span></label>
        <textarea value={config.expression || ''} onChange={e => onChange({ ...config, expression: e.target.value })} rows={3}
          placeholder='e.g. price * qty * (1 - discount)'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-sky-400/30 focus:border-sky-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. total" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-400/30 focus:border-sky-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Validate Config ──────────────────────────────────────────────────────────

interface ValidationRule { expression: string; message: string }

function ValidateConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const rules: ValidationRule[] = config.rules ?? []

  const addRule = () => onChange({ ...config, rules: [...rules, { expression: '', message: '' }] })
  const removeRule = (i: number) => onChange({ ...config, rules: rules.filter((_, idx) => idx !== i) })
  const updateRule = (i: number, field: keyof ValidationRule, value: string) =>
    onChange({ ...config, rules: rules.map((r, idx) => idx === i ? { ...r, [field]: value } : r) })

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-gray-700">Rules</label>
        <button type="button" onClick={addRule} className="flex items-center gap-1 text-[11px] text-indigo-600 hover:text-indigo-700 font-medium">
          <Plus className="w-3 h-3" /> Add rule
        </button>
      </div>
      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
        {rules.length === 0 && <p className="text-xs text-gray-400 text-center py-3">No rules — add one above</p>}
        {rules.map((r, i) => (
          <div key={i} className="bg-gray-50 rounded-lg p-2 space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input type="text" value={r.expression} onChange={e => updateRule(i, 'expression', e.target.value)}
                placeholder='e.g. age >= 18' className="flex-1 px-2 py-1 text-xs font-mono border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-400" />
              <button type="button" onClick={() => removeRule(i)} className="text-gray-300 hover:text-red-500 transition-colors"><Trash2 className="w-3 h-3" /></button>
            </div>
            <input type="text" value={r.message} onChange={e => updateRule(i, 'message', e.target.value)}
              placeholder="Failure message" className="w-full px-2 py-1 text-xs border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-400" />
          </div>
        ))}
      </div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={config.stop_on_first_failure ?? false}
          onChange={e => onChange({ ...config, stop_on_first_failure: e.target.checked })}
          className="w-3.5 h-3.5 rounded border-gray-300 text-indigo-600" />
        <span className="text-xs text-gray-600">Stop on first failure</span>
      </label>
    </div>
  )
}

// ─── Set Var Config ───────────────────────────────────────────────────────────

function SetVarConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Variable Name <span className="text-red-500">*</span></label>
        <input type="text" value={config.var_name || ''} onChange={e => onChange({ ...config, var_name: e.target.value })}
          placeholder="e.g. counter" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400/30 focus:border-violet-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Value Expression <span className="text-red-500">*</span></label>
        <textarea value={config.value_expr || ''} onChange={e => onChange({ ...config, value_expr: e.target.value })} rows={3}
          placeholder='e.g. 0 or "hello" or count + 1'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-violet-400/30 focus:border-violet-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Can reference other variables in the expression</p>
      </div>
    </div>
  )
}

// ─── Get Var Config ───────────────────────────────────────────────────────────

function GetVarConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Variable Name <span className="text-red-500">*</span></label>
        <input type="text" value={config.var_name || ''} onChange={e => onChange({ ...config, var_name: e.target.value })}
          placeholder="e.g. counter" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-400/30 focus:border-pink-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">The variable value will be stored in node results</p>
      </div>
    </div>
  )
}

// ─── Fork Config ─────────────────────────────────────────────────────────────

function ForkConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const branches: Array<{ id: string; label: string }> = config.branches ?? [{ id: 'b1', label: 'Branch A' }, { id: 'b2', label: 'Branch B' }]

  const addBranch = () => {
    const id = `b${branches.length + 1}`
    onChange({ ...config, branches: [...branches, { id, label: `Branch ${String.fromCharCode(65 + branches.length)}` }] })
  }
  const removeBranch = (i: number) => onChange({ ...config, branches: branches.filter((_, idx) => idx !== i) })
  const updateBranch = (i: number, field: 'id' | 'label', value: string) =>
    onChange({ ...config, branches: branches.map((b, idx) => idx === i ? { ...b, [field]: value } : b) })

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-gray-700">Parallel Branches</label>
        <button type="button" onClick={addBranch} className="flex items-center gap-1 text-[11px] text-blue-600 hover:text-blue-700 font-medium">
          <Plus className="w-3 h-3" /> Add branch
        </button>
      </div>
      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
        {branches.map((b, i) => (
          <div key={i} className="flex items-center gap-2 bg-gray-50 rounded-lg p-2">
            <input type="text" value={b.id} onChange={e => updateBranch(i, 'id', e.target.value)}
              placeholder="id" className="w-16 px-2 py-1 text-xs font-mono border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-400" />
            <input type="text" value={b.label} onChange={e => updateBranch(i, 'label', e.target.value)}
              placeholder="Label" className="flex-1 px-2 py-1 text-xs border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-400" />
            <button type="button" onClick={() => removeBranch(i)} className="text-gray-300 hover:text-red-500 transition-colors">
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
      <p className="text-[10px] text-gray-400">Each branch id becomes a source handle on the node</p>
    </div>
  )
}

// ─── Join Config ──────────────────────────────────────────────────────────────

function JoinConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Required Branch IDs</label>
        <input type="text" value={(config.required_branches ?? []).join(', ')}
          onChange={e => onChange({ ...config, required_branches: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
          placeholder="e.g. b1, b2" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/30 focus:border-blue-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Comma-separated branch ids to wait for</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Join Mode</label>
        <select value={config.join_mode ?? 'all'} onChange={e => onChange({ ...config, join_mode: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/30 focus:border-blue-400">
          <option value="all">All branches must complete</option>
          <option value="any">Any branch completing is enough</option>
        </select>
      </div>
    </div>
  )
}

// ─── Delay Config ─────────────────────────────────────────────────────────────

function DelayConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const unit = config._unit ?? 'seconds'
  const displayValue = unit === 'minutes' ? Math.round((config.duration_seconds ?? 60) / 60) : (config.duration_seconds ?? 1)

  const handleChange = (val: number, u: string) => {
    const seconds = u === 'minutes' ? val * 60 : val
    onChange({ ...config, duration_seconds: seconds, _unit: u })
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="flex-1">
          <label className="block text-xs font-semibold text-gray-700 mb-1">Duration <span className="text-red-500">*</span></label>
          <input type="number" min={1} value={displayValue}
            onChange={e => handleChange(parseInt(e.target.value) || 1, unit)}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-400/30 focus:border-gray-400" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Unit</label>
          <select value={unit} onChange={e => handleChange(displayValue, e.target.value)}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-400/30 focus:border-gray-400">
            <option value="seconds">Seconds</option>
            <option value="minutes">Minutes</option>
          </select>
        </div>
      </div>
      <p className="text-[10px] text-gray-400">Will pause workflow execution for {config.duration_seconds ?? 1} seconds</p>
    </div>
  )
}

// ─── Webhook Config ───────────────────────────────────────────────────────────

function WebhookConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const headers: Record<string, string> = config.headers ?? {}

  const addHeader = () => onChange({ ...config, headers: { ...headers, '': '' } })
  const updateHeader = (oldKey: string, newKey: string, value: string) => {
    const h = { ...headers }
    if (oldKey !== newKey) delete h[oldKey]
    h[newKey] = value
    onChange({ ...config, headers: h })
  }
  const removeHeader = (key: string) => {
    const h = { ...headers }
    delete h[key]
    onChange({ ...config, headers: h })
  }

  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">URL <span className="text-red-500">*</span></label>
        <input type="text" value={config.url || ''} onChange={e => onChange({ ...config, url: e.target.value })}
          placeholder="https://example.com/webhook" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Method</label>
        <select value={config.method ?? 'POST'} onChange={e => onChange({ ...config, method: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-400">
          <option>GET</option><option>POST</option><option>PUT</option>
        </select>
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-semibold text-gray-700">Headers</label>
          <button type="button" onClick={addHeader} className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-700 font-medium"><Plus className="w-3 h-3" /> Add</button>
        </div>
        <div className="space-y-1.5 max-h-28 overflow-y-auto">
          {Object.entries(headers).map(([k, v], i) => (
            <div key={i} className="flex gap-1.5 items-center">
              <input type="text" value={k} onChange={e => updateHeader(k, e.target.value, v)} placeholder="Header" className="w-24 px-2 py-1 text-xs border border-gray-200 rounded focus:outline-none" />
              <input type="text" value={v} onChange={e => updateHeader(k, k, e.target.value)} placeholder="Value" className="flex-1 px-2 py-1 text-xs border border-gray-200 rounded focus:outline-none" />
              <button type="button" onClick={() => removeHeader(k)} className="text-gray-300 hover:text-red-500"><Trash2 className="w-3 h-3" /></button>
            </div>
          ))}
        </div>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Body Expression</label>
        <textarea value={config.body_expr || ''} onChange={e => onChange({ ...config, body_expr: e.target.value })} rows={2}
          placeholder='e.g. {"status": status, "count": count}'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Response Variable</label>
        <input type="text" value={config.response_var || ''} onChange={e => onChange({ ...config, response_var: e.target.value })}
          placeholder="e.g. webhook_response" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Notify Config ────────────────────────────────────────────────────────────

function NotifyConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const channel = config.channel ?? 'log'
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Message Expression <span className="text-red-500">*</span></label>
        <textarea value={config.message_expr || ''} onChange={e => onChange({ ...config, message_expr: e.target.value })} rows={3}
          placeholder='"Job " + job_name + " completed"'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-yellow-400/30 focus:border-yellow-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Channel</label>
        <select value={channel} onChange={e => onChange({ ...config, channel: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-400/30 focus:border-yellow-400">
          <option value="log">Log (console)</option>
          <option value="webhook">Webhook URL</option>
        </select>
      </div>
      {channel === 'webhook' && (
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Webhook URL</label>
          <input type="text" value={config.webhook_url || ''} onChange={e => onChange({ ...config, webhook_url: e.target.value })}
            placeholder="https://hooks.example.com/notify" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-400/30 focus:border-yellow-400 placeholder:text-gray-300" />
        </div>
      )}
    </div>
  )
}

// ─── TryCatch Config ──────────────────────────────────────────────────────────

function TryCatchConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Watch Node IDs</label>
        <input type="text" value={(config.watch_nodes ?? []).join(', ')}
          onChange={e => onChange({ ...config, watch_nodes: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
          placeholder="e.g. node-1, node-2" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400/30 focus:border-orange-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Comma-separated node IDs to monitor for failure</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Catch Variable</label>
        <input type="text" value={config.catch_var || ''} onChange={e => onChange({ ...config, catch_var: e.target.value })}
          placeholder="e.g. error_message" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-400/30 focus:border-orange-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Variable set to failure info when catch branch fires</p>
      </div>
      <div className="rounded-lg border border-orange-100 bg-orange-50 p-3 space-y-1">
        <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-green-500" /><span className="text-xs text-gray-600"><strong>TRY</strong> — start the try branch</span></div>
        <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-red-500" /><span className="text-xs text-gray-600"><strong>CATCH</strong> — any watch node failed</span></div>
        <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-gray-400" /><span className="text-xs text-gray-600"><strong>DONE</strong> — all watch nodes succeeded</span></div>
      </div>
    </div>
  )
}

// ─── RetryWrapper Config ──────────────────────────────────────────────────────

function RetryWrapperConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Watch Node ID <span className="text-red-500">*</span></label>
        <input type="text" value={config.watch_node || ''} onChange={e => onChange({ ...config, watch_node: e.target.value })}
          placeholder="e.g. node-job-123" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Max Retries</label>
        <input type="number" min={1} max={10} value={config.max_retries ?? 3} onChange={e => onChange({ ...config, max_retries: parseInt(e.target.value) || 3 })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Retry Delay (seconds)</label>
        <input type="number" min={0} value={config.retry_delay ?? 5} onChange={e => onChange({ ...config, retry_delay: parseInt(e.target.value) || 0 })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400" />
      </div>
    </div>
  )
}

// ─── Panel ───────────────────────────────────────────────────────────────────

// ─── Approve Config ───────────────────────────────────────────────────────────

function ApproveConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Approvers</label>
        <input type="text" value={(config.approvers ?? []).join(', ')}
          onChange={e => onChange({ ...config, approvers: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
          placeholder="e.g. alice, bob" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-400/30 focus:border-yellow-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Comma-separated usernames</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Timeout (hours)</label>
        <input type="number" min={1} value={config.timeout_hours ?? ''}
          onChange={e => onChange({ ...config, timeout_hours: parseInt(e.target.value) || undefined })}
          placeholder="24" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-400/30 focus:border-yellow-400 placeholder:text-gray-300" />
      </div>
      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={config.auto_approve_on_timeout ?? false}
          onChange={e => onChange({ ...config, auto_approve_on_timeout: e.target.checked })}
          className="w-3.5 h-3.5 rounded border-gray-300 text-yellow-600" />
        <span className="text-xs text-gray-600">Auto-approve on timeout</span>
      </label>
    </div>
  )
}

// ─── Merge Config ─────────────────────────────────────────────────────────────

function MergeConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const vars: string[] = config.source_vars ?? []
  const addVar = () => onChange({ ...config, source_vars: [...vars, ''] })
  const removeVar = (i: number) => onChange({ ...config, source_vars: vars.filter((_, idx) => idx !== i) })
  const updateVar = (i: number, val: string) => onChange({ ...config, source_vars: vars.map((v, idx) => idx === i ? val : v) })

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-gray-700">Source Variables</label>
        <button type="button" onClick={addVar} className="flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-700 font-medium">
          <Plus className="w-3 h-3" /> Add var
        </button>
      </div>
      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
        {vars.length === 0 && <p className="text-xs text-gray-400 text-center py-2">No variables — add one above</p>}
        {vars.map((v, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="text" value={v} onChange={e => updateVar(i, e.target.value)}
              placeholder="var_name" className="flex-1 px-2 py-1 text-xs font-mono border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-slate-400" />
            <button type="button" onClick={() => removeVar(i)} className="text-gray-300 hover:text-red-500 transition-colors"><Trash2 className="w-3 h-3" /></button>
          </div>
        ))}
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''}
          onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. merged" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Timer Config ─────────────────────────────────────────────────────────────

function TimerConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Wait Until Expression</label>
        <textarea value={config.wait_until_expr || ''} onChange={e => onChange({ ...config, wait_until_expr: e.target.value })} rows={2}
          placeholder='e.g. "2026-12-31T00:00:00"'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-indigo-400/30 focus:border-indigo-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">ISO datetime string or epoch expression</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Poll Interval (seconds)</label>
        <input type="number" min={1} value={config.poll_interval ?? ''}
          onChange={e => onChange({ ...config, poll_interval: parseInt(e.target.value) || 1 })}
          placeholder="1" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400/30 focus:border-indigo-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── JSONPath Config ──────────────────────────────────────────────────────────

function JSONPathConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Input Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.input_var || ''} onChange={e => onChange({ ...config, input_var: e.target.value })}
          placeholder="e.g. response" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400/30 focus:border-cyan-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Path <span className="text-red-500">*</span></label>
        <input type="text" value={config.path || ''} onChange={e => onChange({ ...config, path: e.target.value })}
          placeholder="e.g. data.items[0].name" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400/30 focus:border-cyan-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Dot-notation with bracket support: data.items[0].field</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. result" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-400/30 focus:border-cyan-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Template Config ──────────────────────────────────────────────────────────

function TemplateConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Template Expression <span className="text-red-500">*</span></label>
        <textarea value={config.template_expr || ''} onChange={e => onChange({ ...config, template_expr: e.target.value })} rows={4}
          placeholder='e.g. Hello {name}, your order {order_id} is ready!'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-lime-400/30 focus:border-lime-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Use {'{var_name}'} to interpolate variables</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. rendered" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-lime-400/30 focus:border-lime-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Map Transform Config ─────────────────────────────────────────────────────

function MapTransformConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Input Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.input_var || ''} onChange={e => onChange({ ...config, input_var: e.target.value })}
          placeholder="e.g. items" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Item Expression <span className="text-red-500">*</span></label>
        <textarea value={config.item_expr || ''} onChange={e => onChange({ ...config, item_expr: e.target.value })} rows={2}
          placeholder='e.g. item * 2 or item["price"] * 1.1'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Use <code className="font-mono">item</code> to reference the current element</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. mapped" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400/30 focus:border-emerald-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Reduce Transform Config ──────────────────────────────────────────────────

function ReduceTransformConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Input Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.input_var || ''} onChange={e => onChange({ ...config, input_var: e.target.value })}
          placeholder="e.g. items" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Accumulator Expression <span className="text-red-500">*</span></label>
        <textarea value={config.accumulator_expr || ''} onChange={e => onChange({ ...config, accumulator_expr: e.target.value })} rows={2}
          placeholder='e.g. acc + item or acc + item["amount"]'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Use <code className="font-mono">acc</code> (accumulator) and <code className="font-mono">item</code></p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Initial Value</label>
        <input type="text" value={config.initial_value ?? ''}
          onChange={e => { const v = e.target.value; const n = Number(v); onChange({ ...config, initial_value: !isNaN(n) && v !== '' ? n : v }) }}
          placeholder="0" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. total" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400/30 focus:border-teal-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── DB Query Config ──────────────────────────────────────────────────────────

function DBQueryConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Connection Variable</label>
        <input type="text" value={config.connection_var || ''} onChange={e => onChange({ ...config, connection_var: e.target.value })}
          placeholder="e.g. db_url" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/30 focus:border-blue-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Query Expression <span className="text-red-500">*</span></label>
        <textarea value={config.query_expr || ''} onChange={e => onChange({ ...config, query_expr: e.target.value })} rows={3}
          placeholder='e.g. "SELECT * FROM users WHERE id = " + str(user_id)'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-400/30 focus:border-blue-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Mode</label>
        <select value={config.mode ?? 'fetchall'} onChange={e => onChange({ ...config, mode: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/30 focus:border-blue-400">
          <option value="fetchall">fetchall — return all rows</option>
          <option value="fetchone">fetchone — return first row</option>
          <option value="execute">execute — run without returning rows</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable</label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. query_result" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/30 focus:border-blue-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── File Op Config ───────────────────────────────────────────────────────────

function FileOpConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const op = config.operation ?? 'read'
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Operation <span className="text-red-500">*</span></label>
        <select value={op} onChange={e => onChange({ ...config, operation: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-400/30 focus:border-stone-400">
          <option value="read">read</option>
          <option value="write">write</option>
          <option value="append">append</option>
          <option value="exists">exists</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Path Expression <span className="text-red-500">*</span></label>
        <textarea value={config.path_expr || ''} onChange={e => onChange({ ...config, path_expr: e.target.value })} rows={2}
          placeholder='e.g. "/data/" + filename'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-stone-400/30 focus:border-stone-400 placeholder:text-gray-300" />
      </div>
      {(op === 'write' || op === 'append') && (
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Content Expression</label>
          <textarea value={config.content_expr || ''} onChange={e => onChange({ ...config, content_expr: e.target.value })} rows={2}
            placeholder='e.g. json_data or "line 1\nline 2"'
            className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-stone-400/30 focus:border-stone-400 placeholder:text-gray-300" />
        </div>
      )}
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable</label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. file_content" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-400/30 focus:border-stone-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Encoding</label>
        <input type="text" value={config.encoding || ''} onChange={e => onChange({ ...config, encoding: e.target.value })}
          placeholder="utf-8" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-400/30 focus:border-stone-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Cache Op Config ──────────────────────────────────────────────────────────

function CacheOpConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const op = config.operation ?? 'get'
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Operation <span className="text-red-500">*</span></label>
        <select value={op} onChange={e => onChange({ ...config, operation: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400">
          <option value="get">get</option>
          <option value="set">set</option>
          <option value="delete">delete</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Key Expression <span className="text-red-500">*</span></label>
        <textarea value={config.key_expr || ''} onChange={e => onChange({ ...config, key_expr: e.target.value })} rows={2}
          placeholder='e.g. "user:" + str(user_id)'
          className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400 placeholder:text-gray-300" />
      </div>
      {op === 'set' && (
        <>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Value Expression</label>
            <textarea value={config.value_expr || ''} onChange={e => onChange({ ...config, value_expr: e.target.value })} rows={2}
              placeholder='e.g. user_data or count + 1'
              className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400 placeholder:text-gray-300" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">TTL (seconds)</label>
            <input type="number" min={1} value={config.ttl ?? ''}
              onChange={e => onChange({ ...config, ttl: parseInt(e.target.value) || 300 })}
              placeholder="300" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400 placeholder:text-gray-300" />
          </div>
        </>
      )}
      {op === 'get' && (
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable</label>
          <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
            placeholder="e.g. cached_value" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400 placeholder:text-gray-300" />
        </div>
      )}
    </div>
  )
}

// ─── Phase 12: Subflow / Events ──────────────────────────────────────────────

function SubflowConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const inputVars: Array<{local: string; child: string}> = Object.entries(config.input_vars || {}).map(([local, child]) => ({ local, child: child as string }))
  const setInputVars = (pairs: Array<{local: string; child: string}>) => {
    const obj: Record<string,string> = {}
    pairs.forEach(p => { if (p.local) obj[p.local] = p.child })
    onChange({ ...config, input_vars: obj })
  }
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Workflow ID <span className="text-red-500">*</span></label>
        <input type="number" min={1} value={config.workflow_id || ''} onChange={e => onChange({ ...config, workflow_id: parseInt(e.target.value) || undefined })}
          placeholder="e.g. 5" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/30 focus:border-blue-500 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Input Variables</label>
        <p className="text-[10px] text-gray-400 mb-1">Map local variable names to child workflow variable names</p>
        {inputVars.map((p, i) => (
          <div key={i} className="flex gap-1 mb-1">
            <input value={p.local} onChange={e => { const n=[...inputVars]; n[i]={...n[i],local:e.target.value}; setInputVars(n) }}
              placeholder="local var" className="flex-1 px-2 py-1.5 text-xs font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400" />
            <span className="text-gray-400 self-center">→</span>
            <input value={p.child} onChange={e => { const n=[...inputVars]; n[i]={...n[i],child:e.target.value}; setInputVars(n) }}
              placeholder="child var" className="flex-1 px-2 py-1.5 text-xs font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400" />
            <button onClick={() => setInputVars(inputVars.filter((_,j) => j!==i))} className="text-red-400 hover:text-red-600 px-1"><Trash2 className="w-3 h-3" /></button>
          </div>
        ))}
        <button onClick={() => setInputVars([...inputVars, {local:'',child:''}])}
          className="mt-1 flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700">
          <Plus className="w-3 h-3" /> Add mapping
        </button>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable</label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. sub_result" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/30 focus:border-blue-500 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

function EmitEventConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Event Name Expression <span className="text-red-500">*</span></label>
        <input type="text" value={config.event_name_expr || ''} onChange={e => onChange({ ...config, event_name_expr: e.target.value })}
          placeholder='e.g. "order.completed"' className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-fuchsia-400/30 focus:border-fuchsia-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Payload Expression</label>
        <textarea value={config.payload_expr || ''} onChange={e => onChange({ ...config, payload_expr: e.target.value })}
          rows={3} placeholder='e.g. {"order_id": order_id}' className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-fuchsia-400/30 focus:border-fuchsia-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

function WaitEventConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Event Name Expression <span className="text-red-500">*</span></label>
        <input type="text" value={config.event_name_expr || ''} onChange={e => onChange({ ...config, event_name_expr: e.target.value })}
          placeholder='e.g. "order.completed"' className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-fuchsia-400/30 focus:border-fuchsia-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Timeout (seconds)</label>
        <input type="number" min={1} value={config.timeout_seconds ?? 30} onChange={e => onChange({ ...config, timeout_seconds: parseInt(e.target.value) || 30 })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-fuchsia-400/30 focus:border-fuchsia-400" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable</label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. event_payload" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-fuchsia-400/30 focus:border-fuchsia-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Phase 13: Metrics / Audit ────────────────────────────────────────────────

function CounterConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Counter Name Expression <span className="text-red-500">*</span></label>
        <input type="text" value={config.counter_name_expr || ''} onChange={e => onChange({ ...config, counter_name_expr: e.target.value })}
          placeholder='e.g. "processed_items"' className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-400/30 focus:border-rose-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Increment Expression</label>
        <input type="text" value={config.increment_expr || '1'} onChange={e => onChange({ ...config, increment_expr: e.target.value })}
          placeholder="1" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-400/30 focus:border-rose-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable (optional)</label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. counter_value" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-rose-400/30 focus:border-rose-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

function CheckpointConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Label Expression</label>
        <input type="text" value={config.label_expr || ''} onChange={e => onChange({ ...config, label_expr: e.target.value })}
          placeholder='e.g. "step_1_complete"' className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400/30 focus:border-green-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Variables to Snapshot</label>
        <input type="text" value={Array.isArray(config.data_vars) ? config.data_vars.join(', ') : (config.data_vars || '')}
          onChange={e => onChange({ ...config, data_vars: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
          placeholder="e.g. order_id, total, status" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400/30 focus:border-green-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Comma-separated variable names</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Checkpoint ID</label>
        <input type="text" value={config.checkpoint_id || ''} onChange={e => onChange({ ...config, checkpoint_id: e.target.value })}
          placeholder="e.g. cp_step_1" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-400/30 focus:border-green-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

function AuditLogConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Message Expression <span className="text-red-500">*</span></label>
        <textarea value={config.message_expr || ''} onChange={e => onChange({ ...config, message_expr: e.target.value })}
          rows={3} placeholder='e.g. "Order " + order_id + " processed"' className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Level</label>
        <select value={config.level || 'info'} onChange={e => onChange({ ...config, level: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-400">
          <option value="info">Info</option>
          <option value="warning">Warning</option>
          <option value="error">Error</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Include Variables</label>
        <input type="text" value={Array.isArray(config.include_vars) ? config.include_vars.join(', ') : (config.include_vars || '')}
          onChange={e => onChange({ ...config, include_vars: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })}
          placeholder="e.g. order_id, status" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-400/30 focus:border-slate-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Comma-separated variable names to include in log</p>
      </div>
    </div>
  )
}

// ─── Phase 14: AI / LLM ──────────────────────────────────────────────────────

function LLMCallConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Model</label>
        <select value={config.model || 'claude-haiku-5-5'} onChange={e => onChange({ ...config, model: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-500">
          <option value="claude-haiku-5-5">Claude Haiku 5.5 (fastest)</option>
          <option value="claude-sonnet-5-5">Claude Sonnet 5.5 (balanced)</option>
          <option value="claude-opus-5-5">Claude Opus 5.5 (most capable)</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Prompt Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.prompt_var || ''} onChange={e => onChange({ ...config, prompt_var: e.target.value })}
          placeholder="e.g. user_prompt" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-500 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Variable holding the user message text</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">System Expression</label>
        <textarea value={config.system_expr || ''} onChange={e => onChange({ ...config, system_expr: e.target.value })}
          rows={2} placeholder='"You are a helpful assistant."' className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-500 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Max Tokens</label>
        <input type="number" min={1} max={8192} value={config.max_tokens ?? 1024} onChange={e => onChange({ ...config, max_tokens: parseInt(e.target.value) || 1024 })}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-500" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. llm_response" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-500 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">API Key Variable</label>
        <input type="text" value={config.api_key_var || ''} onChange={e => onChange({ ...config, api_key_var: e.target.value })}
          placeholder="e.g. anthropic_key (optional)" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-500 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Variable with API key, or set ANTHROPIC_API_KEY env var</p>
      </div>
    </div>
  )
}

function PromptTemplateConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Template <span className="text-red-500">*</span></label>
        <textarea value={config.template_expr || ''} onChange={e => onChange({ ...config, template_expr: e.target.value })}
          rows={5} placeholder="Analyze the following: {document}\n\nFocus on: {focus_area}" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-violet-400/30 focus:border-violet-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Use {'{var_name}'} to insert variable values</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. prompt" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-400/30 focus:border-violet-400 placeholder:text-gray-300" />
      </div>
      <div className="flex items-center gap-2">
        <input type="checkbox" id="pt-trim" checked={config.trim !== false} onChange={e => onChange({ ...config, trim: e.target.checked })} className="rounded border-gray-300" />
        <label htmlFor="pt-trim" className="text-xs text-gray-700">Trim whitespace</label>
      </div>
    </div>
  )
}

function ClassifierConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const classes: Array<{label: string; condition_expr: string}> = config.classes || []
  const setClasses = (cls: typeof classes) => onChange({ ...config, classes: cls })
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Input Variable <span className="text-red-500">*</span></label>
        <input type="text" value={config.input_var || ''} onChange={e => onChange({ ...config, input_var: e.target.value })}
          placeholder="e.g. text_input" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400 placeholder:text-gray-300" />
        <p className="text-[10px] text-gray-400 mt-1">Available as <code className="font-mono">input</code> in condition expressions</p>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-2">Classes</label>
        {classes.map((cls, i) => (
          <div key={i} className="mb-2 p-2 rounded-lg border border-gray-200 bg-gray-50 space-y-1.5">
            <div className="flex items-center gap-1">
              <input value={cls.label} onChange={e => { const n=[...classes]; n[i]={...n[i],label:e.target.value}; setClasses(n) }}
                placeholder="Class label (e.g. positive)" className="flex-1 px-2 py-1 text-xs font-mono border border-gray-200 rounded focus:outline-none focus:ring-1 focus:ring-purple-400" />
              <button onClick={() => setClasses(classes.filter((_,j) => j!==i))} className="text-red-400 hover:text-red-600 px-1"><Trash2 className="w-3 h-3" /></button>
            </div>
            <textarea value={cls.condition_expr} onChange={e => { const n=[...classes]; n[i]={...n[i],condition_expr:e.target.value}; setClasses(n) }}
              rows={2} placeholder='e.g. "positive" in input.lower()' className="w-full px-2 py-1 text-xs font-mono border border-gray-200 rounded resize-none focus:outline-none focus:ring-1 focus:ring-purple-400 placeholder:text-gray-300" />
          </div>
        ))}
        <button onClick={() => setClasses([...classes, {label:'',condition_expr:''}])}
          className="mt-1 flex items-center gap-1 text-xs text-purple-600 hover:text-purple-700">
          <Plus className="w-3 h-3" /> Add class
        </button>
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Output Variable</label>
        <input type="text" value={config.output_var || ''} onChange={e => onChange({ ...config, output_var: e.target.value })}
          placeholder="e.g. class" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Default Class</label>
        <input type="text" value={config.default_class || 'default'} onChange={e => onChange({ ...config, default_class: e.target.value })}
          placeholder="default" className="w-full px-3 py-2 text-sm font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-400/30 focus:border-purple-400 placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Phase 15: Canvas Enhancement Configs ────────────────────────────────────

function GroupConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const colors = ['blue', 'green', 'purple', 'amber', 'red', 'gray']
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Group Label</label>
        <input type="text" value={config.label || ''} onChange={e => onChange({ ...config, label: e.target.value })}
          placeholder="e.g. Data Processing" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400/30 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1.5">Color</label>
        <div className="flex gap-2 flex-wrap">
          {colors.map(c => (
            <button key={c} onClick={() => onChange({ ...config, color: c })}
              className={`px-2 py-1 text-xs rounded-md border capitalize ${config.color === c ? 'ring-2 ring-blue-400' : 'border-gray-200 hover:bg-gray-50'}`}>
              {c}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function StickyConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  const colors = ['yellow', 'blue', 'green', 'pink']
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Note Text</label>
        <textarea value={config.text || ''} onChange={e => onChange({ ...config, text: e.target.value })}
          rows={5} placeholder="Enter your note here…"
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-yellow-400/30 resize-none placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1.5">Color</label>
        <div className="flex gap-2">
          {colors.map(c => (
            <button key={c} onClick={() => onChange({ ...config, color: c })}
              className={`px-2 py-1 text-xs rounded-md border capitalize ${config.color === c ? 'ring-2 ring-yellow-400' : 'border-gray-200 hover:bg-gray-50'}`}>
              {c}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function BreakpointConfig({ config, onChange }: { config: NodeConfig; onChange: (c: NodeConfig) => void }) {
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Breakpoint Label</label>
        <input type="text" value={config.label || ''} onChange={e => onChange({ ...config, label: e.target.value })}
          placeholder="e.g. Debug checkpoint" className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-400/30 placeholder:text-gray-300" />
      </div>
      <div>
        <label className="block text-xs font-semibold text-gray-700 mb-1">Condition Expression</label>
        <p className="text-[10px] text-gray-400 mb-1">Leave empty to always break in debug mode</p>
        <textarea value={config.condition_expr || ''} onChange={e => onChange({ ...config, condition_expr: e.target.value })}
          rows={3} placeholder='e.g. variables["count"] > 10'
          className="w-full px-3 py-2 text-xs font-mono border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-400/30 resize-none placeholder:text-gray-300" />
      </div>
    </div>
  )
}

// ─── Panel ───────────────────────────────────────────────────────────────────

const NODE_META: Record<string, { title: string; icon: React.ElementType; color: string }> = {
  if:                 { title: 'If Condition',      icon: GitBranch,           color: 'text-amber-600'  },
  switch:             { title: 'Switch',             icon: Shuffle,             color: 'text-purple-600' },
  fail:               { title: 'Fail / Terminate',   icon: AlertTriangle,       color: 'text-red-600'    },
  foreach:            { title: 'ForEach Loop',       icon: Repeat,              color: 'text-green-600'  },
  until:              { title: 'Until Loop',         icon: Repeat,              color: 'text-cyan-600'   },
  filter:             { title: 'Filter',             icon: Filter,              color: 'text-teal-600'   },
  conditional_split:  { title: 'Conditional Split',  icon: SplitSquareHorizontal, color: 'text-orange-600' },
  derived_column:     { title: 'Derive Column',      icon: Columns,             color: 'text-sky-600'    },
  validate:           { title: 'Validate',           icon: CheckSquare,         color: 'text-indigo-600' },
  set_var:            { title: 'Set Variable',       icon: Variable,            color: 'text-violet-600' },
  get_var:            { title: 'Get Variable',       icon: Database,            color: 'text-pink-600'   },
  fork:               { title: 'Fork (Parallel)',    icon: GitBranch,           color: 'text-blue-600'   },
  join:               { title: 'Join',               icon: GitMerge,            color: 'text-blue-600'   },
  delay:              { title: 'Delay',              icon: Clock,               color: 'text-gray-600'   },
  webhook:            { title: 'Webhook Call',       icon: Globe,               color: 'text-slate-600'  },
  notify:             { title: 'Notify',             icon: Bell,                color: 'text-yellow-600' },
  try_catch:          { title: 'Try / Catch',        icon: ShieldAlert,         color: 'text-orange-600' },
  retry_wrapper:      { title: 'Retry Wrapper',      icon: RotateCcw,           color: 'text-amber-600'  },
  approve:            { title: 'Approval Gate',      icon: UserCheck,           color: 'text-yellow-600' },
  merge:              { title: 'Merge',              icon: GitMerge,            color: 'text-slate-600'  },
  timer:              { title: 'Timer',              icon: Clock,               color: 'text-indigo-600' },
  jsonpath:           { title: 'JSONPath',           icon: Search,              color: 'text-cyan-600'   },
  template:           { title: 'Template',           icon: FileText,            color: 'text-lime-600'   },
  map_transform:      { title: 'Map Transform',      icon: Shuffle,             color: 'text-emerald-600'},
  reduce_transform:   { title: 'Reduce Transform',   icon: Archive,             color: 'text-teal-700'   },
  db_query:           { title: 'DB Query',           icon: Database,            color: 'text-blue-800'   },
  file_op:            { title: 'File Op',            icon: FolderOpen,          color: 'text-stone-600'  },
  cache_op:           { title: 'Cache Op',           icon: HardDrive,           color: 'text-purple-600' },
  subflow:            { title: 'Sub-Workflow',        icon: Layers,              color: 'text-blue-800'   },
  emit_event:         { title: 'Emit Event',          icon: Radio,               color: 'text-fuchsia-600'},
  wait_event:         { title: 'Wait Event',          icon: Inbox,               color: 'text-fuchsia-600'},
  counter:            { title: 'Counter',             icon: Hash,                color: 'text-rose-600'   },
  checkpoint:         { title: 'Checkpoint',          icon: CheckCircle,         color: 'text-green-600'  },
  audit_log:          { title: 'Audit Log',           icon: ClipboardList,       color: 'text-slate-600'  },
  llm_call:           { title: 'LLM Call',            icon: Bot,                 color: 'text-purple-700' },
  prompt_template:    { title: 'Prompt Template',     icon: MessageSquare,       color: 'text-violet-600' },
  classifier:         { title: 'Classifier',          icon: Tag,                 color: 'text-purple-600' },
  group:              { title: 'Group',               icon: Layers,              color: 'text-blue-500'   },
  sticky:             { title: 'Sticky Note',         icon: FileText,            color: 'text-yellow-600' },
  breakpoint:         { title: 'Breakpoint',          icon: Tag,                 color: 'text-red-600'    },
}

export function NodeConfigPanel({ nodeId, nodeType, label, config, onSave, onClose }: ConfigPanelProps) {
  const [localLabel, setLocalLabel]   = useState(label)
  const [localConfig, setLocalConfig] = useState<NodeConfig>(config)

  useEffect(() => {
    setLocalLabel(label)
    setLocalConfig(config)
  }, [nodeId, label, config])

  const meta = NODE_META[nodeType] ?? NODE_META.fail
  const Icon = meta.icon

  const handleSave = () => {
    onSave(nodeId, localLabel, localConfig)
    onClose()
  }

  return (
    <div className="flex flex-col h-full bg-white border-l border-gray-200 w-72 shadow-xl z-10">
      {/* Header */}
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-100 bg-gray-50">
        <Icon className={`w-4 h-4 ${meta.color}`} />
        <span className="text-sm font-semibold text-gray-800 flex-1">{meta.title}</span>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Label */}
        <div>
          <label className="block text-xs font-semibold text-gray-700 mb-1.5">Node Label</label>
          <input
            type="text"
            value={localLabel}
            onChange={e => setLocalLabel(e.target.value)}
            placeholder="Optional display name"
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400/30 focus:border-indigo-400 placeholder:text-gray-300"
          />
        </div>

        {/* Type-specific config */}
        {nodeType === 'if'                && <IfConfig        config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'switch'            && <SwitchConfig    config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'fail'              && <FailConfig       config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'foreach'           && <ForEachConfig    config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'until'             && <UntilConfig      config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'filter'            && <FilterConfig     config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'conditional_split' && <SplitConfig      config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'derived_column'    && <DeriveConfig     config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'validate'          && <ValidateConfig   config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'set_var'           && <SetVarConfig       config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'get_var'           && <GetVarConfig       config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'fork'              && <ForkConfig         config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'join'              && <JoinConfig         config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'delay'             && <DelayConfig        config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'webhook'           && <WebhookConfig      config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'notify'            && <NotifyConfig       config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'try_catch'         && <TryCatchConfig       config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'retry_wrapper'     && <RetryWrapperConfig   config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'approve'           && <ApproveConfig        config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'merge'             && <MergeConfig          config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'timer'             && <TimerConfig          config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'jsonpath'          && <JSONPathConfig        config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'template'          && <TemplateConfig        config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'map_transform'     && <MapTransformConfig    config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'reduce_transform'  && <ReduceTransformConfig config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'db_query'          && <DBQueryConfig         config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'file_op'           && <FileOpConfig          config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'cache_op'          && <CacheOpConfig         config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'subflow'           && <SubflowConfig         config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'emit_event'        && <EmitEventConfig       config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'wait_event'        && <WaitEventConfig       config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'counter'           && <CounterConfig         config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'checkpoint'        && <CheckpointConfig      config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'audit_log'         && <AuditLogConfig        config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'llm_call'          && <LLMCallConfig         config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'prompt_template'   && <PromptTemplateConfig  config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'classifier'        && <ClassifierConfig      config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'group'             && <GroupConfig           config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'sticky'            && <StickyConfig          config={localConfig} onChange={setLocalConfig} />}
        {nodeType === 'breakpoint'        && <BreakpointConfig      config={localConfig} onChange={setLocalConfig} />}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-gray-100 flex gap-2">
        <button
          onClick={onClose}
          className="flex-1 px-3 py-2 text-sm font-medium text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          className="flex-1 px-3 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
        >
          Apply
        </button>
      </div>
    </div>
  )
}
