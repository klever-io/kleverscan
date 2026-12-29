export const SHORT_DESCRIPTION_MAX_BYTES = 500;
const PROJECT_DESCRIPTION_MAX_BYTES = 50000;
const EMPTY_MARKUP = /<[^>]*>|&nbsp;|\s/gi;

export const byteLength = (text: string): number => new Blob([text]).size;

export const getDescriptionError = (
  shortDescription: unknown,
  projectDescription: unknown,
): string | null => {
  if (typeof shortDescription !== 'string' || !shortDescription.trim()) {
    return 'Short Description is required';
  }
  if (
    typeof projectDescription !== 'string' ||
    !projectDescription.replace(EMPTY_MARKUP, '')
  ) {
    return 'About the Project is required';
  }
  if (byteLength(shortDescription) > SHORT_DESCRIPTION_MAX_BYTES) {
    return `Short Description is too long (maximum ${SHORT_DESCRIPTION_MAX_BYTES} bytes)`;
  }
  if (byteLength(projectDescription) > PROJECT_DESCRIPTION_MAX_BYTES) {
    return `About the Project is too long (maximum ${PROJECT_DESCRIPTION_MAX_BYTES} bytes)`;
  }
  return null;
};
