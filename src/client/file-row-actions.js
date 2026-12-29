function stopAndIsolate(event) {
  event.preventDefault()
  event.stopPropagation()
  if (typeof event.stopImmediatePropagation === 'function') {
    event.stopImmediatePropagation()
  }
}

export function syncOpenFileButton(row) {
  var fileLink = row.querySelector('button[class*="_fileLink"]')
  var existing = row.querySelector('[data-rail-fold-open-file]')
  if (fileLink && row.hasAttribute('data-expandable')) {
    if (!existing) {
      var openBtn = document.createElement('button')
      openBtn.type = 'button'
      openBtn.className = 'dsh-rail-fold-open-file'
      openBtn.setAttribute('data-rail-fold-open-file', '')
      openBtn.setAttribute('aria-label', 'Open file')
      openBtn.setAttribute('title', 'Open file (Cmd/Ctrl+Click)')
      row.appendChild(openBtn)
    }
  } else if (existing) {
    existing.remove()
  }
}

export function bindFileRowActions(root) {
  if (!root.__railFoldFileClick) {
    var handler = function (event) {
      var target = event.target
      var openFileBtn = target && target.closest
        ? target.closest('[data-rail-fold-open-file]')
        : null
      if (openFileBtn && root.contains(openFileBtn)) {
        stopAndIsolate(event)
        var hostRow = openFileBtn.closest('[data-disclosure-row]')
        var targetLink = hostRow ? hostRow.querySelector('button[class*="_fileLink"]') : null
        if (targetLink) {
          try {
            root.__railFoldAllowFileOpen = true
            targetLink.click()
          } finally {
            root.__railFoldAllowFileOpen = false
          }
        }
        return
      }
      var fileLink = target && target.closest
        ? target.closest('button[class*="_fileLink"], button[class*="_fileTargetLink"]')
        : null
      if (!fileLink || !root.contains(fileLink)) return
      if (root.__railFoldAllowFileOpen || event.metaKey || event.ctrlKey) return
      var toolRow = fileLink.closest('[data-disclosure-row][data-expandable]')
      if (!toolRow || !root.contains(toolRow)) return
      stopAndIsolate(event)
      var selection = toolRow.ownerDocument ? toolRow.ownerDocument.getSelection() : null
      if (event.detail > 0 && selection && selection.isCollapsed === false && toolRow.contains(selection.anchorNode)) {
        return
      }
      setTimeout(function () {
        if (toolRow.isConnected) toolRow.click()
      }, 0)
    }
    root.addEventListener('click', handler, true)
    root.__railFoldFileClick = handler
  }
  if (!root.__railFoldFileKeydown) {
    var keyHandler = function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return
      var target = event.target
      var openFileBtn = target && target.closest
        ? target.closest('[data-rail-fold-open-file]')
        : null
      if (openFileBtn && root.contains(openFileBtn)) {
        event.stopPropagation()
      }
    }
    root.addEventListener('keydown', keyHandler, true)
    root.__railFoldFileKeydown = keyHandler
  }
}

export function unbindFileRowActions(root) {
  if (!root) return
  if (root.__railFoldFileClick) {
    root.removeEventListener('click', root.__railFoldFileClick, true)
    root.__railFoldFileClick = undefined
  }
  if (root.__railFoldFileKeydown) {
    root.removeEventListener('keydown', root.__railFoldFileKeydown, true)
    root.__railFoldFileKeydown = undefined
  }
  root.__railFoldAllowFileOpen = undefined
  var openBtns = root.querySelectorAll('[data-rail-fold-open-file]')
  for (var index = 0; index < openBtns.length; index += 1) {
    openBtns[index].remove()
  }
}
