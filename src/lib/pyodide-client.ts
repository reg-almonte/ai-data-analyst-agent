import type { PythonResult } from "./types";

const PYODIDE_INDEX_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const PYTHON_TIMEOUT_MS = 25000;

const WORKER_SOURCE = `
let pyodideReady = null;

async function initPyodide() {
  if (!pyodideReady) {
    importScripts("${PYODIDE_INDEX_URL}pyodide.js");
    pyodideReady = (async () => {
      const pyodide = await loadPyodide({ indexURL: "${PYODIDE_INDEX_URL}" });
      await pyodide.loadPackage(["pandas", "numpy", "matplotlib"]);
      return pyodide;
    })();
  }
  return pyodideReady;
}

self.onmessage = async (event) => {
  const { id, code, rowsJson } = event.data;
  const start = performance.now();
  try {
    const pyodide = await initPyodide();
    pyodide.globals.set("__rows_json__", rowsJson || "[]");
    pyodide.globals.set("__user_code__", code);

    const resultJson = await pyodide.runPythonAsync(\`
import io, json, base64, contextlib
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

plt.close("all")
df = pd.DataFrame(json.loads(__rows_json__))
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    exec(__user_code__, {"pd": pd, "np": np, "plt": plt, "df": df, "json": json})

img_b64 = None
if plt.get_fignums():
    img_buf = io.BytesIO()
    plt.tight_layout()
    plt.savefig(img_buf, format="png", dpi=130, bbox_inches="tight")
    img_b64 = base64.b64encode(img_buf.getvalue()).decode("ascii")
    plt.close("all")

json.dumps({"stdout": buf.getvalue(), "imageBase64": img_b64})
\`);

    const parsed = JSON.parse(resultJson);
    self.postMessage({
      id,
      ok: true,
      stdout: parsed.stdout || "",
      imageBase64: parsed.imageBase64 || undefined,
      executionMs: Math.round(performance.now() - start),
    });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      executionMs: Math.round(performance.now() - start),
    });
  }
};
`;

let workerInstance: Worker | null = null;
let requestCounter = 0;

function getWorker(): Worker {
  if (typeof window === "undefined") {
    throw new Error("Pyodide can only run in the browser.");
  }
  if (!workerInstance) {
    const blob = new Blob([WORKER_SOURCE], { type: "text/javascript" });
    workerInstance = new Worker(URL.createObjectURL(blob));
  }
  return workerInstance;
}

export function runPyodide(
  code: string,
  rows: Record<string, unknown>[]
): Promise<PythonResult> {
  return new Promise((resolve, reject) => {
    const worker = getWorker();
    const id = ++requestCounter;

    const timer = setTimeout(() => {
      worker.terminate();
      workerInstance = null;
      reject(new Error("Python execution timed out after 25s."));
    }, PYTHON_TIMEOUT_MS);

    const onMessage = (event: MessageEvent) => {
      if (event.data?.id !== id) return;
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      if (event.data.ok) {
        resolve({
          stdout: event.data.stdout,
          imageBase64: event.data.imageBase64,
          executionMs: event.data.executionMs,
        });
      } else {
        reject(new Error(event.data.error || "Python execution failed."));
      }
    };

    worker.addEventListener("message", onMessage);
    worker.postMessage({
      id,
      code,
      rowsJson: JSON.stringify(rows.slice(0, 1000)),
    });
  });
}
