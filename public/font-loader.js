// Turns the non-blocking font stylesheet on once it has loaded (an inline onload="" attribute would be blocked by our Content-Security-Policy).
(function () {
  var l = document.getElementById('tf-font')
  if (!l) return
  var on = function () { l.media = 'all' }
  if (l.sheet) on(); else l.addEventListener('load', on)
})()
