============
User's Guide
============

Kubernetes Operational View renders your cluster(s) as a real-time canvas.
Each cluster is shown as a bordered rectangle containing its nodes, with pods
laid out inside each node box.


Screen Layout
=============

The interface has two main areas:

**Menu bar** (top) -- contains the pod search field, four dropdown selectors
(sort, theme, status filter, node filter), and their left/right arrow
buttons. Hidden in dashboard mode.

**Canvas** (rest of the screen) -- displays clusters, nodes, and pods.
Clusters are stacked vertically; inside each cluster, control-plane nodes
appear at the top and worker nodes below them. Unassigned pods are shown to
the right of the node rows.


Keyboard Shortcuts
==================

Press ``?`` at any time to toggle the on-screen help panel.

=============================  ===================================================
Key                            Action
=============================  ===================================================
``Arrow Left / Right``         Pan the view horizontally (20 px)
``Arrow Up / Down``            Pan the view vertically (20 px)
``Page Up``                    Pan up by one screen height
``Page Down``                  Pan down by one screen height
``Home``                       Reset the view to the initial position
Any printable character        Append to the pod search filter
``Backspace``                  Delete last character from the search filter
``/``                          Focus the pod search box
``Tab``                        Move focus between the controls (standard browser
                               behaviour)
``?``                          Toggle the keyboard shortcuts help panel
``Esc``                        Close the help panel / unpin the tooltip
=============================  ===================================================

Typing shortcuts only apply when focus is *not* in one of the top bar controls:
once a search box, dropdown or button has focus, keystrokes go to that control.
``Tab`` therefore keeps its normal meaning and reaches every control in the bar.

Modifier-key combinations (Ctrl, Meta, Alt) are passed through to the browser
and do not trigger filtering.


Mouse and Touch
===============

* **Click and drag** (left or middle button) to pan the canvas.
* **Scroll wheel** to zoom in and out. Zoom is centered on the cursor position
  and ranges from 1/32x to 32x.
* **Touch drag** (single finger) to pan on touch devices.


Menu Bar
========

The menu bar is drawn along the top of the screen and contains the controls
described below from left to right.


Pod Search
----------

The ``Filter pods…`` field in the PODS group of the top bar. Type to filter pods,
or click the button next to a label in a pod's tooltip.

Several criteria can be combined with commas, and **all** of them must match, the
same way ``kubectl get pods -l app=api,env=prod`` works::

    nginx                    pods whose name contains "nginx" (case-insensitive)
    app=api                  pods with the label app=api
    app=api,env=prod         pods with BOTH labels
    nginx,app=api            name AND label
    namespace=kube-system    pods in a namespace

Clicking the ⊕ button on a label adds it to the filter. For labels already in the
filter the button shows ⊖ instead, and clicking it removes that one term. The
tooltip must be pinned (click the pod) before its buttons can be clicked.

A trailing comma is ignored while you are still typing. Kubernetes label values
cannot contain commas, so no escaping is needed.

The search string is saved in the URL hash as the ``q`` parameter, so you can
share filtered views via URL.

Non-matching pods are either hidden or desaturated depending on the
``podfilter`` URL option (see :doc:`ui-options`).


Pod Sort Selector
-----------------

Cycles through sorting options with ``<`` / ``>`` arrow buttons:

* **SORT: NAME** -- alphabetical by pod name (default)
* **SORT: AGE** -- oldest pods first
* **SORT: MEMORY** -- highest memory usage first
* **SORT: CPU** -- highest CPU usage first
* **SORT: STATUS** -- alphabetical by pod phase

The selection is persisted in the browser's Local Storage.


Theme Selector
--------------

Cycles through available color themes:

* **BLACKANDWHITE** -- monochrome filter
* **CRT** -- retro CRT monitor effect with animated scanlines
* **DEFAULT** -- blue/purple (light blue UI on dark background)
* **GREEN** -- green tint
* **GREY** -- neutral grey
* **HIGHCONTRAST** -- boosted saturation, black background
* **MODERN** -- subtle contrast dark theme
* **POLAROID** -- polaroid color filter
* **SEPIA** -- warm sepia tone
* **SOLARIZED** -- solarized color palette

The selection is persisted in the browser's Local Storage.


Pod Status Filter
-----------------

Cycles through pod visibility filters:

* **SHOW: All** -- display every pod (default)
* **SHOW: NotReady** -- only pods with at least one not-ready container
* **HIDE: DaemonSets** -- hide DaemonSet-managed pods
* **HIDE: kube-system** -- hide pods in the kube-system namespace
* **SHOW: Failed** -- only pods not Running or Succeeded
* **SHOW: Restarts** -- only pods with container restarts

The selection is persisted in the browser's Local Storage.


Node Filter
-----------

Cycles through node visibility filters:

* **SHOW: All** -- display every node (default)
* **SHOW: Workers** -- hide control-plane / master nodes
* **SHOW: Control Plane** -- only control-plane / master nodes
* **SHOW: Ready** -- only nodes with Ready condition True

The selection is persisted in the browser's Local Storage.


Node Search
-----------

The ``Filter nodes…`` field in the NODES group of the top bar. It accepts exactly
the same comma-separated syntax as the pod search, matching node names and node
labels (``namespace=`` matches no node, since nodes have no namespace). The node
tooltip has the same ⊕ / ⊖ label buttons.

The search string is saved in the URL hash as the ``nodefilter`` parameter.


Animation Toggle
----------------

The ``⚡ ANIM`` button in the top bar. Click to enable or disable pod creation
and deletion animations (spiral-in and explode-out effects). When animations
are off, pods appear and disappear instantly. The setting is persisted in the
browser's Local Storage; if it has never been set, it defaults to off when the
operating system requests reduced motion.


Filter Mode Toggle
------------------

The ``🙈 HIDE`` / ``👁 GREY`` button in the top bar. Click to switch how
non-matching pods and nodes are displayed when a search filter is active:

* **HIDE** -- non-matching elements become invisible (alpha filter).
* **GREY** -- non-matching elements are desaturated (greyed out).

Both pod and node filters use the same mode. The setting is persisted in the
browser's Local Storage. An explicit ``podfilter`` URL parameter takes
precedence over the stored preference, so dashboard links stay reproducible.


Pod Status Colors
=================

Each pod is a small square whose color and animation indicate its status:

===================================  ==========  ===============
Condition                            Color       Animation
===================================  ==========  ===============
Running, all containers ready        Green       Steady
Running, not all containers ready    Green       Pulsating
Pending / ContainerCreating          Yellow      Pulsating
CrashLoopBackOff / Failed            Red         Flashing tint
Succeeded (completed Job)            Blue        Steady
Terminating (marked for deletion)    --          Red cross overlay
===================================  ==========  ===============


Pod Visual Indicators
=====================

* **Container segments**: each pod square is divided into vertical slices,
  one per container.
* **Restart marks**: small red tick marks on the right edge of a pod (up to 4
  visible) indicate container restarts.
* **Resource mini-bars**: tiny vertical bars inside each pod show CPU
  (columns 1-2) and memory (columns 3-4) for requested vs. used. Bar color
  shifts from green to red as usage approaches the limit.


Node Visual Indicators
======================

* **Top handle**: a colored bar showing the node name (truncated with ``...``
  if too long). Hovering over it shows the node tooltip.
* **Resource bars**: two vertical bars on the left side of each node --
  CPU (left) and Memory (right). Each bar stacks reserved (border outline),
  requested (solid fill), and used (solid fill) against the total capacity.
  Horizontal tick marks indicate each CPU core for the CPU bar.
* **kube-system pods**: drawn from the bottom of the node box, separated from
  other pods which are drawn from the top.


Tooltips
========

Hovering over different UI elements reveals detailed information:

**Pod tooltip** (hover over a pod):

* Pod name, namespace, status with ready count
* Start time
* Labels (excluding ``pod-template-hash``)
* Container details: name, state, reason, restart count
* CPU: requested, limit, used (in millicores)
* Memory: requested, limit, used (in MiB)

**Node tooltip** (hover over the node's top handle):

* Node name
* All node labels (sorted alphabetically)

**Resource bar tooltip** (hover over the CPU/Memory bars):

* CPU: capacity, reserved, requested, used
* Memory: capacity, reserved, requested, used (in GiB)
* Pods: capacity and current count


Cluster Features
================

**Cluster header**: a clickable colored bar at the top of each cluster box
showing the API server URL and cluster ID.

**Toggle clusters**: clicking a cluster header toggles visibility to show only
that cluster or all clusters. The selection is stored in the URL hash
``clusters`` parameter.

**Staleness indicator**: if a cluster's data becomes older than 20 seconds,
the entire cluster box starts pulsating to indicate stale data. Clusters with
data older than 60 seconds are removed from the view entirely.


Pod Animations
==============

* **Creation**: new pods spiral in from a random direction with a scale-down
  and rotation animation.
* **Deletion**: removed pods explode outward with a blur and fade effect.
* **Movement**: when a pod moves between nodes, it smoothly animates to its
  new position.


Clickable Links
===============

If the server is configured with link URL templates, pods and nodes become
clickable:

* **Pod click**: opens a new tab using the ``pod_link_url_template`` with
  ``{cluster}``, ``{namespace}``, and ``{name}`` placeholders.
* **Node click**: opens a new tab using the ``node_link_url_template`` with
  ``{cluster}`` and ``{name}`` placeholders.
