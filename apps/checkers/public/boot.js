// Just after a release, a server can hand out the new page before it has the new files. The app's own
// recovery code is in one of those files, so this small script tries again when they fail to load.
(function () {
  var key = 'boot-tries'
  var waiting = false
  function again() {
    if (waiting) return
    var n = 0
    try { n = +sessionStorage.getItem(key) || 0 } catch (x) { return }
    waiting = true
    if (n >= 8) {
      document.body.insertAdjacentHTML('beforeend', '<p style="padding:24px;font:18px system-ui">This page did not load. Check your connection, then <a href="">load it again</a>.</p>')
      sessionStorage.removeItem(key)
      return
    }
    sessionStorage.setItem(key, String(n + 1))
    setTimeout(function () { location.reload() }, 700 + n * 500)
  }
  addEventListener('error', function (e) {
    var t = e.target
    // Once the app has started it deals with missing files by itself.
    if (document.documentElement.dataset.started || !t || t.tagName !== 'SCRIPT') return
    if (t.src.indexOf(location.origin + '/assets/') === 0) again()
  }, true)
  addEventListener('load', function () {
    // The page's own stylesheet is the first one. It has no rules when something else came in its place.
    var link = document.querySelector('link[rel=stylesheet][href^="/assets/index-"]')
    var ok = true
    try { ok = !link || !!(link.sheet && link.sheet.cssRules.length) } catch (x) { /* Unreadable, so leave it. */ }
    if (!ok) again()
    else if (!waiting) try { sessionStorage.removeItem(key) } catch (x) { /* Private mode. */ }
  })
})()
