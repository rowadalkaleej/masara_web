/** What the API takes as a scanned paper. */
export const SCAN_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const SCAN_FILE_ACCEPT = '.pdf,.jpg,.jpeg,.png';

const SCAN_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/** Whether a file is a PDF, JPEG or PNG. Some systems give a file no type; its extension decides then. */
export function isScan({ name, type }: Pick<File, 'name' | 'type'>): boolean {
  return type ? SCAN_TYPES.includes(type) : /\.(pdf|jpe?g|png)$/i.test(name);
}

/**
 * Why a file cannot be a scanned paper, as the last part of the error code of the API, or null when it can. The API checks
 * again.
 */
export function scanFileProblem(
  file: Pick<File, 'name' | 'type' | 'size'>,
): 'file_type' | 'file_too_large' | null {
  if (!isScan(file)) return 'file_type';
  return file.size > SCAN_FILE_MAX_BYTES ? 'file_too_large' : null;
}

/** Saves a file read through the API under its name: a plain link could not send the user's token. */
export function saveAs(document: Document, blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // The browser reads the URL after this turn.
  setTimeout(() => URL.revokeObjectURL(url));
}
