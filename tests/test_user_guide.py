"""Tests to verify user guide documentation stays in sync with the codebase."""

import os
import re

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS_DIR = os.path.join(REPO_ROOT, "docs")
APP_SRC = os.path.join(REPO_ROOT, "app", "src")


def _read(path):
    with open(path) as f:
        return f.read()


def _read_js(filename):
    return _read(os.path.join(APP_SRC, filename))


# --- user-guide.rst tests ---


def test_user_guide_exists():
    assert os.path.isfile(os.path.join(DOCS_DIR, "user-guide.rst"))


def test_ui_options_exists():
    assert os.path.isfile(os.path.join(DOCS_DIR, "ui-options.rst"))


def test_user_guide_documents_all_sort_options():
    """Every sort option text in pod.js must appear in the user guide."""
    pod_js = _read_js("pod.js")
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    sort_texts = re.findall(r"text:\s*'(SORT:\s*\w+)'", pod_js)
    assert len(sort_texts) >= 4, f"Expected at least 4 sort options, found {sort_texts}"

    for text in sort_texts:
        assert text in guide, f"Sort option '{text}' not documented in user-guide.rst"


def test_user_guide_documents_all_status_filters():
    """Every status filter text in pod.js must appear in the user guide."""
    pod_js = _read_js("pod.js")
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    filter_texts = re.findall(r"text:\s*'((?:SHOW|HIDE):\s*\w+)'", pod_js)
    assert len(filter_texts) >= 1, f"Expected at least 1 status filter, found {filter_texts}"

    for text in filter_texts:
        assert text in guide, f"Status filter '{text}' not documented in user-guide.rst"


def test_user_guide_documents_all_node_filters():
    """Every node filter text in node.js must appear in the user guide."""
    node_js = _read_js("node.js")
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    filter_texts = re.findall(r"text:\s*'(SHOW:\s*[\w ]+)'", node_js)
    assert len(filter_texts) >= 1, f"Expected at least 1 node filter, found {filter_texts}"

    for text in filter_texts:
        assert text in guide, f"Node filter '{text}' not documented in user-guide.rst"


def test_user_guide_documents_all_themes():
    """Every theme registered in themes.js must appear in the user guide."""
    themes_js = _read_js("themes.js")
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    theme_names = re.findall(r"this\.name\s*=\s*'(\w+)'", themes_js)
    assert len(theme_names) >= 5, f"Expected at least 5 themes, found {theme_names}"

    for name in theme_names:
        assert name.upper() in guide, f"Theme '{name}' not documented in user-guide.rst"


def test_user_guide_documents_keyboard_shortcuts():
    """Key shortcuts mentioned in the help panel must be in the user guide."""
    app_js = _read_js("app.js")
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    # Check that the user guide mentions the core shortcuts
    assert "Arrow" in guide
    assert "Page Up" in guide
    assert "Page Down" in guide
    assert "Home" in guide
    assert "Backspace" in guide
    assert "?" in guide

    # Verify the help panel/modal exists in app.js (HTML modal replaced PIXI panel)
    assert "HelpModal" in app_js or "help-modal" in app_js or "toggleHelpModal" in app_js


def test_user_guide_documents_search_modes():
    """All search/filter modes in the code must appear in the user guide."""
    # The three term kinds live in filterquery.js, which is the single definition of
    # what a filter string means (they used to be nameMatches/labelMatches/
    # namespaceMatches methods on App).
    filter_query = _read_js("filterquery.js")
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    # Verify the three filter modes exist in code
    assert "'namespace'" in filter_query
    assert "'label'" in filter_query
    assert "'name'" in filter_query

    # Verify they are documented
    assert "namespace=" in guide
    assert "label" in guide
    assert "name" in guide


def test_user_guide_documents_multi_criteria_filtering():
    """Comma-separated AND semantics must be documented, since it is not obvious."""
    filter_query = _read_js("filterquery.js")
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    # terms are comma separated and combined with AND
    assert "split(',')" in filter_query
    assert "every(" in filter_query

    assert "app=api,env=prod" in guide
    assert "all" in guide.lower()


def test_user_guide_documents_pod_colors():
    """Pod status colors section should cover all pod phases from code."""
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    assert "Running" in guide
    assert "Pending" in guide
    assert "Succeeded" in guide
    assert "CrashLoopBackOff" in guide


def test_user_guide_documents_tooltips():
    """Tooltip section should exist and cover pod, node, and resource bars."""
    guide = _read(os.path.join(DOCS_DIR, "user-guide.rst"))

    assert "Pod tooltip" in guide
    assert "Node tooltip" in guide
    assert "Resource bar tooltip" in guide


# --- ui-options.rst tests ---


def test_ui_options_documents_all_url_params():
    """All URL parameters parsed in config.js and app.js must be documented."""
    config_js = _read_js("config.js")
    app_js = _read_js("app.js")
    options = _read(os.path.join(DOCS_DIR, "ui-options.rst"))

    # Params from config.js
    assert "dashboard" in options
    assert "podfilter" in options
    assert "reload" in options
    assert "scale" in options
    assert "renderer" in options

    # Params from app.js
    assert "clusters" in options

    # Verify these are actually parsed in the code
    assert "dashboard" in config_js
    assert "podfilter" in config_js or "podfilter" in app_js
    assert "scale" in config_js


def test_ui_options_documents_local_storage_keys():
    """All localStorage keys used in app.js must be documented."""
    app_js = _read_js("app.js")
    options = _read(os.path.join(DOCS_DIR, "ui-options.rst"))

    storage_keys = re.findall(r"localStorage\.(?:get|set)Item\('(\w+)'", app_js)
    assert len(storage_keys) >= 3, f"Expected at least 3 localStorage keys, found {storage_keys}"

    for key in set(storage_keys):
        assert key in options, f"localStorage key '{key}' not documented in ui-options.rst"


def test_index_includes_user_guide():
    """The docs index must reference user-guide."""
    index = _read(os.path.join(DOCS_DIR, "index.rst"))
    assert "user-guide" in index


def test_index_includes_ui_options():
    """The docs index must reference ui-options."""
    index = _read(os.path.join(DOCS_DIR, "index.rst"))
    assert "ui-options" in index
