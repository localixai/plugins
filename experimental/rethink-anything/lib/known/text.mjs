// What the agent reads: a line or two a result.

const cut = (text, n) => (text.length > n ? `${text.slice(0, n - 1)}…` : text)
const YEAR = 365 * 86_400_000

export function found({ asked, items }, where, most) {
  const lines = asked.sort((a, b) => Boolean(a.from) - Boolean(b.from) || a.query.localeCompare(b.query)).map((one) => `  ${one.failed ? `FAILED (${one.failed})` : one.total} ← ${one.query}${one.from ? ' (loosened)' : ''}${one.readme ? ' (in READMEs too)' : ''}`)
  const rows = items.slice(0, most).map((item) => {
    const marks = [item.stars !== undefined && `${item.stars}★`, item.language, item.licence, item.archived && 'ARCHIVED', item.pushed && `pushed ${item.pushed}`, item.state, item.date, item.points !== undefined && `${item.points} points`, item.cited !== undefined && `cited ${item.cited}`, item.downloads && `${item.downloads} downloads a month`, item.comments && `${item.comments} comments`, item.by > 1 && `in ${item.by} searches`]
    return `- ${item.id}${item.title ? `: ${cut(item.title, 130)}` : ''} [${marks.filter(Boolean).join(', ')}]${item.text ? `\n  ${cut(item.text, 220)}` : ''}`
  })
  const nothing = asked.every((one) => one.failed) ? 'Every search failed: this says nothing about what exists.' : 'Nothing under these words. That is not "it does not exist": try what it does, other fields\' words for it, and the code itself.'
  return [`## ${where}`, 'How many each search found:', ...lines, '', ...(rows.length ? rows : [nothing])].join('\n')
}

/** A repository's life. The marks are what stars hide. */
export function life(repo, now = Date.now()) {
  const branch = repo.defaultBranchRef?.target
  const quiet = (now - Date.parse(repo.pushedAt)) / YEAR
  const marks = [repo.isArchived && 'archived by its owner', !repo.isArchived && quiet > 1 && `no push for ${quiet.toFixed(1)} years`, !repo.licenseInfo && 'no licence that GitHub recognises: look for one before you copy anything', repo.isFork && 'a fork', branch?.recent?.totalCount === 0 && 'no commit on its main branch in a year']
  return [
    `## ${repo.nameWithOwner}`,
    cut(repo.description ?? '', 300),
    `${repo.stargazerCount}★, ${repo.forkCount} forks, ${repo.primaryLanguage?.name ?? 'no language'}, ${repo.licenseInfo?.spdxId ?? 'no licence'}; made ${repo.createdAt.slice(0, 10)}, last push ${repo.pushedAt.slice(0, 10)}`,
    `${branch?.history?.totalCount ?? '?'} commits, ${branch?.recent?.totalCount ?? '?'} in the last year; ${repo.latestRelease ? `release ${repo.latestRelease.tagName} of ${repo.latestRelease.publishedAt.slice(0, 10)}` : 'no release'}`,
    `issues ${repo.open.totalCount} open, ${repo.closed.totalCount} closed; pull requests ${repo.merged.totalCount} merged, ${repo.unmerged.totalCount} closed without a merge`,
    ...(marks.some(Boolean) ? [`Mind: ${marks.filter(Boolean).join('; ')}.`] : []),
  ].filter(Boolean).join('\n')
}

export function refused(groups) {
  return groups.map(({ what, total, items }) => [`## ${what}: ${total}`, ...items.flatMap((item) => [`- ${item.id}: ${cut(item.title, 130)} [${item.date}, ${item.comments} comments]`, ...item.last.map((c) => `  ${c.by}, ${c.date}: ${cut(c.text, 420)}`)])].join('\n')).join('\n\n')
}
