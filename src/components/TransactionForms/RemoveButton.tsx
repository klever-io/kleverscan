import { useMulticontract } from '@/contexts/contract/multicontract';
import { useContext } from 'react';
import { HiTrash } from 'react-icons/hi';
import styled from 'styled-components';
import { withLinkWrites } from './CustomForms/utils';
import { errorColor, focusRing } from './formKit';
import { FormElementIdContext } from './KDASelect/formElement';

// The side of the square a finger has to hit.
const HIT_AREA = '40px';

const Button = styled.button`
  order: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: ${HIT_AREA};
  min-height: ${HIT_AREA};
  /* Takes back what the square adds around the icon: the title row keeps
     its height and the icon its place. */
  margin: calc((1.25rem - ${HIT_AREA}) / 2);
  margin-left: auto;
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

const RemoveButton: React.FC<IRemoveButtonProps> = ({ label, onClick }) => {
  const { isMultiContract, selectedId } = useMulticontract();
  const formElementId = useContext(FormElementIdContext);
  // As the asset picker: only the visible form of a single contract.
  const writesLink =
    !isMultiContract &&
    (formElementId === undefined || formElementId === selectedId);

  return (
    <Button
      type="button"
      aria-label={label}
      onClick={() => withLinkWrites(writesLink, onClick)}
    >
      <HiTrash aria-hidden="true" />
    </Button>
  );
};

export default RemoveButton;
