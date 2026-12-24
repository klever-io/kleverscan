import { useContractModal } from '@/contexts/contractModal';
import { useTranslation } from 'next-i18next';
import React, { useMemo } from 'react';
import { ProposeChangeCell } from './styles';

interface IProposeChangeButtonProps {
  number: number;
  name: string;
}

// The modal builder returns a new component type per call; built once per row
// so a re-render keeps the button mounted (a remount dropped keyboard focus).
const ProposeChangeButton: React.FC<IProposeChangeButtonProps> = ({
  number,
  name,
}) => {
  const { t } = useTranslation(['proposals']);
  const { getInteractionsButtons } = useContractModal();
  const title = t('proposals:List.ProposeChange', {
    defaultValue: 'Propose change',
  });

  const Button = useMemo(
    () =>
      getInteractionsButtons([
        {
          title,
          contractType: 'ProposalContract',
          defaultValues: { parameters: [{ label: number, value: '' }] },
          buttonStyle: 'secondary',
        },
      ])[0],
    [getInteractionsButtons, title, number],
  );

  return (
    <ProposeChangeCell
      role="group"
      aria-label={t('proposals:List.ProposeChangeAria', {
        defaultValue: 'Propose a change to {{name}}',
        name,
      })}
    >
      <Button />
    </ProposeChangeCell>
  );
};

export default ProposeChangeButton;
