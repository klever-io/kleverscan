import { PropsWithChildren, useEffect, useState } from 'react';
import {
  InputLabel,
  Slider,
  StyledInput,
  Toggle,
} from '@/components/TransactionForms/FormInput/styles';
import { FieldContainer, FlexContainer, ToggleContainer } from '../styles';

interface IMultisignModeToggles {
  signTxMultiSign: React.MutableRefObject<boolean>;
  downloadJSON: React.MutableRefObject<boolean>;
}

export const MultisignModeToggles: React.FC<
  PropsWithChildren<IMultisignModeToggles>
> = ({ signTxMultiSign, downloadJSON }) => {
  const [downloadJSONState, setDownloadJSON] = useState<boolean>(
    downloadJSON.current,
  );
  const [signTx, setSignTx] = useState<boolean>(
    !downloadJSON.current || signTxMultiSign.current,
  );

  useEffect(() => {
    if (!downloadJSON.current) {
      signTxMultiSign.current = true;
      setSignTx(true);
    }
  }, [downloadJSON, signTxMultiSign]);

  const toggleDownloadJSON = () => {
    downloadJSON.current = !downloadJSON.current;
    signTxMultiSign.current = !downloadJSON.current;
    setDownloadJSON(downloadJSON.current);
    setSignTx(signTxMultiSign.current);
  };

  const toggleSignTx = () => {
    if (!downloadJSON.current) return;
    signTxMultiSign.current = !signTxMultiSign.current;
    setSignTx(signTxMultiSign.current);
  };

  return (
    <FlexContainer>
      <FieldContainer>
        <InputLabel>
          <span>Download JSON instead of using multisign service?</span>
        </InputLabel>
        <ToggleContainer>
          No
          <Toggle>
            <StyledInput
              type="checkbox"
              aria-label="Download JSON instead of using multisign service"
              checked={downloadJSONState}
              onChange={toggleDownloadJSON}
            />
            <Slider active={String(downloadJSONState)} />
          </Toggle>
          Yes
        </ToggleContainer>
      </FieldContainer>
      {downloadJSONState && (
        <FieldContainer>
          <InputLabel>
            <span>Do you want to sign transaction now?</span>
          </InputLabel>
          <ToggleContainer>
            No
            <Toggle>
              <StyledInput
                type="checkbox"
                aria-label="Sign the transaction now"
                checked={signTx}
                onChange={toggleSignTx}
              />
              <Slider active={String(signTx)} />
            </Toggle>
            Yes
          </ToggleContainer>
        </FieldContainer>
      )}
    </FlexContainer>
  );
};
