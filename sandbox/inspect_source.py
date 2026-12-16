import ast
import hashlib
import io
import json
import keyword
import re
import sys
import tokenize


def fingerprint(source):
    ignored = {tokenize.COMMENT, tokenize.NL, tokenize.NEWLINE, tokenize.ENDMARKER, tokenize.ENCODING}
    result = []
    try:
        for item in tokenize.generate_tokens(io.StringIO(source).readline):
            if item.type in ignored:
                continue
            token = item.string
            if item.type == tokenize.NAME and not keyword.iskeyword(token):
                token = "<name>"
            elif item.type in (tokenize.NUMBER, tokenize.STRING):
                token = "<literal>"
            elif item.type in (tokenize.INDENT, tokenize.DEDENT):
                token = tokenize.tok_name[item.type]
            result.append(token)
    except (tokenize.TokenError, IndentationError):
        return set()
    return {
        hashlib.sha256(" ".join(result[index:index + 8]).encode()).hexdigest()[:24]
        for index in range(len(result) - 7)
    }


def inspect_source(source):
    findings = []

    def report(code, line):
        findings.append({"code": code, "line": line})

    for line_number, line in enumerate(source.splitlines(), 1):
        if len(line) > 100:
            report("LINE_LENGTH", line_number)
        if re.match(r"^ +\t|^\t", line):
            report("TAB_INDENT", line_number)
    try:
        root = ast.parse(source)
        compile(root, "solution.py", "exec")
    except SyntaxError as error:
        report("SYNTAX", error.lineno or 1)
        return findings
    if not any(isinstance(node, ast.FunctionDef) and node.name == "solve" for node in root.body):
        report("ENTRY_POINT", 1)

    risky_modules = {"ctypes", "marshal", "pickle", "socket", "subprocess", "importlib"}
    risky_calls = {"eval", "exec", "compile", "__import__", "builtins.eval", "builtins.exec",
                   "os.system", "os.popen", "yaml.load", "tempfile.mktemp"}
    aliases = {}
    for node in ast.walk(root):
        if isinstance(node, ast.Import):
            for alias in node.names:
                aliases[alias.asname or alias.name.split(".")[0]] = alias.name if alias.asname else alias.name.split(".")[0]
                if alias.name.split(".")[0] in risky_modules:
                    report("RISKY_IMPORT", node.lineno)
        if isinstance(node, ast.ImportFrom):
            module = node.module or ""
            for alias in node.names:
                aliases[alias.asname or alias.name] = module + "." + alias.name
            if module.split(".")[0] in risky_modules:
                report("RISKY_IMPORT", node.lineno)

    branches = (ast.If, ast.IfExp, ast.For, ast.AsyncFor, ast.While, ast.ExceptHandler, ast.comprehension, ast.match_case)
    for node in ast.walk(root):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            complexity = 1 + sum(isinstance(child, branches) for child in ast.walk(node))
            complexity += sum(len(child.values) - 1 for child in ast.walk(node) if isinstance(child, ast.BoolOp))
            if complexity > 12:
                report("COMPLEXITY", node.lineno)
        if isinstance(node, ast.ExceptHandler) and node.type is None:
            report("BARE_EXCEPT", node.lineno)
        if isinstance(node, ast.Call):
            target = ast.unparse(node.func)
            base, _, member = target.partition(".")
            target = aliases.get(base, base) + ("." + member if member else "")
            if target in risky_calls:
                report("RISKY_CALL", node.lineno)
            if any(kw.arg == "shell" and isinstance(kw.value, ast.Constant) and kw.value.value is True for kw in node.keywords):
                report("SHELL_TRUE", node.lineno)
    return findings


payload = json.load(sys.stdin)
source = payload["source"]
try:
    findings = inspect_source(source)
    token_fingerprint = sorted(fingerprint(source) - fingerprint(payload["starter"]))[:2048]
except (RecursionError, MemoryError, ValueError):
    findings = [{"code": "ANALYSIS_LIMIT", "line": 1}]
    token_fingerprint = []
unique = {(finding["line"], finding["code"]): finding for finding in findings}
print(json.dumps({
    "findings": [unique[key] for key in sorted(unique)],
    "fingerprint": token_fingerprint,
}))
