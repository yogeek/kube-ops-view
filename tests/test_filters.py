from kube_ops_view.cluster_discovery import MockDiscoverer
from kube_ops_view.mock import query_mock_cluster


def test_mock_pods_have_labels_for_filtering():
    """Validate mock pod data has labels dict required for pod filtering (app/src/pod.js)."""
    discoverer = MockDiscoverer()
    for cluster in discoverer.get_clusters():
        data = query_mock_cluster(cluster)

        # Check pods assigned to nodes
        for node in data["nodes"].values():
            for pod in node["pods"].values():
                assert isinstance(pod["labels"], dict), \
                    f"Pod {pod['name']} labels must be a dict, got {type(pod['labels'])}"

        # Check unassigned pods
        for pod in data["unassigned_pods"].values():
            assert isinstance(pod["labels"], dict), \
                f"Unassigned pod {pod['name']} labels must be a dict, got {type(pod['labels'])}"


def test_mock_nodes_have_labels_for_filtering():
    """Validate mock node data has labels dict required for node filtering (app/src/node.js)."""
    discoverer = MockDiscoverer()
    for cluster in discoverer.get_clusters():
        data = query_mock_cluster(cluster)

        for node in data["nodes"].values():
            assert isinstance(node["labels"], dict), \
                f"Node {node['name']} labels must be a dict, got {type(node['labels'])}"
