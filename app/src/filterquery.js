/**
 * Filter query parsing and matching.
 *
 * A query is a comma-separated list of terms combined with AND, mirroring
 * `kubectl get pods -l app=api,env=prod`:
 *
 *   app=api                 label
 *   app=api,env=prod        both labels must match
 *   nginx,app=api           name substring AND label
 *   namespace=kube-system   namespace (pods only)
 *
 * Kubernetes label values cannot contain commas, so ',' is a safe separator and
 * no escaping is required.
 *
 * This module is deliberately free of PIXI and DOM dependencies: it is the single
 * definition of what a filter string means, shared by app.js, pod.js, node.js and
 * the tooltip.
 */

const NAMESPACE_PREFIX = 'namespace='

/** Split a query into trimmed, non-empty raw term strings. */
export function queryTerms(str) {
    if (!str) {
        return []
    }
    return String(str).split(',').map(t => t.trim()).filter(t => t.length > 0)
}

/** Parse a query string into structured terms. */
export function parseQuery(str) {
    const terms = []
    for (const term of queryTerms(str)) {
        if (term.startsWith(NAMESPACE_PREFIX)) {
            terms.push({kind: 'namespace', value: term.substring(NAMESPACE_PREFIX.length)})
            continue
        }
        // split at the FIRST '=': a label value may itself contain '='
        const sepIdx = term.indexOf('=')
        if (sepIdx > 0) {
            terms.push({kind: 'label', key: term.substring(0, sepIdx), value: term.substring(sepIdx + 1)})
            continue
        }
        terms.push({kind: 'name', value: term})
    }
    return terms
}

function termMatches(term, subject) {
    if (term.kind === 'name') {
        const name = subject.name
        return Boolean(name) && name.toLowerCase().includes(term.value.toLowerCase())
    }
    if (term.kind === 'label') {
        const labels = subject.labels
        return Boolean(labels) && labels[term.key] === term.value
    }
    if (term.kind === 'namespace') {
        // nodes have no namespace, so a namespace term simply never matches one
        return subject.namespace === term.value
    }
    return false
}

/** True when EVERY term matches. An empty query matches everything. */
export function matchesTerms(terms, subject) {
    if (!terms || terms.length === 0) {
        return true
    }
    if (!subject) {
        return false
    }
    return terms.every(term => termMatches(term, subject))
}

export function hasTerm(str, term) {
    const wanted = String(term).trim()
    return queryTerms(str).indexOf(wanted) !== -1
}

/** Append a term unless it is already present. Also normalises the query. */
export function addTerm(str, term) {
    const wanted = String(term).trim()
    const terms = queryTerms(str)
    if (!wanted) {
        return terms.join(',')
    }
    if (terms.indexOf(wanted) === -1) {
        terms.push(wanted)
    }
    return terms.join(',')
}

export function removeTerm(str, term) {
    const wanted = String(term).trim()
    return queryTerms(str).filter(t => t !== wanted).join(',')
}

export function toggleTerm(str, term) {
    return hasTerm(str, term) ? removeTerm(str, term) : addTerm(str, term)
}
