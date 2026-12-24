import { labelText } from '@/components/TransactionForms/formKit';
import styled from 'styled-components';

export const FieldContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`;

export const InputLabel = styled.label`
  ${labelText}
  display: flex;
  align-items: center;
  gap: 8px;
  user-select: none;
`;

export const HiddenText = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;
