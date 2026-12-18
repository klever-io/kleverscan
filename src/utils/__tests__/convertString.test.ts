import { unescapeLineBreaks } from '@/utils/convertString';

describe('unescapeLineBreaks', () => {
  it('turns escaped line breaks into real ones', () => {
    expect(unescapeLineBreaks('Title.\\n\\nBody\\r\\nEnd\\rDone')).toBe(
      'Title.\n\nBody\nEnd\nDone',
    );
  });

  it('keeps real line breaks and plain text untouched', () => {
    expect(unescapeLineBreaks('a\nb')).toBe('a\nb');
    expect(unescapeLineBreaks('no breaks')).toBe('no breaks');
  });
});
