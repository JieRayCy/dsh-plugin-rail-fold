import { PROGRAM_LABELS, SHORT_TOOL_NAMES } from './constants.js'

export function reasoningLines(text) {
  var source = String(text || '').replace(/\r\n?/g, '\n').split('\n')
  var lines = []
  for (var index = 0; index < source.length; index += 1) {
    var line = source[index].replace(/\*\*/g, '').trim()
    if (line) lines.push(line)
  }
  return lines
}

export function humanizeToolLabel(raw) {
  var value = String(raw || 'tool').replace(/[_\-]+/g, ' ').trim()
  if (!value) return 'Tool'
  var parts = value.split(/\s+/)
  for (var index = 0; index < parts.length; index += 1) {
    parts[index] = parts[index].charAt(0).toUpperCase() + parts[index].slice(1)
  }
  return parts.join(' ')
}

export function toolLabelForScope(scope) {
  var raw = scope.getAttribute('data-tool')
  var variant = scope.getAttribute('data-variant')
  if (raw === 'run_code' || raw === 'cua_run_code') {
    return scope.closest('[data-program-call]') ? 'Script' : 'Codemode'
  }
  if (raw === 'bash' || raw === 'command') return 'Bash'
  if (raw === 'apply_patch' || raw === 'edit') return 'Edit'
  if (raw === 'read_image') return 'Read Image'
  if (raw === 'web_search') return 'Web Search'
  if (raw === 'web_fetch') return 'Web Fetch'
  if (!raw) raw = scope.getAttribute('data-sample') || variant
  var label = humanizeToolLabel(raw)
  return PROGRAM_LABELS[label] || label
}

export function englishTurnProcessText(text) {
  return String(text || '')
    .replace(/处理失败/g, 'Failed')
    .replace(/已停止/g, 'Stopped')
    .replace(/已完成，用时\s*/g, 'Thought for ')
    .replace(/已完成/g, 'Thought')
    .replace(/Completed in\s*/g, 'Thought for ')
    .replace(/Completed/g, 'Thought')
    .replace(/(\d+)\s*小时/g, '$1h ')
    .replace(/(\d+)\s*分/g, '$1m ')
    .replace(/(\d+)\s*秒/g, '$1s')
    .replace(/\s+/g, ' ')
    .trim()
}

export function isSubagentToolName(name) {
  return name === 'subagent' || String(name || '').indexOf('subagent_') === 0
}

export function flowRootToolName(flowItem) {
  var program = flowItem.querySelector('[data-program-call]')
  if (program) return program.getAttribute('data-program-call') || ''
  var scope = flowItem.querySelector('[data-inspect-scope]')
  return scope ? scope.getAttribute('data-tool') || '' : ''
}

export function parseRowRepeat(row) {
  if (!row) return 1
  var match = String(row.textContent || '').match(/[×x]\s*(\d+)/)
  if (!match) return 1
  var count = parseInt(match[1], 10)
  return isFinite(count) && count > 1 ? count : 1
}

export function shortNameForToolCall(call, scope, program) {
  var label = ''
  if (program) {
    var progName = program.getAttribute('data-program-call')
    if (progName === 'run_code' || progName === 'cua_run_code') return 'Codemode'
    var progTitle = program.querySelector('[data-rail-fold-tool-title], [class*="_title"]')
    label = progTitle ? String(progTitle.textContent || '').trim() : ''
    if (!label) label = humanizeToolLabel(progName)
  } else if (scope) {
    label = toolLabelForScope(scope)
  } else {
    var title = call.querySelector('[data-rail-fold-tool-title], [class*="_title"]')
    label = title ? String(title.textContent || '').trim() : 'Tool'
  }
  label = label.replace(/\s*[×x]\s*\d+$/, '').trim()
  return SHORT_TOOL_NAMES[label] || label || 'Tool'
}
