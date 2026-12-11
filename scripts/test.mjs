import { build } from "esbuild";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

// Reuse Vite's existing esbuild dependency; tests use Node's built-in test runner.
const directory = await mkdtemp(join(tmpdir(), "nuance-tests-"));
try {
  const outfile = join(directory, "nuance.test.mjs");
  await build({ entryPoints: ["tests/nuance.test.ts"], outfile, bundle: true, platform: "node", format: "esm",
    // Component rendering runs without browser credentials or an authentication session.
    define: { "import.meta.env": "{}", "window.location.href": JSON.stringify("http://localhost/") } });
  const werner = join(directory, "werner.test.mjs");
  await build({ entryPoints: ["tests/werner.test.ts"], outfile:werner, bundle:true, platform:"node", format:"esm" });
  const unified = join(directory, "unified-colors.test.mjs");
  await build({ entryPoints:["tests/unified-colors.test.ts"], outfile:unified, bundle:true, platform:"node", format:"esm" });
  const typefaces = join(directory, "typefaces.test.mjs");
  await build({ entryPoints:["tests/typefaces.test.ts"], outfile:typefaces, bundle:true, platform:"node", format:"esm", define:{"import.meta.env":"{}","window.location.href":JSON.stringify("http://localhost/")} });
  const formStudies = join(directory, "form-studies.test.mjs");
  await build({ entryPoints: ["tests/form-studies.test.ts"], outfile: formStudies, bundle: true, platform: "node", format: "esm" });
  const designExports = join(directory, "design-exports.test.mjs");
  await build({ entryPoints: ["tests/design-exports.test.ts"], outfile: designExports, bundle: true, platform: "node", format: "esm" });
  const result = spawnSync(process.execPath, ["--test", outfile, werner, unified, typefaces, formStudies, designExports, "tests/account-database.test.mjs", "tests/avatar-database.test.mjs", "tests/typeface-database.test.mjs", "tests/form-studies-database.test.mjs", "tests/designs-database.test.mjs"], { stdio: "inherit" });
  process.exitCode = result.status ?? 1;
} finally { await rm(directory, { recursive: true, force: true }); }
