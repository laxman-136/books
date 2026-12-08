import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { StorageProvider, UploadObjectParams } from "./types";

export class SupabaseStorageProvider implements StorageProvider {
  readonly providerName = "supabase" as const;
  readonly bucketName: string;

  constructor(bucketName = process.env.SUPABASE_STORAGE_BUCKET || "nagaterra-documents") {
    this.bucketName = bucketName;
  }

  private async ensurePrivateBucket() {
    const admin = createAdminSupabaseClient();
    const { data: existing } = await admin.storage.getBucket(this.bucketName);
    if (!existing) {
      const { error } = await admin.storage.createBucket(this.bucketName, {
        public: false,
        fileSizeLimit: 15 * 1024 * 1024,
      });
      if (error && !error.message.toLowerCase().includes("already exists")) {
        throw new Error(`Could not create private storage bucket "${this.bucketName}": ${error.message}`);
      }
    }
  }

  async upload(params: UploadObjectParams): Promise<{ bucket: string; objectKey: string }> {
    const admin = createAdminSupabaseClient();
    let { error } = await admin.storage
      .from(this.bucketName)
      .upload(params.objectKey, params.body, {
        contentType: params.contentType,
        upsert: false,
      });

    if (error && error.message.toLowerCase().includes("bucket not found")) {
      await this.ensurePrivateBucket();
      const retry = await admin.storage
        .from(this.bucketName)
        .upload(params.objectKey, params.body, {
          contentType: params.contentType,
          upsert: false,
        });
      error = retry.error;
    }

    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    return { bucket: this.bucketName, objectKey: params.objectKey };
  }

  async getSignedUrl(objectKey: string, expiresInSeconds = 300): Promise<string> {
    const admin = createAdminSupabaseClient();
    const { data, error } = await admin.storage
      .from(this.bucketName)
      .createSignedUrl(objectKey, expiresInSeconds);
    if (error || !data?.signedUrl) {
      throw new Error(`Failed to generate signed URL: ${error?.message ?? "Unknown error"}`);
    }
    return data.signedUrl;
  }

  async delete(objectKey: string): Promise<void> {
    const admin = createAdminSupabaseClient();
    const { error } = await admin.storage.from(this.bucketName).remove([objectKey]);
    if (error) {
      throw new Error(`Supabase Storage delete failed: ${error.message}`);
    }
  }
}
