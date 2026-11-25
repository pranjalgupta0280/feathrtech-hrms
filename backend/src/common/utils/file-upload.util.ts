import { promises as fs } from 'fs';
import { join, extname } from 'path';
import { randomUUID } from 'crypto';

/**
 * Saves an uploaded photo or buffer to the local uploads directory.
 * @param file Express.Multer.File | { buffer: Buffer; mimetype?: string; originalname?: string } | Buffer | string
 * @param subfolder Subfolder inside `uploads/`, e.g. 'attendance/checkin'
 * @returns Relative URL path, e.g. '/uploads/attendance/checkin/uuid.jpg'
 */
export async function saveLocalPhoto(
    file: Express.Multer.File | { buffer: Buffer; mimetype?: string; originalname?: string } | Buffer | string | null | undefined,
    subfolder: string = 'attendance',
): Promise<string> {
    if (!file) {
        return '';
    }

    const uploadsBase = join(process.cwd(), 'uploads');
    const targetDir = join(uploadsBase, subfolder);
    await fs.mkdir(targetDir, { recursive: true });

    let buffer: Buffer;
    let ext = '.jpg';

    if (typeof file === 'string') {
        // Handle base64 string
        if (file.startsWith('data:')) {
            const matches = file.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
            if (matches && matches.length === 3) {
                const mime = matches[1];
                if (mime.includes('png')) ext = '.png';
                else if (mime.includes('webp')) ext = '.webp';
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
        if ((file as any).mimetype) {
            const mime = (file as any).mimetype;
            if (mime.includes('png')) ext = '.png';
            else if (mime.includes('webp')) ext = '.webp';
            else if (mime.includes('jpeg') || mime.includes('jpg')) ext = '.jpg';
        } else if ((file as any).originalname) {
            ext = extname((file as any).originalname) || '.jpg';
        }
    } else {
        return '';
    }

    const fileName = `${randomUUID()}${ext}`;
    const filePath = join(targetDir, fileName);
    await fs.writeFile(filePath, buffer);

    // Normalize forward slashes for URL
    const urlSubfolder = subfolder.replace(/\\/g, '/');
    return `/uploads/${urlSubfolder}/${fileName}`;
}
