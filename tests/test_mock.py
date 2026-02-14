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
