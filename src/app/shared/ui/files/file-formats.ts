export const MB = 1024 * 1024;

type FileFormat = 'Image' | 'Pdf' | 'Audio' | 'Video';

/** The API's limits for one file (`FileSizeLimits`), checked here first so a file too large never leaves the browser. */
export const FILE_MAX_BYTES: Record<FileFormat, number> = {
  Image: 5 * MB,
  Pdf: 10 * MB,
  Audio: 20 * MB,
  Video: 50 * MB,
};

/** The formats the API takes, by the names browsers give their types (and their aliases) and by extension. */
export const FILE_FORMATS: Record<FileFormat, readonly string[]> = {
  Image: ['image/png', 'image/jpeg', 'image/webp', '.png', '.jpg', '.jpeg', '.webp'],
  Pdf: ['application/pdf', 'application/x-pdf', '.pdf'],
  Audio: [
    ...['audio/mpeg', 'audio/mp3', 'audio/x-mp3', 'audio/x-mpeg'],
    ...['audio/mp4', 'audio/m4a', 'audio/x-m4a'],
    ...['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
    ...['audio/ogg', 'application/ogg', 'audio/opus', 'audio/webm'],
    ...['.mp3', '.m4a', '.wav', '.ogg', '.oga', '.opus', '.weba'],
  ],
  Video: ['video/mp4', 'video/quicktime', 'video/webm', '.mp4', '.mov', '.webm'],
};
