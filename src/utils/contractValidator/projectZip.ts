export const MAX_PROJECT_ZIP_BYTES = 750 * 1024;

export const projectZipSizeError = (file: Blob): string | null => {
  if (file.size <= MAX_PROJECT_ZIP_BYTES) return null;
  const sizeKib = Math.ceil(file.size / 1024);
  return `The project .zip is ${sizeKib} KiB, over the ${MAX_PROJECT_ZIP_BYTES / 1024} KiB limit. Leave build output such as target/ out of the zip and select it again.`;
};
