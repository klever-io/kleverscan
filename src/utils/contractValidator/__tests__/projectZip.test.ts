import { MAX_PROJECT_ZIP_BYTES, projectZipSizeError } from '../projectZip';

const zipOf = (bytes: number) =>
  new File([new Uint8Array(bytes)], 'project.zip');

describe('projectZipSizeError', () => {
  it('is 750 KiB of raw zip', () => {
    expect(MAX_PROJECT_ZIP_BYTES).toBe(768_000);
  });

  it.each([0, 1, 768_000])('accepts a zip of %s bytes', bytes => {
    expect(projectZipSizeError(zipOf(bytes))).toBeNull();
  });

  it('refuses a zip one byte over the limit and states its size and the limit', () => {
    expect(projectZipSizeError(zipOf(768_001))).toBe(
      'The project .zip is 751 KiB, over the 750 KiB limit. Leave build output such as target/ out of the zip and select it again.',
    );
  });

  it('refuses a zip under the 1 MiB proxy cap but over the limit', () => {
    expect(projectZipSizeError(zipOf(900 * 1024))).toContain(
      'is 900 KiB, over the 750 KiB limit',
    );
  });
});
