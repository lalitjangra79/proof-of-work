const { readFileSync } = require("node:fs");
const vm = require("node:vm");

function normalizeMarkup(markup) {
  const { parseFragment, serialize } = require("parse5");
  const fragment = parseFragment(markup);
  const pending = [fragment];
  while (pending.length) {
    const parent = pending.pop();
    if (parent.attrs) {
      parent.attrs = parent.attrs
        .filter(({ name }) => name !== "class" && name !== "style" && !name.startsWith("data-"))
        .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
    }
    if (parent.childNodes) {
      parent.childNodes = parent.childNodes.filter(child =>
        child.nodeName !== "#comment" && (child.nodeName !== "#text" || child.value.trim().length > 0),
      );
      pending.push(...parent.childNodes);
    }
  }
  return serialize(fragment);
}

async function main() {
  const { source, input, runtime } = JSON.parse(readFileSync(0, "utf8"));
  const react = runtime === "react";
  const sourceText = react
    ? require("sucrase").transform(source, { transforms: ["jsx"], jsxRuntime: "automatic", production: true }).code
    : source;
  const context = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
  const candidate = new vm.SourceTextModule(sourceText, { context });
  const dependencies = new Map();
  await candidate.link(specifier => {
    if (!react || !["react", "react/jsx-runtime"].includes(specifier)) throw new Error("Unsupported import");
    if (!dependencies.has(specifier)) {
      const exports = require(specifier);
      const entries = [...Object.entries(exports), ["default", exports]];
      dependencies.set(specifier, new vm.SyntheticModule(entries.map(([name]) => name), function () {
        for (const [name, value] of entries) this.setExport(name, value);
      }, { context }));
    }
    return dependencies.get(specifier);
  });
  await candidate.evaluate();
  const entry = candidate.namespace[react ? "default" : "solve"];
  if (typeof entry !== "function") throw new Error("Missing entry point");
  const props = vm.runInContext("JSON.parse", context)(JSON.stringify(input));
  const output = react
    ? normalizeMarkup(require("react-dom/server").renderToStaticMarkup(require("react").createElement(entry, props)))
    : await entry(props);
  const encoded = JSON.stringify(output);
  if (encoded === undefined) throw new Error("Return a JSON value");
  process.stdout.write(encoded);
}

main().catch(() => { process.exitCode = 1; });
