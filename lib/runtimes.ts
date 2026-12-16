export const runtimes = ["python", "javascript", "react"] as const;
export type Runtime = (typeof runtimes)[number];

export const runtimeDetails = {
  python: { label: "Python", filename: "solution.py", engine: "python-engine/1.0.2" },
  javascript: { label: "JavaScript", filename: "solution.js", engine: "javascript-engine/1.0.0" },
  react: { label: "React", filename: "solution.jsx", engine: "react-engine/1.0.0" },
} as const;

export type SourceFile = (typeof runtimeDetails)[Runtime]["filename"];
