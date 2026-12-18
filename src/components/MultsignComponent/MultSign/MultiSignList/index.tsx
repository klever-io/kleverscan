import { PropsWithChildren } from 'react';
import { MultiSigList, NoSignerSignedFlag } from '../../styles';
import { FilterContainer } from '@/components/TransactionsFilters/styles';
import Filter from '@/components/Filter';

export const NO_SIGNER_SIGNED_LABEL = 'No signer has signed yet';

export interface IMultisignList {
  hashs: string[];
  noSignerSignedHashes?: string[];
  selectedHash: string;
  setSelectedHash: React.Dispatch<React.SetStateAction<string>>;
}

export const MultiSignList: React.FC<PropsWithChildren<IMultisignList>> = ({
  hashs,
  noSignerSignedHashes,
  selectedHash,
  setSelectedHash,
}) => {
  const flagged = new Set(noSignerSignedHashes ?? []);
  const renderLabel = (hash: string) =>
    flagged.has(hash) ? `${hash} (${NO_SIGNER_SIGNED_LABEL})` : hash;

  const items = [
    {
      title: 'Transactions hash',
      // The interface wants string[]; the old `hashs || 'None'` handed the
      // filter a bare string, which only worked by accident of concat.
      data: hashs?.length ? hashs : ['None'],
      renderLabel,
      onClick: (selected: string) => setSelectedHash(selected),
      current: selectedHash,
      loading: false,
      maxWidth: true,
    },
  ];

  return (
    <MultiSigList>
      <FilterContainer>
        {items.map(filter => (
          <Filter key={filter.title} {...filter} />
        ))}
      </FilterContainer>
      {flagged.has(selectedHash) && (
        <NoSignerSignedFlag role="status">
          {NO_SIGNER_SIGNED_LABEL}
        </NoSignerSignedFlag>
      )}
    </MultiSigList>
  );
};
