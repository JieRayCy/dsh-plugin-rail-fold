import { chatTurnOf, escapeAttr, turnClosedTitle } from './dom-utils.js'
import { englishTurnProcessText } from './labels.js'
import {
  buildStatsData,
  countRoundStats,
  ensureTurnStats,
  fillStats,
  removeTurnStats,
} from './turn-stats.js'

export function syncManagedTurn(groups, button, expanded) {
  for (var index = 0; index < groups.length; index += 1) {
    if (expanded) groups[index].removeAttribute('data-rail-fold-group-collapsed')
    else groups[index].setAttribute('data-rail-fold-group-collapsed', '')
  }
  if (expanded) button.setAttribute('data-rail-fold-turn-open', '')
  else button.removeAttribute('data-rail-fold-turn-open')
  var ariaExpanded = expanded ? 'true' : 'false'
  if (button.getAttribute('aria-expanded') !== ariaExpanded) {
    button.setAttribute('aria-expanded', ariaExpanded)
  }
}

export function captureOriginalTurnAttrs(button) {
  if (!button.hasAttribute('data-rail-fold-original-disabled')) {
    button.setAttribute('data-rail-fold-original-disabled', button.hasAttribute('disabled') ? '1' : '0')
  }
  if (!button.hasAttribute('data-rail-fold-original-aria-expanded')) {
    button.setAttribute(
      'data-rail-fold-original-aria-expanded',
      button.hasAttribute('aria-expanded') ? button.getAttribute('aria-expanded') : '__absent__',
    )
  }
}

export function restoreOriginalTurnAttrs(button) {
  var originalDisabled = button.getAttribute('data-rail-fold-original-disabled')
  if (originalDisabled === '0') button.removeAttribute('disabled')
  else button.setAttribute('disabled', '')
  var originalExpanded = button.getAttribute('data-rail-fold-original-aria-expanded')
  if (originalExpanded === null || originalExpanded === '__absent__') button.removeAttribute('aria-expanded')
  else button.setAttribute('aria-expanded', originalExpanded)
  button.removeAttribute('data-rail-fold-original-disabled')
  button.removeAttribute('data-rail-fold-original-aria-expanded')
}

export function syncSegmentToggle(toggle, items, expanded) {
  for (var index = 0; index < items.length; index += 1) {
    if (expanded) items[index].removeAttribute('data-rail-fold-group-collapsed')
    else items[index].setAttribute('data-rail-fold-group-collapsed', '')
  }
  if (expanded) toggle.setAttribute('data-rail-fold-seg-open', '')
  else toggle.removeAttribute('data-rail-fold-seg-open')
  var ariaExpanded = expanded ? 'true' : 'false'
  if (toggle.getAttribute('aria-expanded') !== ariaExpanded) {
    toggle.setAttribute('aria-expanded', ariaExpanded)
  }
}

export function collectTurnHumanSegments(root, turn) {
  var entries = root.querySelectorAll('[data-chat-flow-key]')
  var segments = []
  var current = { key: turn + ':head', groups: [], replies: [], items: [] }
  segments.push(current)
  for (var index = 0; index < entries.length; index += 1) {
    var entry = entries[index]
    if (chatTurnOf(entry) !== turn) continue
    var nested = false
    for (var parent = entry.parentElement; parent && parent !== root; parent = parent.parentElement) {
      if (parent.hasAttribute('data-chat-flow-key') || parent.hasAttribute('data-chat-group-key')) {
        nested = true
        break
      }
    }
    if (nested) continue
    if (entry.querySelector('button[data-turn-process]') || entry.getAttribute('data-chat-flow-kind') === 'turn-process') continue
    var kind = entry.getAttribute('data-chat-flow-kind')
    if (kind === 'user' || kind === 'steering' || kind === 'question-reply') {
      var promptKey = entry.getAttribute('data-chat-flow-key') || String(segments.length)
      current = { key: turn + ':' + promptKey, promptNode: entry, groups: [], replies: [], items: [] }
      segments.push(current)
      continue
    }
    current.items.push(entry)
    if (entry.hasAttribute('data-chat-group-key')) {
      current.groups.push(entry)
    } else if (
      entry.hasAttribute('data-rail-fold-has-reply')
      || entry.getAttribute('data-chat-group-part') === 'response'
      || kind === 'assistant-step'
    ) {
      if (String(entry.textContent || '').trim() !== '') current.replies.push(entry)
    }
  }
  var filled = []
  for (var segIndex = 0; segIndex < segments.length; segIndex += 1) {
    if (segments[segIndex].items.length > 0) filled.push(segments[segIndex])
  }
  return filled
}

function ensureSegmentRow(root, turn, segKey, anchorItem) {
  var row = root.querySelector('[data-rail-fold-seg-row="' + escapeAttr(segKey) + '"]')
  if (!row) {
    row = document.createElement('div')
    row.className = 'dsh-rail-fold-seg-row'
    row.setAttribute('data-rail-fold-seg-row', segKey)
    row.setAttribute('data-chat-turn', turn)
    var toggle = document.createElement('button')
    toggle.type = 'button'
    toggle.setAttribute('data-rail-fold-seg-toggle', segKey)
    var titleSpan = document.createElement('span')
    titleSpan.setAttribute('data-rail-fold-seg-title', '')
    toggle.appendChild(titleSpan)
    row.appendChild(toggle)
  }
  if (anchorItem && anchorItem.parentNode && row.nextElementSibling !== anchorItem) {
    anchorItem.parentNode.insertBefore(row, anchorItem)
  }
  return row
}

function updateSegmentToggleHeader(toggle, title, dotStatus, counts, replyCount, isSuperseded) {
  var titleSpan = toggle.querySelector('[data-rail-fold-seg-title]')
  if (titleSpan && titleSpan.textContent !== title) titleSpan.textContent = title
  toggle.setAttribute('data-rail-fold-turn-status', dotStatus)
  var data = buildStatsData(counts.toolCount, counts.subagentCount, counts.totals, {
    chips: counts.chips,
    omitCounts: isSuperseded && counts.thoughtCount === 0,
  })
  if (!data && replyCount > 0) {
    data = {
      parts: [replyCount + (replyCount === 1 ? ' reply' : ' replies')],
      chipsText: '',
      hasDiff: false,
      added: 0,
      removed: 0,
      key: 'replies:' + replyCount,
    }
  }
  if (!data) {
    removeTurnStats(toggle)
    return
  }
  fillStats(ensureTurnStats(toggle, titleSpan), data)
}

function foldTargetsForSegment(seg, collapseReplies) {
  if (collapseReplies) return seg.items
  return seg.groups.length > 0 ? seg.groups : seg.items
}

export function syncAllTurnSegments(root) {
  var flowEntries = root.querySelectorAll('[data-chat-flow-key][data-chat-turn]')
  var turns = []
  var seenTurns = Object.create(null)
  for (var i = 0; i < flowEntries.length; i += 1) {
    var t = flowEntries[i].getAttribute('data-chat-turn')
    if (t && !seenTurns[t]) {
      seenTurns[t] = true
      turns.push(t)
    }
  }

  var openSegments = root.__railFoldOpenSegments || (root.__railFoldOpenSegments = new Set())
  var activeSegKeys = Object.create(null)

  for (var turnIndex = 0; turnIndex < turns.length; turnIndex += 1) {
    var turn = turns[turnIndex]
    var segments = collectTurnHumanSegments(root, turn)
    if (segments.length <= 1) {
      if (segments.length === 1) {
        var singleClosed = turnClosedTitle(root, turn)
        var singleManaged = singleClosed && (
          /^(?:Stopped|Failed)/.test(singleClosed.text)
          || singleClosed.button.hasAttribute('disabled')
          || singleClosed.button.hasAttribute('data-rail-fold-turn-managed')
        )
        if (!singleManaged) {
          for (var clearIdx = 0; clearIdx < segments[0].items.length; clearIdx += 1) {
            segments[0].items[clearIdx].removeAttribute('data-rail-fold-group-collapsed')
          }
        }
      }
      continue
    }

    var closedInfo = turnClosedTitle(root, turn)
    var lastIdx = segments.length - 1

    for (var segIndex = 0; segIndex < segments.length; segIndex += 1) {
      var seg = segments[segIndex]
      var isSuperseded = segIndex < lastIdx
      if (!isSuperseded && !closedInfo) {
        for (var liveIdx = 0; liveIdx < seg.items.length; liveIdx += 1) {
          seg.items[liveIdx].removeAttribute('data-rail-fold-group-collapsed')
        }
        continue
      }

      activeSegKeys[seg.key] = true

      var counts = countRoundStats(seg.groups)
      var row = ensureSegmentRow(root, turn, seg.key, seg.items[0])
      var toggle = row.querySelector('[data-rail-fold-seg-toggle]')
      var foldTargets = foldTargetsForSegment(
        seg,
        isSuperseded || (closedInfo !== null && /^(?:Stopped|Failed)/.test(closedInfo.text)),
      )

      row.__railFoldSeg = { key: seg.key, items: foldTargets, toggle: toggle }

      var title
      var dotStatus
      if (isSuperseded) {
        title = counts.thoughtCount > 0
          ? 'Interrupted · ' + counts.thoughtCount + (counts.thoughtCount === 1 ? ' thought' : ' thoughts')
          : 'Interrupted'
        dotStatus = counts.status === 'error' ? 'error' : 'stopped'
      } else {
        title = closedInfo.text
        dotStatus = counts.status === 'error' || counts.status === 'stopped' || counts.status === 'ok'
          ? counts.status
          : (title.indexOf('Failed') === 0 ? 'error' : title.indexOf('Stopped') === 0 ? 'stopped' : 'ok')
      }

      updateSegmentToggleHeader(toggle, title, dotStatus, counts, seg.replies.length, isSuperseded)
      syncSegmentToggle(toggle, foldTargets, openSegments.has(seg.key))
    }
  }

  var existingRows = root.querySelectorAll('[data-rail-fold-seg-row]')
  for (var rowIndex = 0; rowIndex < existingRows.length; rowIndex += 1) {
    var existing = existingRows[rowIndex]
    var key = existing.getAttribute('data-rail-fold-seg-row')
    if (!key || !activeSegKeys[key]) {
      if (existing.__railFoldSeg && existing.__railFoldSeg.items) {
        var oldItems = existing.__railFoldSeg.items
        for (var oldIdx = 0; oldIdx < oldItems.length; oldIdx += 1) {
          oldItems[oldIdx].removeAttribute('data-rail-fold-group-collapsed')
        }
      }
      existing.remove()
    }
  }
}

export function bindTurnFoldToggle(root) {
  if (root.__railFoldClick) return
  var handler = function (event) {
    var target = event.target
    var programRow = target && target.closest
      ? target.closest('[data-program-call] > [class*="_root"] > [data-disclosure-header] > [data-disclosure-row]')
      : null
    if (programRow && root.contains(programRow)) {
      var program = programRow.closest('[data-program-call]')
      if (program && !program.__railFoldSynthesizing) {
        var callHolder = program.closest('[data-chat-call-id]')
        var callId = callHolder ? callHolder.getAttribute('data-chat-call-id') : null
        if (callId) {
          var manual = root.__railFoldManualPrograms || (root.__railFoldManualPrograms = new Set())
          manual.add(callId)
        }
      }
      return
    }
    var segToggle = target && target.closest
      ? target.closest('[data-rail-fold-seg-toggle]')
      : null
    if (segToggle && root.contains(segToggle)) {
      event.preventDefault()
      event.stopPropagation()
      var segRow = segToggle.closest('[data-rail-fold-seg-row]')
      var info = segRow ? segRow.__railFoldSeg : undefined
      if (!info) return
      var openSegments = root.__railFoldOpenSegments || (root.__railFoldOpenSegments = new Set())
      var segExpanded = !openSegments.has(info.key)
      if (segExpanded) openSegments.add(info.key)
      else openSegments.delete(info.key)
      syncSegmentToggle(info.toggle, info.items, segExpanded)
      return
    }
    var button = target && target.closest
      ? target.closest('button[data-turn-process]')
      : null
    if (!button || !root.contains(button)) return
    if (!button.__railFoldSynthesizing) {
      var clickedTurn = button.getAttribute('data-turn-process')
      if (clickedTurn) {
        var manualTurns = root.__railFoldManualTurns || (root.__railFoldManualTurns = new Set())
        manualTurns.add(clickedTurn)
      }
    }
    if (!button.hasAttribute('data-rail-fold-turn-managed')) return
    event.preventDefault()
    event.stopPropagation()
    var turn = button.getAttribute('data-turn-process')
    var openTurns = root.__railFoldOpenTurns || (root.__railFoldOpenTurns = new Set())
    var expanded = !openTurns.has(turn)
    if (expanded) openTurns.add(turn)
    else openTurns.delete(turn)
    var segments = collectTurnHumanSegments(root, turn)
    var label = button.querySelector('[data-rail-fold-turn-label]')
    var labelText = label ? (label.getAttribute('data-rail-fold-turn-label') || '') : ''
    var items = segments.length > 0 && /^(?:Stopped|Failed)/.test(labelText)
      ? segments[0].items
      : root.querySelectorAll('[data-chat-group-key][data-chat-turn="' + escapeAttr(turn) + '"]')
    syncManagedTurn(items, button, expanded)
  }
  root.addEventListener('click', handler, true)
  root.__railFoldClick = handler
}

export function enhanceTurnProcess(wrapper, root) {
  var button = wrapper.querySelector('button[data-turn-process]')
  if (!button) return
  var label = button.querySelector('span')
  if (!label) return
  var raw = label.textContent
  var text = englishTurnProcessText(raw)
  if (text && label.getAttribute('data-rail-fold-turn-label') !== text) {
    label.setAttribute('data-rail-fold-turn-label', text)
  }
  var managed = button.hasAttribute('data-rail-fold-turn-managed')
  if (!/^(?:Thought|Stopped|Failed)/.test(text)) {
    if (!managed) return
    restoreOriginalTurnAttrs(button)
    button.removeAttribute('data-rail-fold-turn-managed')
    button.removeAttribute('data-rail-fold-turn-open')
    return
  }
  var turn = button.getAttribute('data-turn-process')
  if (!turn) return
  var groups = root.querySelectorAll('[data-chat-group-key][data-chat-turn="' + escapeAttr(turn) + '"]')
  var segments = collectTurnHumanSegments(root, turn)
  if (groups.length === 0 && segments.length === 0) return
  if (segments.length > 1 && /^(?:Thought|Stopped|Failed)/.test(text)) {
    // Multi-segment (mid-turn steered) Turns show one fold bar per human segment;
    // hide the redundant top native button inside segment 0.
    wrapper.setAttribute('data-rail-fold-hidden', '')
    if (managed) {
      restoreOriginalTurnAttrs(button)
      button.removeAttribute('data-rail-fold-turn-managed')
      button.removeAttribute('data-rail-fold-turn-open')
    }
    return
  }
  wrapper.removeAttribute('data-rail-fold-hidden')
  var isStoppedOrFailed = /^(?:Stopped|Failed)/.test(text)
  var managedItems = isStoppedOrFailed && segments.length > 0 ? segments[0].items : groups
  if (managed || button.hasAttribute('disabled')) {
    captureOriginalTurnAttrs(button)
    if (!managed) button.setAttribute('data-rail-fold-turn-managed', '')
    if (button.hasAttribute('disabled')) button.removeAttribute('disabled')
    bindTurnFoldToggle(root)
    var openTurns = root.__railFoldOpenTurns
    syncManagedTurn(managedItems, button, openTurns !== undefined && openTurns.has(turn))
  } else {
    var manualTurns = root.__railFoldManualTurns
    if (manualTurns && manualTurns.has(turn)) return
    if (!button.hasAttribute('data-open') && button.getAttribute('aria-expanded') !== 'true') return
    var previousFocus = document.activeElement
    var focusInsideGroups = false
    for (var groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
      if (previousFocus && groups[groupIndex].contains(previousFocus)) {
        focusInsideGroups = true
        break
      }
    }
    if (focusInsideGroups && typeof button.focus === 'function') {
      button.focus({ preventScroll: true })
    }
    try {
      button.__railFoldSynthesizing = true
      button.click()
    } finally {
      button.__railFoldSynthesizing = false
    }
    if (!focusInsideGroups && previousFocus && previousFocus.isConnected && typeof previousFocus.focus === 'function') {
      previousFocus.focus({ preventScroll: true })
    }
  }
}

export function syncTurnResponses(root) {
  var items = root.querySelectorAll(
    '[data-chat-group-part="response"][data-rail-fold-has-reply], [data-chat-group-key], [data-chat-flow-kind="user"], [data-chat-flow-kind="steering"], [data-chat-flow-kind="question-reply"]'
  )
  var byTurn = Object.create(null)
  var turns = []
  for (var index = 0; index < items.length; index += 1) {
    var item = items[index]
    var nested = false
    for (var parent = item.parentElement; parent && parent !== root; parent = parent.parentElement) {
      if (parent.hasAttribute('data-chat-group-key')) {
        nested = true
        break
      }
    }
    if (nested) continue
    var turn = chatTurnOf(item)
    if (!turn) continue
    if (!byTurn[turn]) {
      byTurn[turn] = []
      turns.push(turn)
    }
    byTurn[turn].push(item)
  }
  for (var turnIndex = 0; turnIndex < turns.length; turnIndex += 1) {
    var list = byTurn[turns[turnIndex]]
    var subRounds = [[]]
    for (var itemIndex = 0; itemIndex < list.length; itemIndex += 1) {
      var node = list[itemIndex]
      var kind = node.getAttribute('data-chat-flow-kind')
      if (kind === 'user' || kind === 'steering' || kind === 'question-reply') {
        subRounds.push([])
      } else {
        subRounds[subRounds.length - 1].push(node)
      }
    }
    for (var subIndex = 0; subIndex < subRounds.length; subIndex += 1) {
      var sub = subRounds[subIndex]
      var lastGroup = -1
      var lastReply = -1
      for (var i = 0; i < sub.length; i += 1) {
        if (sub[i].hasAttribute('data-chat-group-key')) lastGroup = i
        if (sub[i].hasAttribute('data-rail-fold-has-reply')) lastReply = i
      }
      for (var j = 0; j < sub.length; j += 1) {
        var el = sub[j]
        if (!el.hasAttribute('data-rail-fold-has-reply')) continue
        if (j < lastGroup || j < lastReply) {
          el.setAttribute('data-rail-fold-intermediate', '')
          el.removeAttribute('data-rail-fold-avatar')
        } else {
          el.setAttribute('data-rail-fold-avatar', '')
          el.removeAttribute('data-rail-fold-intermediate')
        }
      }
    }
  }
}

export function syncAllTurnProcesses(root) {
  var buttons = root.querySelectorAll('button[data-turn-process]')
  for (var index = 0; index < buttons.length; index += 1) {
    var wrapper = buttons[index].closest('[data-chat-node-key]')
    if (wrapper) enhanceTurnProcess(wrapper, root)
  }
}
