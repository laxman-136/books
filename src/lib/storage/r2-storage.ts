import "server-only";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl as getS3SignedUrl } from "@aws-sdk/s3-request-presigner";
import type { StorageProvider, UploadObjectParams } from "./types";

export class CloudflareR2StorageProvider implements StorageProvider {
  readonly providerName = "r2" as const;
  readonly bucketName: string;
  private readonly client: S3Client;

  constructor() {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const endpoint =
      process.env.R2_ENDPOINT ||
      (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");

    if (!endpoint || !accessKeyId || !secretAccessKey) {
      throw new Error("Cloudflare R2 credentials are incomplete in server environment.");
    }

    this.bucketName = process.env.R2_BUCKET_NAME || "nagaterra-documents";
    this.client = new S3Client({
      region: "auto",
      endpoint,
      credentials: { accessKeyId, secretAccessKey },
    });
  }

  async upload(params: UploadObjectParams): Promise<{ bucket: string; objectKey: string }> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: params.objectKey,
        Body: params.body,
        ContentType: params.contentType,
      })
    );
    return { bucket: this.bucketName, objectKey: params.objectKey };
  }

  async getSignedUrl(objectKey: string, expiresInSeconds = 300): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: objectKey,
    });
    return getS3SignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  async delete(objectKey: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: objectKey,
      })
    );
  }
}
