import { promises as fs } from 'fs';
import { join, extname } from 'path';
import { randomUUID } from 'crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

let r2Client: S3Client | null = null;

function getR2Config() {
    const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
    const bucketName = process.env.R2_BUCKET_NAME?.trim();
    const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, '');
    const accountId = process.env.R2_ACCOUNT_ID?.trim();
    const endpoint =
        process.env.R2_ENDPOINT?.trim().replace(/\/+$/, '') ||
        (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);

    if (!accessKeyId || !secretAccessKey || !bucketName || !publicUrl || !endpoint) {
        return null;
    }

    return { accessKeyId, secretAccessKey, bucketName, publicUrl, endpoint };
}

function getR2Client(endpoint: string, accessKeyId: string, secretAccessKey: string): S3Client {
    if (!r2Client) {
        r2Client = new S3Client({
            region: 'auto',
            endpoint,
            credentials: { accessKeyId, secretAccessKey },
        });
    }
    return r2Client;
}

function resolveExtensionAndMime(
    file: any,
    dataUriMime?: string,
): { ext: string; contentType: string } {
    const mime = (dataUriMime || file?.mimetype || '').toLowerCase();
    const origExt = file?.originalname ? extname(file.originalname).toLowerCase() : '';

    if (mime.includes('pdf') || origExt === '.pdf') {
        return { ext: '.pdf', contentType: 'application/pdf' };
    }
    if (mime.includes('png') || origExt === '.png') {
        return { ext: '.png', contentType: 'image/png' };
    }
    if (mime.includes('webp') || origExt === '.webp') {
        return { ext: '.webp', contentType: 'image/webp' };
    }
    if (mime.includes('jpeg') || mime.includes('jpg') || origExt === '.jpg' || origExt === '.jpeg') {
        return { ext: '.jpg', contentType: 'image/jpeg' };
    }
    return { ext: origExt || '.jpg', contentType: mime || 'image/jpeg' };
}

/**
 * Uploads an image/document to Cloudflare R2 if configured, otherwise saves locally under `uploads/`.
 * @returns Public Cloudflare R2 HTTPS URL or relative `/uploads/...` path.
 */
export async function saveLocalPhoto(
    file: Express.Multer.File | { buffer: Buffer; mimetype?: string; originalname?: string } | Buffer | string | null | undefined,
    subfolder: string = 'attendance',
): Promise<string> {
    if (!file) {
        return '';
    }

    let buffer: Buffer;
    let dataUriMime: string | undefined;

    if (typeof file === 'string') {
        if (file.startsWith('data:')) {
            const matches = file.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
            if (matches && matches.length === 3) {
                dataUriMime = matches[1];
                buffer = Buffer.from(matches[2], 'base64');
            } else {
                buffer = Buffer.from(file, 'base64');
            }
        } else if (file.startsWith('/uploads/') || file.startsWith('http')) {
            return file;
        } else {
            buffer = Buffer.from(file, 'base64');
        }
    } else if (Buffer.isBuffer(file)) {
        buffer = file;
    } else if (file && (file as any).buffer) {
        buffer = (file as any).buffer;
    } else {
        return '';
    }

    const { ext, contentType } = resolveExtensionAndMime(file, dataUriMime);
    const fileName = `${randomUUID()}${ext}`;
    const urlSubfolder = subfolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    const objectKey = urlSubfolder ? `${urlSubfolder}/${fileName}` : fileName;

    // 1. Cloudflare R2 upload when R2 environment variables are configured
    const r2 = getR2Config();
    if (r2) {
        const client = getR2Client(r2.endpoint, r2.accessKeyId, r2.secretAccessKey);
        await client.send(
            new PutObjectCommand({
                Bucket: r2.bucketName,
                Key: objectKey,
                Body: buffer,
                ContentType: contentType,
            }),
        );
        return `${r2.publicUrl}/${objectKey}`;
    }

    // 2. Local filesystem fallback for offline development
    const uploadsBase = join(process.cwd(), 'uploads');
    const targetDir = join(uploadsBase, subfolder);
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(join(targetDir, fileName), buffer);

    return `/uploads/${objectKey}`;
}
