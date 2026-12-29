var DIFF_CONTEXT_LINES = 3
var MAX_DIFF_LINES = 120
var MAX_LCS_CELLS = 160000

function collectSubcallsById(block, map) {
  if (!block || typeof block !== 'object') return
  if (block.callId) map[block.callId] = block
  var children = block.subCalls
  if (!Array.isArray(children)) return
  for (var index = 0; index < children.length; index += 1) {
    collectSubcallsById(children[index], map)
  }
}

function parseArgsObject(block) {
  var call = 'kind' in block ? block.call : block
  var raw = call && typeof call.argsRaw === 'string' ? call.argsRaw : null
  if (!raw) return null
  try {
    var parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch (err) {
    return null
  }
}

function extractMetaDiffs(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null
  var diffs = meta.diffs
  if (!Array.isArray(diffs) || diffs.length === 0) return null
  var out = []
  for (var index = 0; index < diffs.length; index += 1) {
    var item = diffs[index]
    if (!item || typeof item !== 'object') return null
    if (typeof item.path !== 'string' || typeof item.newText !== 'string') return null
    if (item.oldText !== null && typeof item.oldText !== 'string') return null
    out.push({ path: item.path, oldText: item.oldText, newText: item.newText })
  }
  return out
}

function parseApplyPatchOps(patchText) {
  var lines = String(patchText || '').replace(/\r\n?/g, '\n').split('\n')
  var ops = []
  var current = null
  for (var index = 0; index < lines.length; index += 1) {
    var line = lines[index]
    if (line.indexOf('*** Update File: ') === 0) {
      current = { path: line.slice(17).trim(), kind: 'update', lines: [] }
      ops.push(current)
    } else if (line.indexOf('*** Add File: ') === 0) {
      current = { path: line.slice(14).trim(), kind: 'add', lines: [] }
      ops.push(current)
    } else if (line.indexOf('*** Delete File: ') === 0) {
      current = { path: line.slice(17).trim(), kind: 'delete', lines: [] }
      ops.push(current)
    } else if (line.indexOf('*** Move to: ') === 0 && current) {
      current.path = current.path + ' → ' + line.slice(13).trim()
    } else if (line.indexOf('*** End Patch') === 0 || line.indexOf('*** Begin Patch') === 0) {
      continue
    } else if (current) {
      if (line.indexOf('@@') === 0) {
        current.lines.push({ kind: 'gap', text: line })
      } else if (line.charAt(0) === '+') {
        current.lines.push({ kind: 'add', text: line.slice(1) })
      } else if (line.charAt(0) === '-') {
        current.lines.push({ kind: 'del', text: line.slice(1) })
      } else if (line.charAt(0) === ' ') {
        current.lines.push({ kind: 'context', text: line.slice(1) })
      }
    }
  }
  return ops
}

function splitLines(text) {
  return String(text).replace(/\r\n?/g, '\n').split('\n')
}

function computeLineOps(oldText, newText) {
  var b = splitLines(newText)
  if (oldText === null) {
    var addOnly = []
    for (var i = 0; i < b.length; i += 1) addOnly.push({ kind: 'add', text: b[i] })
    return addOnly
  }
  var a = splitLines(oldText)
  var prefix = 0
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix += 1
  var suffix = 0
  while (suffix < a.length - prefix && suffix < b.length - prefix
      && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) {
    suffix += 1
  }

  var ops = []
  for (var p = 0; p < prefix; p += 1) ops.push({ kind: 'context', text: a[p] })

  var aMidLen = a.length - prefix - suffix
  var bMidLen = b.length - prefix - suffix
  if (aMidLen === 0 && bMidLen === 0) {
    return ops
  }

  if (aMidLen * bMidLen > MAX_LCS_CELLS) {
    for (var da = 0; da < aMidLen; da += 1) ops.push({ kind: 'del', text: a[prefix + da] })
    for (var db = 0; db < bMidLen; db += 1) ops.push({ kind: 'add', text: b[prefix + db] })
  } else {
    var cols = bMidLen + 1
    var dp = new Int32Array((aMidLen + 1) * cols)
    for (var row = aMidLen - 1; row >= 0; row -= 1) {
      for (var col = bMidLen - 1; col >= 0; col -= 1) {
        if (a[prefix + row] === b[prefix + col]) {
          dp[row * cols + col] = dp[(row + 1) * cols + (col + 1)] + 1
        } else {
          var down = dp[(row + 1) * cols + col]
          var right = dp[row * cols + (col + 1)]
          dp[row * cols + col] = down >= right ? down : right
        }
      }
    }
    var r = 0
    var c = 0
    while (r < aMidLen && c < bMidLen) {
      if (a[prefix + r] === b[prefix + c]) {
        ops.push({ kind: 'context', text: a[prefix + r] })
        r += 1
        c += 1
      } else if (dp[(r + 1) * cols + c] >= dp[r * cols + (c + 1)]) {
        ops.push({ kind: 'del', text: a[prefix + r] })
        r += 1
      } else {
        ops.push({ kind: 'add', text: b[prefix + c] })
        c += 1
      }
    }
    while (r < aMidLen) {
      ops.push({ kind: 'del', text: a[prefix + r] })
      r += 1
    }
    while (c < bMidLen) {
      ops.push({ kind: 'add', text: b[prefix + c] })
      c += 1
    }
  }

  for (var s = 0; s < suffix; s += 1) {
    ops.push({ kind: 'context', text: a[a.length - suffix + s] })
  }
  return ops
}

function collapseContextLines(ops) {
  var keep = new Uint8Array(ops.length)
  var hasChange = false
  for (var i = 0; i < ops.length; i += 1) {
    if (ops[i].kind === 'add' || ops[i].kind === 'del') {
      hasChange = true
      var start = Math.max(0, i - DIFF_CONTEXT_LINES)
      var end = Math.min(ops.length - 1, i + DIFF_CONTEXT_LINES)
      for (var k = start; k <= end; k += 1) keep[k] = 1
    }
  }
  if (!hasChange) return []
  var out = []
  var inGap = false
  for (var j = 0; j < ops.length; j += 1) {
    if (keep[j]) {
      inGap = false
      out.push(ops[j])
    } else if (!inGap && out.length > 0) {
      inGap = true
      out.push({ kind: 'gap', text: '···' })
    }
  }
  return out
}

export function deriveSubcallDiffs(block, toolName) {
  if (!block) return null
  var metaDiffs = 'kind' in block && !block.isError ? extractMetaDiffs(block.meta) : null
  if (metaDiffs) {
    var fromMeta = []
    for (var i = 0; i < metaDiffs.length; i += 1) {
      var hunk = metaDiffs[i]
      var lines = collapseContextLines(computeLineOps(hunk.oldText, hunk.newText))
      if (lines.length > 0) fromMeta.push({ path: hunk.path, lines: lines })
    }
    if (fromMeta.length > 0) return fromMeta
  }

  var args = parseArgsObject(block)
  if (!args) return null
  if (toolName === 'apply_patch' && typeof args.input === 'string') {
    var patchOps = parseApplyPatchOps(args.input)
    return patchOps.length > 0 ? patchOps : null
  }
  var path = typeof args.file_path === 'string' && args.file_path
    ? args.file_path
    : (typeof args.path === 'string' ? args.path : '')
  if (!path) return null
  if (toolName === 'edit' && typeof args.old_string === 'string' && typeof args.new_string === 'string') {
    var editLines = collapseContextLines(computeLineOps(args.old_string || null, args.new_string))
    return editLines.length > 0 ? [{ path: path, lines: editLines }] : null
  }
  if (toolName === 'write' && typeof args.content === 'string') {
    var writeLines = collapseContextLines(computeLineOps(null, args.content))
    return writeLines.length > 0 ? [{ path: path, lines: writeLines }] : null
  }
  return null
}

function buildSubdiffDom(diffs) {
  var container = document.createElement('div')
  container.className = 'dsh-rail-fold-subdiff'
  container.setAttribute('data-rail-fold-subdiff', '')
  container.setAttribute('data-diff', '')

  var rendered = 0
  var truncated = 0
  for (var fileIdx = 0; fileIdx < diffs.length; fileIdx += 1) {
    var fileDiff = diffs[fileIdx]
    var pathNode = document.createElement('div')
    pathNode.className = 'dsh-rail-fold-subdiff-path'
    pathNode.textContent = fileDiff.path
    container.appendChild(pathNode)

    for (var lineIdx = 0; lineIdx < fileDiff.lines.length; lineIdx += 1) {
      if (rendered >= MAX_DIFF_LINES) {
        truncated += fileDiff.lines.length - lineIdx
        break
      }
      var item = fileDiff.lines[lineIdx]
      var row = document.createElement('div')
      row.className = 'dsh-rail-fold-subdiff-line'
      row.setAttribute('data-kind', item.kind)

      var marker = document.createElement('span')
      marker.className = 'dsh-rail-fold-subdiff-gutter'
      marker.textContent = item.kind === 'add' ? '+' : item.kind === 'del' ? '−' : item.kind === 'gap' ? '' : ' '

      var text = document.createElement('span')
      text.className = 'dsh-rail-fold-subdiff-text'
      text.textContent = item.text

      row.appendChild(marker)
      row.appendChild(text)
      container.appendChild(row)
      rendered += 1
    }
  }
  if (truncated > 0) {
    var more = document.createElement('div')
    more.className = 'dsh-rail-fold-subdiff-line'
    more.setAttribute('data-kind', 'gap')
    more.textContent = '… ' + truncated + ' more lines'
    container.appendChild(more)
  }
  return container
}

export function syncSubcallDiffs(wrapper, node) {
  var rootBlock = node && node.data ? node.data.root : null
  if (!rootBlock || !Array.isArray(rootBlock.subCalls) || rootBlock.subCalls.length === 0) return
  var byId = Object.create(null)
  for (var i = 0; i < rootBlock.subCalls.length; i += 1) {
    collectSubcallsById(rootBlock.subCalls[i], byId)
  }
  var subRows = wrapper.querySelectorAll('[data-subcalls] [data-chat-call-id]')
  for (var idx = 0; idx < subRows.length; idx += 1) {
    var holder = subRows[idx]
    var callId = holder.getAttribute('data-chat-call-id')
    if (!callId) continue
    var scope = holder.querySelector('[data-inspect-scope]')
    if (!scope) continue
    var toolName = scope.getAttribute('data-tool')
    if (toolName !== 'edit' && toolName !== 'write' && toolName !== 'apply_patch') continue

    var openRoot = scope.querySelector('[data-open]')
    if (!openRoot) continue
    if (openRoot.querySelector('[data-diff]:not([data-rail-fold-subdiff])')) continue

    var bodyWrap = openRoot.querySelector('[class*="_bodyWrap"]')
    var targetParent = bodyWrap || openRoot
    var diffs = deriveSubcallDiffs(byId[callId], toolName)
    var existing = targetParent.querySelector('[data-rail-fold-subdiff]')
    if (!diffs) {
      if (existing) existing.remove()
      continue
    }
    var key = JSON.stringify(diffs)
    if (existing && existing.__railFoldDiffKey === key) continue
    if (existing) existing.remove()

    var dom = buildSubdiffDom(diffs)
    dom.__railFoldDiffKey = key
    if (bodyWrap && bodyWrap.firstChild) bodyWrap.insertBefore(dom, bodyWrap.firstChild)
    else targetParent.appendChild(dom)
  }
}

export function clearSubcallDiffs(root) {
  if (!root) return
  var nodes = root.querySelectorAll('[data-rail-fold-subdiff]')
  for (var index = 0; index < nodes.length; index += 1) {
    nodes[index].remove()
  }
}
