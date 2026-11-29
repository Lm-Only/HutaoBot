import { readFileSync, writeFileSync } from 'fs';
import { DLT_FL } from '../../utils/generics.js';
import { tmpdir } from 'os';
import { randomBytes } from 'crypto';
import { spawn } from 'child_process';
import nodeWebMux from 'node-webpmux';
import path from 'path';

const { Image } = nodeWebMux;

function createTempFile(extension) {
    const id = randomBytes(8).toString('hex');
    return path.join(tmpdir(), `${id}.${extension}`);
}

function deleteTempFile(filePath) {
    try {
        DLT_FL(filePath);
    } catch {
        // Ignora caso o arquivo já tenha sido removido.
    }
}

function execFfmpeg(args) {
    return new Promise((resolve, reject) => {
        const ffmpeg = spawn('ffmpeg', args, {
            stdio: ['ignore', 'ignore', 'pipe']
        });

        let stderr = '';
        let finished = false;

        ffmpeg.stderr.on('data', (data) => {
            stderr += data.toString();
        });

        ffmpeg.on('error', (error) => {
            if (finished) return;
            finished = true;

            reject(
                new Error(
                    `Não foi possível iniciar o FFmpeg: ${error.message}`
                )
            );
        });

        ffmpeg.on('close', (code) => {
            if (finished) return;
            finished = true;

            if (code === 0) {
                resolve(true);
                return;
            }

            reject(
                new Error(
                    `Processo FFmpeg encerrado com código ${code}.\n${stderr}`
                )
            );
        });
    });
}

async function imageToWebp2(media) {
    const tmpFileIn = createTempFile('jpg');
    const tmpFileOut = createTempFile('webp');

    try {
        writeFileSync(tmpFileIn, media);

        await execFfmpeg([
            '-y',
            '-i', tmpFileIn,

            '-an',

            '-c:v', 'libwebp',

            '-vf',
            'scale=512:512,' +
            'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000',

            '-quality', '80',
            '-compression_level', '6',

            tmpFileOut
        ]);

        const buffer = readFileSync(tmpFileOut);

        if (!buffer.length) {
            throw new Error('O FFmpeg gerou uma figurinha vazia.');
        }

        return buffer;
    } finally {
        deleteTempFile(tmpFileIn);
        deleteTempFile(tmpFileOut);
    }
}

async function videoToWebp2(media) {
    const tmpFileIn = createTempFile('mp4');
    const tmpFileOut = createTempFile('webp');

    try {
        writeFileSync(tmpFileIn, media);

        await execFfmpeg([
            '-y',

            '-i', tmpFileIn,

            '-an',

            // Codificação WebP animada.
            '-c:v', 'libwebp',

            /*
             * 12 FPS deixa a figurinha mais fluida.
             *
             * O setpts recria os tempos dos quadros e evita
             * que a figurinha fique parecendo câmera lenta.
             */
            '-vf',
            'fps=11,' +
            'scale=320:320,' +
            'pad=320:320:(ow-iw)/2:(oh-ih)/2:color=0x00000000,' +
            'setpts=N/(12*TB)',

            // Loop infinito.
            '-loop', '0',

            // Compressão para vídeos longos.
            '-quality', '1',
            '-compression_level', '6',
            '-preset', 'picture',

            tmpFileOut
        ]);

        const buffer = readFileSync(tmpFileOut);

        if (!buffer.length) {
            throw new Error('O FFmpeg gerou uma figurinha vazia.');
        }

        return buffer;
    } finally {
        deleteTempFile(tmpFileIn);
        deleteTempFile(tmpFileOut);
    }
}

async function addExifMetadata(webpBuffer, metadata = {}) {
    const tmpFileIn = createTempFile('webp');
    const tmpFileOut = createTempFile('webp');

    try {
        writeFileSync(tmpFileIn, webpBuffer);

        const img = new Image();

        const json = {
            'sticker-pack-id': 'HutaoBot-MD',
            'sticker-pack-name': metadata.packname || '',
            'sticker-pack-publisher': metadata.author || '',
            emojis: metadata.categories || ['']
        };

        const exifAttr = Buffer.from([
            0x49, 0x49, 0x2A, 0x00,
            0x08, 0x00, 0x00, 0x00,
            0x01, 0x00, 0x41, 0x57,
            0x07, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x16, 0x00,
            0x00, 0x00
        ]);

        const jsonBuffer = Buffer.from(
            JSON.stringify(json),
            'utf-8'
        );

        const exif = Buffer.concat([
            exifAttr,
            jsonBuffer
        ]);

        exif.writeUIntLE(jsonBuffer.length, 14, 4);

        await img.load(tmpFileIn);

        img.exif = exif;

        await img.save(tmpFileOut);

        return tmpFileOut;
    } catch (error) {
        deleteTempFile(tmpFileOut);
        throw error;
    } finally {
        deleteTempFile(tmpFileIn);
    }
}

async function writeExifImg2(media, metadata = {}) {
    const webpBuffer = await imageToWebp2(media);

    if (metadata.packname || metadata.author) {
        return addExifMetadata(webpBuffer, metadata);
    }

    const tmpFileOut = createTempFile('webp');

    writeFileSync(tmpFileOut, webpBuffer);

    return tmpFileOut;
}

async function writeExifVid2(media, metadata = {}) {
    const webpBuffer = await videoToWebp2(media);

    if (metadata.packname || metadata.author) {
        return addExifMetadata(webpBuffer, metadata);
    }

    const tmpFileOut = createTempFile('webp');

    writeFileSync(tmpFileOut, webpBuffer);

    return tmpFileOut;
}

async function writeExif2(media, metadata = {}) {
    let webpBuffer;

    if (/webp/i.test(media.mimetype)) {
        webpBuffer = media.data;
    } else if (/image/i.test(media.mimetype)) {
        webpBuffer = await imageToWebp2(media.data);
    } else if (/video/i.test(media.mimetype)) {
        webpBuffer = await videoToWebp2(media.data);
    } else {
        throw new Error(
            `Tipo de mídia não suportado: ${media.mimetype || 'desconhecido'
            }`
        );
    }

    if (metadata.packname || metadata.author) {
        return addExifMetadata(webpBuffer, metadata);
    }

    const tmpFileOut = createTempFile('webp');

    writeFileSync(tmpFileOut, webpBuffer);

    return tmpFileOut;
}

export {
    imageToWebp2,
    videoToWebp2,
    writeExifImg2,
    writeExifVid2,
    writeExif2,
    addExifMetadata
};