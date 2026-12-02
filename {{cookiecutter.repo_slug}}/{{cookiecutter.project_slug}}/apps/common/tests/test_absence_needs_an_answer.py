"""A test that asks for a response and asserts only what it lacks passes on a refusal or a missing route too.

So each such test must read the answer first: its status, its JSON, its URL, its data, a header only a real
answer carries, or hand it to a helper that does.
"""

import ast
from pathlib import Path

import pytest


ROOT = Path(__file__).resolve().parents[3]
SUITES = ("apps/*/tests/*.py", "properties/**/*.py", "*/tests/*.py")
VERBS = {"get", "post", "put", "patch", "delete", "head", "options", "generic"}
READS = {"status_code", "json", "url", "data"}
# Content-Type, Vary and the CORS headers come on a 404 too, so only these show the view itself answered.
ANSWER_HEADERS = {
    "location",
    "x-accel-redirect",
    "x-storage-url",
    "etag",
    "content-disposition",
    "x-reauthentication-required",
}


def _is_request(node):
    """A test client's verb, or one of the suite's own helpers that sends through one."""
    if not isinstance(node, ast.Call):
        return False
    func = node.func
    if isinstance(func, ast.Name):
        return func.id in {"call", "headless"}
    if not isinstance(func, ast.Attribute):
        return False
    if func.attr == "call":
        return True
    # `client.session.get` and `client.cookies.get` are dict lookups, so only the client itself counts.
    receiver = func.value
    named = receiver.id if isinstance(receiver, ast.Name) else getattr(receiver, "attr", "")
    return func.attr in VERBS and "client" in named


def _absence(test):
    """The part of an assertion that says something is not there, or None."""
    if isinstance(test, ast.UnaryOp) and isinstance(test.op, ast.Not):
        return test.operand
    if not isinstance(test, ast.Compare) or len(test.ops) != 1:
        return None
    (op,), (right,) = test.ops, test.comparators
    if isinstance(op, ast.NotIn):
        return right
    empty = isinstance(right, ast.Constant) and right.value in (None, False, 0, "")
    empty |= isinstance(right, ast.List) and not right.elts
    empty |= isinstance(right, ast.Dict) and not right.keys
    return test.left if empty and isinstance(op, ast.Is | ast.Eq) else None


def _reads(node, parents):
    """Whether this use of a response looks at what came back, which a refusal would get wrong."""
    parent = parents.get(node)
    if isinstance(parent, ast.Attribute):
        return parent.attr in READS
    if isinstance(parent, ast.Subscript) and parent.value is node:
        key = parent.slice
        if isinstance(key, ast.Constant) and isinstance(key.value, str):
            return key.value.lower() in ANSWER_HEADERS
        return _reads(parent, parents)  # `responses[0]` is read only if what it picks out is
    return isinstance(parent, ast.Call) and node in parent.args


def unguarded(source):
    """Each test function asserting a response lacks something without ever reading it."""
    tree = ast.parse(source)
    parents = {child: node for node in ast.walk(tree) for child in ast.iter_child_nodes(node)}
    found = []
    for function in ast.walk(tree):
        if not isinstance(function, ast.FunctionDef) or not function.name.startswith("test"):
            continue
        nodes = list(ast.walk(function))
        responses = {
            target.id
            for node in nodes
            if isinstance(node, ast.Assign)
            for target in node.targets
            if isinstance(target, ast.Name) and (_is_request(node.value) or "response" in target.id)
        }
        uses = [node for node in nodes if isinstance(node, ast.Name) and node.id in responses]
        read = {node.id for node in uses if _reads(node, parents)}
        for node in nodes:
            subject = _absence(node.test) if isinstance(node, ast.Assert) else None
            if subject is None:
                continue
            within = list(ast.walk(subject))
            sent_here = any(_is_request(part) and not _reads(part, parents) for part in within)
            unread = {part.id for part in within if isinstance(part, ast.Name)} & (responses - read)
            if sent_here or unread:
                found.append(f"{function.name}:{node.lineno}")
    return found


INERT = {
    "a header that a refusal lacks too": """
def test_x(client):
    response = client.get("/x/")
    assert "X-Request-ID" not in response
""",
    "a redirect read only through a default": """
def test_x(client):
    response = client.post("/x/")
    assert "reauthentication_required" not in response.get("Location", "")
""",
    "an answer asked inside the assertion": """
def test_x(self):
    assert "secret" not in self.client.get("/x/").content
""",
    "a helper's answer that comes back empty": """
def test_x(headless):
    answer = headless.call("POST", "/x/")
    assert answer.headers.get("X-Session-Cleared") is None
""",
    "an answer a view gave directly": """
def test_x():
    response = middleware(RequestFactory().get("/x/"))
    assert "X-Request-ID" not in response
""",
    "a header a refusal carries too": """
def test_x(client):
    response = client.get("/x/")
    assert response["Content-Type"] == "application/json"
    assert "secret" not in response
""",
    "one of several answers left unread": """
def test_x(client):
    responses = [client.get("/x/")]
    assert "secret" not in responses[0]
""",
    "a fixture's answer with nothing in it": """
def test_x(call):
    sent = call("delete", "destroy")
    assert not sent.cookies
""",
}

GUARDED = {
    "a status named first": """
def test_x(client):
    response = client.get("/x/")
    assert response.status_code == 200
    assert "X-Request-ID" not in response
""",
    "a body that only a success has": """
def test_x(client):
    body = client.get("/x/").json()
    assert body["results"] == []
""",
    "a header that has to be there": """
def test_x(client):
    response = client.post("/x/")
    assert "error=" in response["Location"]
    assert "reauthentication_required" not in response["Location"]
""",
    "one of several answers read": """
def test_x(client):
    responses = [client.get("/x/")]
    assert responses[0].status_code == 200
    assert "secret" not in responses[0]
""",
    "a helper that checks the refusal": """
def test_x(headless):
    response = headless("post", "/x/")
    assert _refused(response)
    assert "secret" not in response
""",
    "a lookup that sends nothing": """
def test_x(client, config):
    assert client.session.get("seen") is None
    assert config.get("seen") is None
    assert "seen" not in client.cookies
""",
    "absences of what no request answered": """
def helper():
    assert "x" not in []

def test_x():
    assert not False
    assert 1 == 2 - 1
    assert 1 < 2 < 3
    assert len([]) is 0
    assert {} == {}
    assert not handlers[0]()
""",
}


@pytest.mark.parametrize("source", INERT.values(), ids=INERT.keys())
def test_an_absence_with_nothing_read_is_caught(source):
    assert [spot.partition(":")[0] for spot in unguarded(source)] == ["test_x"]


@pytest.mark.parametrize("source", GUARDED.values(), ids=GUARDED.keys())
def test_an_absence_after_reading_the_answer_is_left_alone(source):
    assert unguarded(source) == []


def test_every_suite_reads_an_answer_before_saying_what_it_lacks():
    files = sorted({path for pattern in SUITES for path in ROOT.glob(pattern)})
    assert len(files) > 100, "the globs stopped finding the suites"

    found = [f"{path.relative_to(ROOT)}::{name}" for path in files for name in unguarded(path.read_text())]

    assert found == []
