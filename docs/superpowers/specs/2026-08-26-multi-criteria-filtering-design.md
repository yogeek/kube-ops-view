# Multi-criteria pod & node filtering

Date: 2026-08-26
Status: approved, not yet implemented

## Problem

The pod filter accepts exactly one criterion. `createMatchesFunctionForQuery()` in
`app/src/app.js` inspects the whole search string and returns a single predicate:
a namespace match, one label match, or a name substring. There is no way to express
"pods labelled `app=api` **and** `env=prod`".

The ⊕ button beside each label in the pod tooltip makes this worse: it *replaces*
the entire filter, so clicking a second label silently discards the first.

Node filtering has the identical limitation in `nodeLabelMatches()`, and the node
tooltip has the same ⊕ buttons.

## Goals

- Combine several criteria in one filter, ANDed together.
- Build such a filter by clicking ⊕ buttons, and take criteria back out the same way.
- Keep the filter fully expressible as text, so it stays typeable and shareable via
  the `q=` / `nodefilter=` URL hash.
- Apply the same model to pods and nodes.

## Non-goals

- OR semantics or set operators (`in`, `notin`, `!=`). If needed later, the parser is
  the single place to extend.
- Changing the search box into a chips/token widget. The box stays a plain text input;
  keyboard type-to-filter and manual editing must keep working.

## Design

### Query syntax

Comma-separated terms, matching `kubectl get pods -l app=api,env=prod`. All terms must
match (AND). Terms may be mixed freely:

```
app=api                  label
app=api,env=prod         two labels, ANDed
nginx,app=api            name substring AND label
namespace=kube-system    namespace (pods only)
```

Parsing rules:

- Split on `,`, trim whitespace, **drop empty terms**. This is what makes a filter that
  is mid-edit (`app=api,`) keep working instead of matching nothing.
- A term starting with `namespace=` is a namespace term.
- A term containing `=` is a label term, split at the **first** `=` (a label value may
  itself contain `=`).
- Anything else is a name-substring term.
- An empty query matches everything.

Kubernetes label values cannot contain commas, so comma is a safe separator and no
escaping is required. This limitation will be documented.

### Matching

| term kind | pods | nodes |
|---|---|---|
| name | case-insensitive substring of `.name` | case-insensitive substring of `.name` |
| label | `labels[key] === value` (exact) | `labels[key] === value` (exact) |
| namespace | `namespace === value` (exact) | never matches (nodes have no namespace) |

Name matching is unified to **case-insensitive**. Today pods are case-sensitive and
nodes are not; the same-looking box behaving differently is a bug, and case-insensitive
is the forgiving behaviour users expect. This is a deliberate behaviour change.

### Module boundary

New `app/src/filterquery.js` — pure functions, no PIXI and no DOM, so the meaning of a
filter string lives in exactly one place and can be reasoned about (and later unit
tested) on its own:

```
parseQuery(str)              -> Term[]
matchesTerms(terms, subject) -> boolean      subject: {name, labels, namespace?}
hasTerm(str, term)           -> boolean
addTerm(str, term)           -> string       no-op if already present (dedupe)
removeTerm(str, term)        -> string
toggleTerm(str, term)        -> string
```

Consumers:

- `app.js` — `createMatchesFunctionForQuery()` (pods) and `nodeMatches()` (nodes,
  renamed from the misleading `nodeLabelMatches`) both become parse + match.
- `pod.js` / `node.js` — ⊕ handlers call `toggleTerm` / `hasTerm`.
- `components/tooltip-html.js` — asks `isActive` to render ⊕ state.

This also removes duplicated `'='`-splitting logic currently living in three places.

### ⊕ button behaviour

`setLabelFilterFn(fn)` becomes `setLabelFilter({onToggle, isActive})`.

`_makeLabelRow()` then:

- calls `isActive(term)` to set `.active` and `aria-pressed`,
- sets the title to "Add to filter" / "Remove from filter",
- calls `onToggle(term)` on click.

Clicking ⊕ on an inactive label appends `,key=value`; clicking an active one removes
that term. New CSS rule `.tt-filter-btn.active` (accent colour, full opacity) so the
state is visible, not just announced.

### URL persistence

Unchanged mechanism. `app=api,env=prod` is stored as `q=app%3Dapi%2Cenv%3Dprod` and
round-trips through `parseLocationHash` / `changeLocationHash`.

## Edge cases

| input | behaviour |
|---|---|
| `app=api,` (trailing comma, mid-typing) | empty term dropped; filters by `app=api` |
| `app=api, env=prod` (space after comma) | trimmed; two terms |
| `a=b=c` | label `a` = `b=c` (split at first `=`) |
| ⊕ on an already-present label | term removed |
| ⊕ twice on the same label | net no change (added then removed) |
| duplicate term typed manually | matches once; `addTerm` will not append a duplicate |
| `namespace=x` in the node box | matches no node (predictable: nodes have no namespace) |

## Verification

Browser acceptance checks, consistent with how this frontend is already verified
(the repo has no JS test runner; `make test` runs pytest only):

1. `app=api,env=prod` shows only pods matching both; removing one term widens the set.
2. Clicking ⊕ on two labels in sequence yields a two-term filter (does not replace).
3. Clicking an active ⊕ removes exactly that term and leaves the others.
4. ⊕ renders as active for terms currently in the filter.
5. A trailing comma while typing does not blank the view.
6. The filter survives a reload via the URL hash.
7. Equivalent checks for the node filter.
8. No console/page errors; `npm run build`, `npm run lint`, `pytest` stay green.

## Documentation

`docs/user-guide.rst` (pod search, node search, tooltip ⊕) and `docs/ui-options.rst`
(`q`, `nodefilter`) updated to describe comma-separated AND semantics and the comma
limitation.
