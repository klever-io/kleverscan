import {
  cardSurface,
  focusRing,
  secondaryButton,
} from '@/components/TransactionForms/formKit';
import styled from 'styled-components';

export const QueueCard = styled.section`
  ${cardSurface}
  min-width: 0;
`;

export const QueueHeading = styled.h2`
  margin: 0 0 16px;
  font-size: 1rem;
  font-weight: 600;
  color: ${({ theme }) => theme.black};
`;

export const QueueRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
`;

export const Chip = styled.div<{ $selected: boolean }>`
  flex: none;
  display: flex;
  align-items: center;
  max-width: 220px;
  min-height: 44px;
  border: 1px solid
    ${({ theme, $selected }) =>
      $selected ? theme.violet : theme.dark ? theme.black20 : theme.black10};
  border-radius: 8px;
  background-color: ${({ theme, $selected }) =>
    $selected
      ? `color-mix(in srgb, ${theme.violet} ${theme.dark ? 16 : 8}%, transparent)`
      : 'transparent'};
  font-size: 0.875rem;
`;

export const ChipBody = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
  min-height: 42px;
  padding: 0 12px;
  border-radius: 8px;
  background: transparent;
  color: ${({ theme }) => theme.black};
  font-size: 0.875rem;
  cursor: pointer;

  &:focus-visible {
    ${focusRing}
  }
`;

export const ChipBadge = styled.span`
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: color-mix(
    in srgb,
    ${({ theme }) => theme.violet} 14%,
    transparent
  );
  color: ${({ theme }) => (theme.dark ? '#d98be0' : '#8a2a93')};
  font-size: 0.75rem;
  font-weight: 700;
`;

export const ChipName = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const RemoveButton = styled.button`
  flex: none;
  width: 40px;
  height: 40px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: transparent;
  color: ${({ theme }) => theme.darkText};
  font-size: 1rem;
  cursor: pointer;

  &:focus-visible {
    ${focusRing}
  }
`;

export const AddButton = styled.button`
  ${secondaryButton}
  flex: none;
`;

export const MultiContractModalInfo = styled.div`
  display: flex;
`;
