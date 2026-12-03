import type { SupabaseClient } from "@supabase/supabase-js";
import { readDesign, type DesignDocument, type SavedDesign } from "../domain/designs";

const columns = "id,document,updated_at";
export function readSavedDesign(row: { id: unknown; document: unknown; updated_at: unknown }): SavedDesign {
  const document = readDesign(row.document);
  if (row.id !== document.id || typeof row.updated_at !== "string" || !Number.isFinite(Date.parse(row.updated_at))) throw new Error("This saved design could not be read.");
  return { document, updatedAt: row.updated_at };
}
export async function loadDesigns(client: SupabaseClient, owner: string): Promise<SavedDesign[]> {
  const { data, error } = await client.from("designs").select(columns).eq("owner_id", owner).order("updated_at", { ascending: false }).order("id");
  if (error) throw error;
  return data.map(readSavedDesign);
}
export async function saveDesign(client: SupabaseClient, owner: string, value: DesignDocument, updating: boolean): Promise<SavedDesign> {
  const document = readDesign(value);
  const query = updating ? client.from("designs").update({ document }).eq("owner_id", owner).eq("id", document.id)
    : client.from("designs").insert({ owner_id: owner, id: document.id, document });
  const { data, error } = await query.select(columns).single();
  if (error) throw error;
  return readSavedDesign(data);
}
export async function deleteDesign(client: SupabaseClient, owner: string, id: string): Promise<void> {
  const { error } = await client.from("designs").delete().eq("owner_id", owner).eq("id", id);
  if (error) throw error;
}
