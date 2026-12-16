const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { Parser } = require("acorn");
const jsx = require("acorn-jsx");

const { source, starter, runtime } = JSON.parse(readFileSync(0, "utf8"));
const SourceParser = runtime === "react" ? Parser.extend(jsx()) : Parser;
const options = { ecmaVersion: 2024, sourceType: "module", locations: true };
const findings = [];
const reported = new Set();

function report(code, line) {
  const key = code + ":" + line;
  if (!reported.has(key)) {
    reported.add(key);
    findings.push({ code, line });
  }
}

function fingerprint(tokens) {
  const normalized = tokens.filter(token => token.type.label !== "eof").map(token =>
    ["name", "num", "string", "regexp", "jsxName", "jsxText"].includes(token.type.label) ? token.type.label : String(token.value ?? token.type.label),
  );
  return new Set(normalized.slice(4).map((_, index) =>
    createHash("sha256").update(normalized.slice(index, index + 5).join(" ")).digest("hex").slice(0, 24),
  ));
}

function inspect() {
  const tokens = [];
  let program;
  try {
    program = SourceParser.parse(source, { ...options, onToken: tokens });
  } catch (error) {
    return { findings: [{ code: "SYNTAX", line: error.loc?.line ?? 1 }], fingerprint: [] };
  }
  source.split(/\r?\n/).forEach((line, index) => {
    if (line.length > 120) report("LINE_LENGTH", index + 1);
    if (/^\s*\t/.test(line)) report("TAB_INDENT", index + 1);
  });
  const entry = runtime === "react" ? "default" : "solve";
  const exported = program.body.some(node =>
    (entry === "default" && node.type === "ExportDefaultDeclaration") ||
    (node.type === "ExportNamedDeclaration" && (
      node.declaration?.id?.name === entry ||
      node.declaration?.declarations?.some(declaration => declaration.id.name === entry) ||
      node.specifiers.some(specifier => (specifier.exported.name ?? specifier.exported.value) === entry)
    )),
  );
  if (!exported) report("ENTRY_POINT", 1);

  const allowedPackages = runtime === "react" ? new Set(["react", "react/jsx-runtime"]) : new Set();
  const functions = [];
  const pending = [{ node: program, scope: null }];
  while (pending.length) {
    const { node, scope } = pending.pop();
    const line = node.loc.start.line;
    let current = scope;
    if (["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"].includes(node.type)) {
      current = { line, decisions: 0 };
      functions.push(current);
    }
    if (current && ["IfStatement", "ConditionalExpression", "LogicalExpression", "SwitchCase", "CatchClause", "ForStatement", "ForOfStatement", "ForInStatement", "WhileStatement", "DoWhileStatement"].includes(node.type)) {
      current.decisions++;
    }
    if (node.type === "ImportExpression" || (node.source?.type === "Literal" && !allowedPackages.has(node.source.value))) {
      report("RISKY_IMPORT", line);
    }
    if (["Identifier", "JSXIdentifier"].includes(node.type) &&
      ["eval", "Function", "require", "process", "fetch", "dangerouslySetInnerHTML"].includes(node.name)) {
      report("RISKY_CALL", line);
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child?.type) pending.push({ node: child, scope: current });
      } else if (value?.type) {
        pending.push({ node: value, scope: current });
      }
    }
  }
  for (const scope of functions) if (scope.decisions > 12) report("COMPLEXITY", scope.line);
  const starterTokens = [];
  try { SourceParser.parse(starter, { ...options, onToken: starterTokens }); } catch { /* A non-parsing starter contributes no tokens. */ }
  const baseline = fingerprint(starterTokens);
  return { findings, fingerprint: [...fingerprint(tokens)].filter(hash => !baseline.has(hash)).sort() };
}

process.stdout.write(JSON.stringify(inspect()));
