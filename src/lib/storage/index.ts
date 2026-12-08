import "server-only";
import { CloudflareR2StorageProvider } from "./r2-storage";
import { SupabaseStorageProvider } from "./supabase-storage";
import type { StorageProvider } from "./types";

export function getStorageProvider(override?: "supabase" | "r2"): StorageProvider {
  const provider = override ?? (process.env.STORAGE_PROVIDER === "r2" ? "r2" : "supabase");
  if (provider === "r2") {
    return new CloudflareR2StorageProvider();
  }
  return new SupabaseStorageProvider();
}

export type { StorageProvider, UploadObjectParams } from "./types";
