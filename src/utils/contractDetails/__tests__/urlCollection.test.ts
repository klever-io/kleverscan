import { collectionFromUrl } from '../urlCollection';

const KLV = { value: 'KLV', assetId: 'KLV' };
const TST = { value: 'TST-AAAA', assetId: 'TST-AAAA' };
const NFT = { value: 'NFTC-BBBB', assetId: 'NFTC-BBBB' };
const list = [KLV, TST, NFT];

const restore = (collection: typeof KLV) => ({ keep: false, collection });
const keep = { keep: true };
const clear = { keep: false, collection: undefined };

describe('collectionFromUrl', () => {
  describe('the link names an asset that is in the list', () => {
    it('restores it when nothing is picked', () => {
      expect(collectionFromUrl('TST-AAAA', list, '')).toEqual(restore(TST));
    });

    it('restores it over another picked asset', () => {
      expect(collectionFromUrl('NFTC-BBBB', list, 'KLV')).toEqual(restore(NFT));
    });
  });

  describe('the link names no asset', () => {
    it.each([undefined, null, '', 7, { value: 'KLV' }])(
      'keeps a picked asset when the link carries %p',
      urlCollection => {
        expect(collectionFromUrl(urlCollection, list, 'KLV')).toEqual(keep);
      },
    );

    it.each([undefined, null, ''])(
      'clears when the form holds %p (cleared form)',
      formCollection => {
        expect(collectionFromUrl(undefined, list, formCollection)).toEqual(
          clear,
        );
      },
    );

    it('clears a form value that is not a listed asset', () => {
      expect(collectionFromUrl(undefined, list, 'NOPE-ZZZZ')).toEqual(clear);
    });
  });

  describe('the link names an asset that is not in the list', () => {
    it('keeps a picked asset', () => {
      expect(collectionFromUrl('NOPE-ZZZZ', list, 'TST-AAAA')).toEqual(keep);
    });

    it('clears the link default while the list is empty, restores it after', () => {
      expect(collectionFromUrl('TST-AAAA', [], 'TST-AAAA')).toEqual(clear);
      expect(collectionFromUrl('TST-AAAA', list, '')).toEqual(restore(TST));
    });

    it('clears a link default that never shows up in the list', () => {
      expect(collectionFromUrl('NOPE-ZZZZ', list, 'NOPE-ZZZZ')).toEqual(clear);
    });
  });

  it('matches the link on the whole option value', () => {
    expect(collectionFromUrl('TST', list, '')).toEqual(clear);
  });

  it('recognises a picked asset by its asset id as well', () => {
    const renamed = [{ value: 'shown', assetId: 'TST-AAAA' }];
    expect(collectionFromUrl(undefined, renamed, 'TST-AAAA')).toEqual(keep);
  });
});
