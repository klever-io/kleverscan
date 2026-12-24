import { HiTrash } from 'react-icons/hi';
import styled from 'styled-components';
import { errorColor, focusRing } from './formKit';

const Button = styled.button`
  order: 1;
  margin-left: auto;
  display: inline-flex;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 1.25rem;
  line-height: 0;
  color: ${errorColor};
  cursor: pointer;

  &:hover {
    opacity: 0.8;
  }

  &:focus-visible {
    ${focusRing}
  }
`;

interface IRemoveButtonProps {
  label: string;
  onClick: () => void;
}

const RemoveButton: React.FC<IRemoveButtonProps> = ({ label, onClick }) => (
  <Button type="button" aria-label={label} onClick={onClick}>
    <HiTrash aria-hidden="true" />
  </Button>
);

export default RemoveButton;
