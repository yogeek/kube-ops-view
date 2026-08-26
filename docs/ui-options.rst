==========
UI Options
==========

Kubernetes Operational View has several options to change the UI behavior.
All options are passed in the URL fragment identifier (starting with ``#``)
as key/value pairs separated by semicolons.

Example URL: ``https://kube-ops-view.example.org/#dashboard=true;reload=600``


URL Parameters
==============

``q``
    Pod filter. A comma-separated list of criteria, all of which must match:
    a bare word is a case-insensitive name substring, ``key=value`` is a label,
    and ``namespace=value`` is a namespace. Example:
    ``#q=app%3Dapi%2Cenv%3Dprod``.
    Updated automatically when you type in the search field.

``clusters``
    Comma-separated list of cluster IDs to display. Updated when you
    click on cluster headers to toggle visibility.

``dashboard``
    Set to ``true`` or ``1`` to enable dashboard mode, which hides the
    menu bar. Useful for kiosk or TV displays.

``reload``
    Reload the whole page after the given number of seconds. This is
    useful for unattended screens running 24x7 to mitigate potential
    JavaScript memory leaks and browser crashes. Set to ``0`` or omit
    to disable.

``scale``
    Set the initial view scale. ``1.0`` is 100%. Use values like ``0.5``
    to zoom out or ``2.0`` to zoom in on startup.

``podfilter``
    Controls how non-matching pods are displayed when a search filter is
    active. ``hide`` (default) makes them invisible. Any other value
    desaturates them instead. When present, this parameter takes precedence
    over the preference stored in Local Storage by the HIDE/GREY button.

``renderer``
    Force a specific PIXI.js renderer. ``auto`` (default) picks the best
    available, ``canvas`` forces the 2D canvas fallback, ``webgl`` forces
    WebGL.

``nodefilter``
    Node filter. Same syntax as ``q``, matching node names and node labels.
    URL-encoded.


Persistent Settings
===================

The following selections are stored in the browser's Local Storage and
restored on next visit:

* **Pod sort** (``sorterFn``) -- current pod sorting option
* **Node sort** (``nodeSorterFn``) -- current node sorting option (name, pods descending, pods ascending)
* **Theme** (``theme``) -- selected color theme
* **Status filter** (``statusFilterFn``) -- pod status filter
* **Node filter** (``nodeFilterFn``) -- node visibility filter
* **Animations** (``animationsEnabled``) -- pod creation/deletion animations on or off
* **Filter mode** (``filterMode``) -- ``hide`` or ``grey`` for non-matching pods and nodes
