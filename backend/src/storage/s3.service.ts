import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { randomBytes } from 'crypto';

/**
 * S3 asset storage, mirroring the Laravel `s3` disk usage for lucky-draw
 * assets. Uploads objects with public-read visibility and returns the stored
 * object key (the "path"), just like the Filament AssetResource.
 */
@Injectable()
export class S3Service {
  private readonly logger = new Logger(S3Service.name);
  private readonly client: S3Client | null;
  private readonly bucket: string;
  private readonly directory: string;
  private readonly cdnUrl: string;
  private readonly acl?: string;

  constructor(private readonly config: ConfigService) {
    this.bucket = this.config.get<string>('AWS_BUCKET') || '';
    // Standardized directory name (Laravel mixed "lucky-assets" and "luckyassets").
    this.directory = this.config.get<string>('AWS_ASSET_DIRECTORY') || 'lucky-assets';
    this.cdnUrl = (this.config.get<string>('AWS_URL') || '').replace(/\/$/, '');
    // Optional object ACL. Leave empty for buckets with ACLs disabled
    // ("Bucket owner enforced"); public access is served via bucket policy/CloudFront.
    this.acl = this.config.get<string>('AWS_ACL') || undefined;

    const accessKeyId = this.config.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('AWS_SECRET_ACCESS_KEY');
    const region = this.config.get<string>('AWS_DEFAULT_REGION') || 'ap-southeast-1';

    if (accessKeyId && secretAccessKey) {
      this.client = new S3Client({
        region,
        credentials: { accessKeyId, secretAccessKey },
        forcePathStyle: this.config.get<string>('AWS_USE_PATH_STYLE_ENDPOINT') === 'true',
      });
    } else {
      this.client = null;
      this.logger.warn('AWS credentials not configured; S3 uploads will fail until set.');
    }
  }

  /** Upload a file buffer and return the stored object key (path). */
  async upload(buffer: Buffer, originalName: string, mimeType: string): Promise<string> {
    if (!this.client) {
      throw new Error('S3 client is not configured (missing AWS credentials).');
    }
    const ext = this.extensionFor(originalName, mimeType);
    const key = `${this.directory}/${randomBytes(20).toString('hex')}${ext}`;
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        // Only send ACL when explicitly configured (buckets with ACLs disabled reject it).
        ...(this.acl ? { ACL: this.acl as any } : {}),
      }),
    );
    return key;
  }

  /** Delete an object by key. Never throws (matches best-effort Laravel cleanup). */
  async delete(path: string | null | undefined): Promise<void> {
    if (!path || !this.client) return;
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: path }));
    } catch (error) {
      this.logger.warn(`Failed to delete S3 object ${path}: ${(error as Error).message}`);
    }
  }

  /** Build the public CDN URL for an object key. */
  urlFor(path: string): string {
    return `${this.cdnUrl}/${path}`;
  }

  private extensionFor(originalName: string, mimeType: string): string {
    const fromName = originalName.includes('.') ? `.${originalName.split('.').pop()}` : '';
    if (fromName) return fromName.toLowerCase();
    const map: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/gif': '.gif',
      'image/webp': '.webp',
      'image/svg+xml': '.svg',
    };
    return map[mimeType] || '';
  }
}
