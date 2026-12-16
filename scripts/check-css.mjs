import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import postcss from "postcss";

// Enforce the source formatting rules in docs/CSS_CONVENTIONS.md.
async function stylesheets(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(entries.map(entry => {
        const path = join(directory, entry.name);
        return entry.isDirectory() ? stylesheets(path) : entry.name.endsWith(".css") ? [path] : [];
    }));
    return nested.flat();
}

const failures = [];
const files = await stylesheets("src");
for (const file of files) {
    const source = await readFile(file, "utf8");
    const lines = source.split("\n");
    const root = postcss.parse(source, { from: file });
    root.walk(node => {
        if (node.type === "comment") return;
        let depth = 0;
        for (let parent = node.parent; parent?.type !== "root"; parent = parent.parent) depth++;
        const { line, column } = node.source.start;
        const report = message => failures.push(`${file}:${line}: ${message}`);
        if (column !== depth * 4 + 1 || /\S/.test(lines[line - 1].slice(0, column - 1))) {
            report("Start each rule and declaration on its own line with four-space indentation.");
        }
        if (node.type === "decl") {
            if (node.raws.between !== ": ") report("Use a single space after the declaration colon.");
            if (source[node.source.end.offset - 1] !== ";") report("End every declaration with a semicolon.");
        }
        if (node.nodes) {
            const closing = node.source.end;
            if (lines[closing.line - 1] !== `${"    ".repeat(depth)}}`) {
                report("Put the closing brace on its own line with four-space indentation.");
            }
        }
    });
}

if (failures.length) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
} else {
    console.log(`CSS formatting passed (${files.length} stylesheets).`);
}
