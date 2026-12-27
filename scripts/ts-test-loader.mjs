/**
 * Minimal Node ESM loader for running the TypeScript sources directly in tests.
 * Resolves the project's `@/` alias and transpiles `.ts` files with the
 * installed TypeScript compiler API.
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const srcRoot = path.join(projectRoot, "src");
const EXTENSIONS = [".ts", ".tsx", ".mts", ".js", ".mjs", ".cjs", ".json"];

function tryResolveFile(basePath) {
  if (existsSync(basePath)) {
    try {
      if (statSync(basePath).isFile()) return basePath;
    } catch {
      // ignore stat errors and keep probing extensions
    }
  }
  for (const ext of EXTENSIONS) {
    const candidate = basePath + ext;
    if (existsSync(candidate)) {
      try {
        if (statSync(candidate).isFile()) return candidate;
      } catch {
        // ignore
      }
    }
  }
  for (const ext of [".ts", ".tsx", ".js", ".mjs"]) {
    const candidate = path.join(basePath, "index" + ext);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  let basePath = null;
  if (specifier.startsWith("@/")) {
    basePath = path.join(srcRoot, specifier.slice(2));
  } else if (
    (specifier.startsWith("./") || specifier.startsWith("../")) &&
    context.parentURL?.startsWith("file:")
  ) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    basePath = path.resolve(parentDir, specifier);
  }

  if (basePath) {
    const resolved = tryResolveFile(basePath);
    if (resolved) {
      return { url: pathToFileURL(resolved).href, shortCircuit: true };
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (
    url.startsWith("file:") &&
    (url.endsWith(".ts") || url.endsWith(".tsx") || url.endsWith(".mts"))
  ) {
    const filePath = fileURLToPath(url);
    const source = readFileSync(filePath, "utf8");
    const output = ts.transpileModule(source, {
      fileName: filePath,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
      },
    });
    return {
      format: "module",
      source: output.outputText,
      shortCircuit: true,
    };
  }
  return nextLoad(url, context);
}
