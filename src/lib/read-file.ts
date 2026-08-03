export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export class FileTooLargeError extends Error {
  constructor(public readonly maxBytes: number) {
    super(`File must be smaller than ${Math.round(maxBytes / 1024 / 1024)}MB`);
    this.name = 'FileTooLargeError';
  }
}

/** Read a file as text in the browser. Nothing is uploaded. */
export function readTextFile(file: File, maxBytes = MAX_FILE_BYTES): Promise<string> {
  if (file.size > maxBytes) {
    return Promise.reject(new FileTooLargeError(maxBytes));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsText(file);
  });
}
