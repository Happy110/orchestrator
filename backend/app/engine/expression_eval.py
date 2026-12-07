"""Safe expression evaluator for workflow conditional nodes.

Evaluates a subset of Python expressions against a runtime context dict.
Uses ast.parse to prevent arbitrary code execution.

Supported:
  - Literals: numbers, strings, booleans, None, lists
  - Names: variable lookups from context (supports dot notation via nested dicts)
  - Comparisons: ==, !=, <, <=, >, >=, in, not in
  - BoolOps: and, or
  - UnaryOps: not, -
  - BinOps: +, -, *, /, //, %, **
  - Ternary: x if cond else y
  - Safe string methods: .upper() .lower() .strip() .startswith() .endswith() .contains()
  - Safe builtins: len(), str(), int(), float(), bool(), abs(), round(), min(), max()
"""

import ast
import operator
from typing import Any, Dict

_CMP_OPS = {
    ast.Eq:    operator.eq,
    ast.NotEq: operator.ne,
    ast.Lt:    operator.lt,
    ast.LtE:   operator.le,
    ast.Gt:    operator.gt,
    ast.GtE:   operator.ge,
    ast.In:    lambda a, b: a in b,
    ast.NotIn: lambda a, b: a not in b,
}

_BIN_OPS = {
    ast.Add:  operator.add,
    ast.Sub:  operator.sub,
    ast.Mult: operator.mul,
    ast.Div:  operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod:  operator.mod,
    ast.Pow:  operator.pow,
}

_UNARY_OPS = {
    ast.Not:  operator.not_,
    ast.USub: operator.neg,
    ast.UAdd: operator.pos,
}

_SAFE_BUILTINS: Dict[str, Any] = {
    "len": len,
    "str": str,
    "int": int,
    "float": float,
    "bool": bool,
    "abs": abs,
    "round": round,
    "min": min,
    "max": max,
    "True": True,
    "False": False,
    "None": None,
}

_SAFE_STR_METHODS = {"upper", "lower", "strip", "lstrip", "rstrip", "startswith", "endswith", "replace", "split", "count", "find"}


class ExpressionError(ValueError):
    """Raised for invalid or unsafe expressions."""


def _eval_node(node: ast.AST, ctx: Dict[str, Any]) -> Any:
    if isinstance(node, ast.Expression):
        return _eval_node(node.body, ctx)

    if isinstance(node, ast.Constant):
        return node.value

    if isinstance(node, ast.Name):
        name = node.id
        if name in ctx:
            return ctx[name]
        if name in _SAFE_BUILTINS:
            return _SAFE_BUILTINS[name]
        raise ExpressionError(f"Unknown variable: '{name}'")

    if isinstance(node, ast.Attribute):
        obj = _eval_node(node.value, ctx)
        attr = node.attr
        if isinstance(obj, str) and attr in _SAFE_STR_METHODS:
            return getattr(obj, attr)
        # Allow dict attribute-style access
        if isinstance(obj, dict) and attr in obj:
            return obj[attr]
        raise ExpressionError(f"Attribute '{attr}' not allowed")

    if isinstance(node, ast.Subscript):
        obj = _eval_node(node.value, ctx)
        key = _eval_node(node.slice, ctx)
        return obj[key]

    if isinstance(node, ast.List):
        return [_eval_node(el, ctx) for el in node.elts]

    if isinstance(node, ast.Tuple):
        return tuple(_eval_node(el, ctx) for el in node.elts)

    if isinstance(node, ast.BinOp):
        op_type = type(node.op)
        if op_type not in _BIN_OPS:
            raise ExpressionError(f"Operator {op_type.__name__} not allowed")
        left = _eval_node(node.left, ctx)
        right = _eval_node(node.right, ctx)
        return _BIN_OPS[op_type](left, right)

    if isinstance(node, ast.UnaryOp):
        op_type = type(node.op)
        if op_type not in _UNARY_OPS:
            raise ExpressionError(f"Unary operator {op_type.__name__} not allowed")
        return _UNARY_OPS[op_type](_eval_node(node.operand, ctx))

    if isinstance(node, ast.BoolOp):
        values = [_eval_node(v, ctx) for v in node.values]
        if isinstance(node.op, ast.And):
            result = True
            for v in values:
                result = result and v
            return result
        # Or
        result = False
        for v in values:
            result = result or v
        return result

    if isinstance(node, ast.Compare):
        left = _eval_node(node.left, ctx)
        for op, comparator in zip(node.ops, node.comparators):
            op_type = type(op)
            if op_type not in _CMP_OPS:
                raise ExpressionError(f"Comparison operator {op_type.__name__} not allowed")
            right = _eval_node(comparator, ctx)
            if not _CMP_OPS[op_type](left, right):
                return False
            left = right
        return True

    if isinstance(node, ast.IfExp):
        condition = _eval_node(node.test, ctx)
        return _eval_node(node.body, ctx) if condition else _eval_node(node.orelse, ctx)

    if isinstance(node, ast.Call):
        func = _eval_node(node.func, ctx)
        args = [_eval_node(a, ctx) for a in node.args]
        kwargs = {kw.arg: _eval_node(kw.value, ctx) for kw in node.keywords if kw.arg}
        return func(*args, **kwargs)

    raise ExpressionError(f"Unsupported expression node: {type(node).__name__}")


def evaluate(expression: str, context: Dict[str, Any]) -> Any:
    """Evaluate *expression* against *context*. Returns the result.

    Raises ExpressionError on parse or evaluation failures.
    """
    expression = expression.strip()
    if not expression:
        raise ExpressionError("Expression is empty")
    try:
        tree = ast.parse(expression, mode="eval")
    except SyntaxError as exc:
        raise ExpressionError(f"Syntax error in expression: {exc}") from exc
    try:
        return _eval_node(tree, context)
    except ExpressionError:
        raise
    except Exception as exc:
        raise ExpressionError(f"Evaluation error: {exc}") from exc


def evaluate_bool(expression: str, context: Dict[str, Any]) -> bool:
    """Evaluate *expression* and coerce the result to bool."""
    return bool(evaluate(expression, context))
