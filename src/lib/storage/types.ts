export interface UploadObjectParams {
  objectKey: string;
  body: Buffer | Uint8Array;
  contentType: string;
}

export interface StorageProvider {
  readonly providerName: "supabase" | "r2";
  readonly bucketName: string;
  upload(params: UploadObjectParams): Promise<{ bucket: string; objectKey: string }>;
  getSignedUrl(objectKey: string, expiresInSeconds?: number): Promise<string>;
  delete(objectKey: string): Promise<void>;
}
