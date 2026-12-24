import { BalanceLabel } from '@/components/Contract/styles';
import {
  ModalCreateTxLink,
  Slider,
  Toggle,
} from '@/components/TransactionForms/FormInput/styles';
import {
  accentText,
  cardSurface,
  focusRing,
  labelText,
} from '@/components/TransactionForms/formKit';
import { IoIosArrowDown } from 'react-icons/io';
import styled, { css } from 'styled-components';

export const DisclosureCard = styled.section`
  ${cardSurface}
  width: 100%;
`;

export const DisclosureHeader = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 40px;
  padding: 0;
  border: 0;
  background: transparent;
  color: ${({ theme }) => theme.black};
  font: inherit;
  font-size: 1rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;

  &:focus-visible {
    ${focusRing}
  }
`;

export const Chevron = styled(IoIosArrowDown)<{ $open: boolean }>`
  flex: none;
  color: ${({ theme }) => theme.darkText};
  transition: transform 0.2s ease;
  ${({ $open }) =>
    $open &&
    css`
      transform: rotate(180deg);
    `}
`;

export const DisclosureBody = styled.div`
  margin-top: 16px;
`;

export const RowList = styled.div`
  display: flex;
  flex-direction: column;

  > :first-child {
    border-top: 0;
  }
`;

export const RowLabel = styled.div`
  ${labelText}
  color: ${({ theme }) => theme.black};
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 12rem;
  min-width: 0;
  user-select: none;
`;

export const Row = styled.div<{ $stack?: boolean }>`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  min-height: 48px;
  padding: 8px 0;
  border-top: 1px solid ${({ theme }) => theme.black10};
  font-size: 0.875rem;
  color: ${({ theme }) => theme.black};

  ${({ $stack }) =>
    $stack &&
    css`
      flex-direction: column;
      align-items: stretch;
      justify-content: flex-start;

      ${RowLabel} {
        flex: none;
      }
    `}
`;

export const Indent = styled.div`
  padding-left: 16px;
`;

export const RowSwitch = styled(Toggle)`
  height: 40px;

  ${Slider} {
    top: 8px;
    bottom: 8px;
  }
`;

export const SelectSlot = styled.div`
  position: relative;
  width: 100%;

  @media (min-width: ${props => props.theme.breakpoints.mobile}) {
    width: 160px;
  }

  .react-select__menu {
    left: auto;
    right: 0;
    width: max-content;
    min-width: 100%;
    max-width: 100%;

    @media (min-width: ${props => props.theme.breakpoints.mobile}) {
      max-width: calc(100vw - 32px);
    }
  }
`;

export const FullSelect = styled.div`
  position: relative;
  width: 100%;
`;

export const AssetHead = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

export const Helper = styled(BalanceLabel)`
  font-size: 0.75rem;
`;

export const ModalNote = styled.div`
  display: flex;
  align-items: center;
  flex-basis: 100%;
  gap: 8px;
`;

export const CreateTxLink = styled(ModalCreateTxLink)`
  margin-left: 0;
  color: ${accentText};
`;
