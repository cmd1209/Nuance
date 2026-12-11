import { createDesignExportModel } from "./designModel";
import { createExportFiles, DESIGN_EXPORT_FORMATS, type DesignExportFormat } from "./designFormats";
import { zipTextFiles } from "./zip";

export function prepareDesignDownload(document: unknown, format: DesignExportFormat) {
  if (!DESIGN_EXPORT_FORMATS.some(item => item.id === format)) throw new Error("Choose a supported export format.");
  const model = createDesignExportModel(document), files = createExportFiles(model, format);
  const name = model.design.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64) || "design";
  if (format === "project" || format === "tokens") return { name: `nuance-${name}.${format === "project" ? "nuance" : "tokens"}.json`,
    blob: new Blob([files[0].content], { type: "application/json;charset=utf-8" }) };
  return { name: `nuance-${name}-${format}.zip`, blob: new Blob([zipTextFiles(files)], { type: "application/zip" }) };
}

export function downloadDesign(document: unknown, format: DesignExportFormat) {
  const file = prepareDesignDownload(document, format), url = URL.createObjectURL(file.blob);
  const link = documentAnchor(url, file.name);
  try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
}
function documentAnchor(url: string, name: string) {
  const link = document.createElement("a");
  link.href = url; link.download = name; document.body.append(link);
  return link;
}
