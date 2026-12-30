interface IUrlCollection<T> {
  keep: boolean;
  collection?: T;
}

// A link asset that is in the list wins. A link that names none, or one that
// is not (yet) in the list, never drops a listed asset the form already holds.
export const collectionFromUrl = <T extends { value: string; assetId: string }>(
  urlCollection: unknown,
  assetsList: T[],
  formCollection: unknown,
): IUrlCollection<T> => {
  const listed = assetsList.find(asset => asset.value === urlCollection);
  if (listed) return { keep: false, collection: listed };

  const picked = assetsList.some(
    asset => asset.value === formCollection || asset.assetId === formCollection,
  );
  if (picked) return { keep: true };

  return { keep: false, collection: undefined };
};
