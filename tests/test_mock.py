from kube_ops_view.cluster_discovery import MockDiscoverer
from kube_ops_view.mock import query_mock_cluster


def test_query_mock_clusters():
    discoverer = MockDiscoverer()
    for cluster in discoverer.get_clusters():
        data = query_mock_cluster(cluster)
        assert data["id"].startswith("mock-cluster-")


def test_mock_cluster_has_nodes():
    discoverer = MockDiscoverer()
    for cluster in discoverer.get_clusters():
        data = query_mock_cluster(cluster)
        assert "nodes" in data
        assert len(data["nodes"]) > 0
        for node_name, node in data["nodes"].items():
            assert "name" in node
            assert "labels" in node
            assert "status" in node
            assert "pods" in node


def test_mock_cluster_pods_have_required_fields():
    discoverer = MockDiscoverer()
    required_fields = {"name", "namespace", "phase", "labels", "containers"}

    for cluster in discoverer.get_clusters():
        data = query_mock_cluster(cluster)

        # Check pods in all nodes
        for node in data["nodes"].values():
            for pod in node["pods"].values():
                assert required_fields.issubset(pod.keys()), (
                    f"Pod {pod.get('name', 'unknown')} in {node['name']} "
                    f"missing fields: {required_fields - pod.keys()}"
                )

        # Check unassigned pods
        for pod in data["unassigned_pods"].values():
            assert required_fields.issubset(pod.keys()), (
                f"Unassigned pod {pod.get('name', 'unknown')} "
                f"missing fields: {required_fields - pod.keys()}"
            )
