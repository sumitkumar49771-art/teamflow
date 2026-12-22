// Latest GitHub Actions runs of the repository (tests + build), so the System status page shows REAL test results.
// Set GITHUB_REPO=owner/name on the server. Works for public repositories; asked at most once every 5 minutes.
let cache = { at: 0, repo: '', data: null }
let failure = { at: 0, repo: '', data: null } // also remembered, so a failing look-up is not repeated on every page refresh

async function latest() {
  const repo = String(process.env.GITHUB_REPO || '').trim()
  if (!repo) return { configured: false, reason: 'Set GITHUB_REPO (for example owner/teamflow) to show test and build results here.' }
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { configured: false, reason: 'GITHUB_REPO must look like owner/name.' }
  if (cache.data && cache.repo === repo && Date.now() - cache.at < 5 * 60000) return cache.data
  if (failure.repo === repo && Date.now() - failure.at < 5 * 60000) return failure.data
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/actions/runs?per_page=8&branch=main`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'teamflow-status' },
      signal: AbortSignal.timeout(6000),
    })
    if (!r.ok)
      throw new Error(r.status === 404 ? 'Repository not found or private' : r.status === 403 ? 'GitHub rate limit reached' : `GitHub answered ${r.status}`)
    const j = await r.json()
    const runs = (j.workflow_runs || []).map((x) => ({
      id: x.id,
      name: x.name,
      status: x.status,
      conclusion: x.conclusion,
      sha: String(x.head_sha || '').slice(0, 7),
      message: String(x.head_commit?.message || '')
        .split('\n')[0]
        .slice(0, 100),
      at: x.updated_at || x.created_at,
      url: x.html_url,
    }))
    cache = { at: Date.now(), repo, data: { configured: true, repo, runs } }
    return cache.data
  } catch (e) {
    // a failed look-up must not hide a good older answer
    const data = cache.data && cache.repo === repo ? { ...cache.data, stale: true } : { configured: true, repo, runs: [], error: e.message }
    failure = { at: Date.now(), repo, data }
    return data
  }
}
module.exports = { latest }
