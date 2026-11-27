"""Directed acyclic graph helpers used by workflows.

Nodes are any hashable values (workflow node ids are strings). Edges are
``(source, target)`` tuples meaning *target depends on source*.
"""

from collections import deque
from typing import Dict, Hashable, Iterable, List, Optional, Sequence, Set, Tuple, TypeVar

N = TypeVar("N", bound=Hashable)
Edge = Tuple[N, N]


class DAGError(ValueError):
    """Base class for DAG validation errors."""


class UnknownNodeError(DAGError):
    def __init__(self, node: Hashable) -> None:
        self.node = node
        super().__init__(f"Edge references unknown node '{node}'")


class CycleError(DAGError):
    def __init__(self, cycle: Sequence[Hashable]) -> None:
        self.cycle = list(cycle)
        path = " -> ".join(str(node) for node in self.cycle)
        super().__init__(f"Workflow contains a cycle: {path}")


def build_adjacency(nodes: Iterable[N], edges: Iterable[Edge]) -> Dict[N, List[N]]:
    """Return ``{node: [downstream nodes]}`` preserving node order."""
    adjacency: Dict[N, List[N]] = {node: [] for node in nodes}
    for source, target in edges:
        if source not in adjacency:
            raise UnknownNodeError(source)
        if target not in adjacency:
            raise UnknownNodeError(target)
        if target not in adjacency[source]:
            adjacency[source].append(target)
    return adjacency


def upstream_map(nodes: Iterable[N], edges: Iterable[Edge]) -> Dict[N, Set[N]]:
    """Return ``{node: {direct dependencies}}``."""
    node_list = list(nodes)
    upstream: Dict[N, Set[N]] = {node: set() for node in node_list}
    for source, target in edges:
        if source not in upstream:
            raise UnknownNodeError(source)
        if target not in upstream:
            raise UnknownNodeError(target)
        upstream[target].add(source)
    return upstream


def find_cycle(nodes: Iterable[N], edges: Iterable[Edge]) -> Optional[List[N]]:
    """Return one cycle as a node path (first node repeated at the end) or None.

    Uses an iterative depth-first search so very large graphs cannot hit the
    recursion limit.
    """
    adjacency = build_adjacency(nodes, edges)
    white, gray, black = 0, 1, 2
    color: Dict[N, int] = {node: white for node in adjacency}
    parent: Dict[N, Optional[N]] = {}

    for root in adjacency:
        if color[root] != white:
            continue
        parent[root] = None
        stack: List[Tuple[N, int]] = [(root, 0)]
        color[root] = gray
        while stack:
            node, index = stack[-1]
            children = adjacency[node]
            if index < len(children):
                stack[-1] = (node, index + 1)
                child = children[index]
                if color[child] == white:
                    color[child] = gray
                    parent[child] = node
                    stack.append((child, 0))
                elif color[child] == gray:
                    # Back edge -> reconstruct the cycle path.
                    cycle: List[N] = [child]
                    current: Optional[N] = node
                    while current is not None and current != child:
                        cycle.append(current)
                        current = parent.get(current)
                    cycle.append(child)
                    cycle.reverse()
                    return cycle
            else:
                color[node] = black
                stack.pop()
    return None


def has_cycle(nodes: Iterable[N], edges: Iterable[Edge]) -> bool:
    return find_cycle(nodes, edges) is not None


def topological_sort(nodes: Iterable[N], edges: Iterable[Edge]) -> List[N]:
    """Kahn's algorithm. Ties are broken by the original node order.

    Raises :class:`CycleError` when the graph is not acyclic.
    """
    node_list = list(nodes)
    edge_list = list(edges)
    adjacency = build_adjacency(node_list, edge_list)
    order_index = {node: index for index, node in enumerate(node_list)}
    in_degree: Dict[N, int] = {node: 0 for node in node_list}
    for targets in adjacency.values():
        for target in targets:
            in_degree[target] += 1

    ready = deque(sorted((n for n in node_list if in_degree[n] == 0), key=order_index.__getitem__))
    result: List[N] = []
    while ready:
        node = ready.popleft()
        result.append(node)
        newly_ready = []
        for target in adjacency[node]:
            in_degree[target] -= 1
            if in_degree[target] == 0:
                newly_ready.append(target)
        for target in sorted(newly_ready, key=order_index.__getitem__):
            ready.append(target)

    if len(result) != len(node_list):
        cycle = find_cycle(node_list, edge_list) or [n for n in node_list if n not in result]
        raise CycleError(cycle)
    return result


def topological_levels(nodes: Iterable[N], edges: Iterable[Edge]) -> List[List[N]]:
    """Group nodes into levels; every node only depends on earlier levels."""
    node_list = list(nodes)
    edge_list = list(edges)
    order = topological_sort(node_list, edge_list)
    upstream = upstream_map(node_list, edge_list)
    level: Dict[N, int] = {}
    for node in order:
        level[node] = 1 + max((level[dep] for dep in upstream[node]), default=-1)
    levels: List[List[N]] = [[] for _ in range(max(level.values(), default=-1) + 1)]
    for node in order:
        levels[level[node]].append(node)
    return levels


def descendants(node: N, nodes: Iterable[N], edges: Iterable[Edge]) -> Set[N]:
    """All nodes reachable from ``node`` (excluding the node itself)."""
    adjacency = build_adjacency(nodes, edges)
    seen: Set[N] = set()
    queue = deque(adjacency.get(node, []))
    while queue:
        current = queue.popleft()
        if current in seen:
            continue
        seen.add(current)
        queue.extend(adjacency[current])
    return seen


def validate_dag(nodes: Sequence[N], edges: Sequence[Edge]) -> List[str]:
    """Return a list of human readable problems (empty when the DAG is valid)."""
    errors: List[str] = []
    seen: Set[N] = set()
    for node in nodes:
        if node in seen:
            errors.append(f"Duplicate node id '{node}'")
        seen.add(node)

    seen_edges: Set[Tuple[N, N]] = set()
    for source, target in edges:
        if source not in seen:
            errors.append(f"Edge source '{source}' does not exist")
        if target not in seen:
            errors.append(f"Edge target '{target}' does not exist")
        if source == target:
            errors.append(f"Node '{source}' cannot depend on itself")
        if (source, target) in seen_edges:
            errors.append(f"Duplicate edge '{source}' -> '{target}'")
        seen_edges.add((source, target))

    if not errors:
        cycle = find_cycle(list(dict.fromkeys(nodes)), list(edges))
        if cycle:
            errors.append(str(CycleError(cycle)))
    return errors
