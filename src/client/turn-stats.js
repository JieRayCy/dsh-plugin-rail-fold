import { escapeAttr } from './dom-utils.js'
import {
  flowRootToolName,
  isSubagentToolName,
  parseRowRepeat,
  shortNameForToolCall,
} from './labels.js'

export function sumDiffTotals(groups) {
  var added = 0
  var removed = 0
  for (var groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    var group = groups[groupIndex]
    var addNodes = group.querySelectorAll('[class*="_diffAdded"]')
    for (var addIndex = 0; addIndex < addNodes.length; addIndex += 1) {
      if (addNodes[addIndex].closest('[aria-hidden="true"]')) continue
      var addCount = parseInt(String(addNodes[addIndex].textContent || '').replace(/[^0-9]/g, ''), 10)
      if (!isNaN(addCount)) added += addCount
    }
    var removeNodes = group.querySelectorAll('[class*="_diffRemoved"]')
    for (var removeIndex = 0; removeIndex < removeNodes.length; removeIndex += 1) {
      if (removeNodes[removeIndex].closest('[aria-hidden="true"]')) continue
      var removeCount = parseInt(String(removeNodes[removeIndex].textContent || '').replace(/[^0-9]/g, ''), 10)
      if (!isNaN(removeCount)) removed += removeCount
    }
  }
  return { added: added, removed: removed }
}

export function countRoundStats(groups) {
  var toolCount = 0
  var subagentCount = 0
  var thoughtCount = 0
  var hasError = false
  var hasStopped = false
  var hasRunning = false
  var toolOrder = []
  var toolCounts = Object.create(null)

  function addChip(name, repeat) {
    if (!toolCounts[name]) {
      toolCounts[name] = 0
      toolOrder.push(name)
    }
    toolCounts[name] += repeat
  }

  for (var groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    var group = groups[groupIndex]
    var thinks = group.querySelectorAll('[data-variant="think"]')
    thoughtCount += thinks.length
    for (var thinkIndex = 0; thinkIndex < thinks.length; thinkIndex += 1) {
      if (thinks[thinkIndex].getAttribute('data-state') === 'running') hasRunning = true
    }

    var calls = group.querySelectorAll('[data-chat-flow-kind="tool-call"]')
    for (var callIndex = 0; callIndex < calls.length; callIndex += 1) {
      var call = calls[callIndex]
      var program = call.querySelector('[data-program-call]')
      var scope = call.querySelector('[data-inspect-scope]')
      var stateEl = program || scope
      var state = stateEl ? stateEl.getAttribute('data-state') : ''
      if (state === 'error') hasError = true
      else if (state === 'stopped') hasStopped = true
      else if (state === 'running' || state === 'preparing') hasRunning = true

      if (isSubagentToolName(flowRootToolName(call))) subagentCount += 1
      else toolCount += 1

      var row = call.querySelector('[data-disclosure-row]')
      addChip(shortNameForToolCall(call, scope, program), parseRowRepeat(row))
    }

    var extraRows = group.querySelectorAll('[data-step-process-content] [data-disclosure-row]')
    for (var extraIndex = 0; extraIndex < extraRows.length; extraIndex += 1) {
      var extraRow = extraRows[extraIndex]
      if (extraRow.closest('[data-variant="think"]') || extraRow.closest('[data-chat-flow-kind="tool-call"]')) continue
      var extraTitle = extraRow.querySelector('[class*="_title"]')
      var extraText = extraTitle ? String(extraTitle.textContent || '').trim() : ''
      if (extraText === 'Context Injection' || extraText === '上下文注入') {
        addChip('Context', 1)
      }
    }
  }

  var chips = []
  var maxChips = Math.min(toolOrder.length, 4)
  for (var chipIndex = 0; chipIndex < maxChips; chipIndex += 1) {
    var chipName = toolOrder[chipIndex]
    var chipCount = toolCounts[chipName]
    chips.push(chipCount > 1 ? chipName + ' ×' + chipCount : chipName)
  }
  if (toolOrder.length > maxChips) chips.push('+' + (toolOrder.length - maxChips))

  var status = 'thought'
  if (hasRunning) status = 'running'
  else if (hasError) status = 'error'
  else if (hasStopped) status = 'stopped'
  else if (toolCount > 0 || subagentCount > 0) status = 'ok'

  return {
    toolCount: toolCount,
    subagentCount: subagentCount,
    thoughtCount: thoughtCount,
    chips: chips,
    status: status,
    totals: sumDiffTotals(groups),
  }
}

export function buildStatsData(toolCount, subagentCount, totals, extra) {
  var parts = []
  var includeCounts = !(extra && extra.omitCounts)
  if (includeCounts) {
    if (toolCount > 0) parts.push(toolCount + (toolCount === 1 ? ' tool' : ' tools'))
    if (subagentCount > 0) parts.push(subagentCount + (subagentCount === 1 ? ' subagent' : ' subagents'))
  }
  var chipsText = extra && extra.chips && extra.chips.length > 0 ? extra.chips.join(', ') : ''
  var hasDiff = totals.added > 0 || totals.removed > 0
  if (parts.length === 0 && !chipsText && !hasDiff) return null
  return {
    parts: parts,
    chipsText: chipsText,
    hasDiff: hasDiff,
    added: totals.added,
    removed: totals.removed,
    key: parts.join('|') + '|' + chipsText + '|' + totals.added + '|' + totals.removed,
  }
}

export function fillStats(stats, data) {
  if (stats.__railFoldStatsKey === data.key) return
  stats.__railFoldStatsKey = data.key
  var nodes = []
  var hasPrefix = false
  if (data.parts.length > 0) {
    nodes.push(document.createTextNode('· ' + data.parts.join(' · ')))
    hasPrefix = true
  }
  if (data.chipsText) {
    nodes.push(document.createTextNode(' · '))
    var chipsNode = document.createElement('span')
    chipsNode.className = 'dsh-rail-fold-stat-chips'
    chipsNode.textContent = data.chipsText
    nodes.push(chipsNode)
    hasPrefix = true
  }
  if (data.hasDiff) {
    if (hasPrefix) nodes.push(document.createTextNode(' · '))
    else nodes.push(document.createTextNode('· '))
    if (data.added > 0) {
      var addedNode = document.createElement('span')
      addedNode.className = 'dsh-rail-fold-stat-add'
      addedNode.textContent = '+' + data.added
      nodes.push(addedNode)
    }
    if (data.added > 0 && data.removed > 0) nodes.push(document.createTextNode(' '))
    if (data.removed > 0) {
      var removedNode = document.createElement('span')
      removedNode.className = 'dsh-rail-fold-stat-del'
      removedNode.textContent = '−' + data.removed
      nodes.push(removedNode)
    }
  }
  stats.replaceChildren.apply(stats, nodes)
}

export function removeTurnStats(button) {
  var stats = button.querySelector('[data-rail-fold-turn-stats]')
  if (stats) stats.remove()
}

export function ensureTurnStats(button, before) {
  var stats = button.querySelector('[data-rail-fold-turn-stats]')
  if (!stats) {
    stats = document.createElement('span')
    stats.setAttribute('data-rail-fold-turn-stats', '')
    stats.className = 'dsh-rail-fold-turn-stats'
  }
  if (before) {
    if (before.nextSibling !== stats) before.parentNode.insertBefore(stats, before.nextSibling)
  } else if (button.lastElementChild !== stats) {
    button.appendChild(stats)
  }
  return stats
}

export function syncTurnStats(button, root) {
  var turn = button.getAttribute('data-turn-process')
  var label = button.querySelector('[data-rail-fold-turn-label]')
  var text = label ? label.getAttribute('data-rail-fold-turn-label') : ''
  if (!turn || !label || !/^(?:Thought|Failed|Stopped)/.test(text || '') || button.closest('[data-rail-fold-hidden]')) {
    button.removeAttribute('data-rail-fold-turn-status')
    removeTurnStats(button)
    return
  }
  var groups = root.querySelectorAll('[data-chat-group-key][data-chat-turn="' + escapeAttr(turn) + '"]')
  var counts = countRoundStats(groups)
  var turnStatus = counts.status === 'error' || counts.status === 'stopped' || counts.status === 'ok'
    ? counts.status
    : (text.indexOf('Failed') === 0 ? 'error' : text.indexOf('Stopped') === 0 ? 'stopped' : 'ok')
  button.setAttribute('data-rail-fold-turn-status', turnStatus)
  var toolCount = Number(button.getAttribute('data-turn-process-tool-calls') || 0)
  var subagentCount = Number(button.getAttribute('data-turn-process-subagents') || 0)
  if (!isFinite(toolCount) || toolCount < 0) toolCount = 0
  if (!isFinite(subagentCount) || subagentCount < 0) subagentCount = 0
  if (toolCount === 0 && counts.toolCount > 0) toolCount = counts.toolCount
  if (subagentCount === 0 && counts.subagentCount > 0) subagentCount = counts.subagentCount
  var data = buildStatsData(toolCount, subagentCount, counts.totals, { chips: counts.chips })
  if (!data) {
    removeTurnStats(button)
    return
  }
  fillStats(ensureTurnStats(button, label), data)
}

export function syncAllTurnStats(root) {
  var buttons = root.querySelectorAll('button[data-turn-process]')
  for (var index = 0; index < buttons.length; index += 1) syncTurnStats(buttons[index], root)
}
