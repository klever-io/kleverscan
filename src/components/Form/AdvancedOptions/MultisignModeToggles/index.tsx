import { PropsWithChildren, useEffect, useState } from 'react';
import {
  Slider,
  StyledInput,
} from '@/components/TransactionForms/FormInput/styles';
import { Row, RowLabel, RowSwitch } from '../styles';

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
    <>
      <Row>
        <RowLabel>
          <span>Download JSON instead of using the multisign service</span>
        </RowLabel>
        <RowSwitch>
          <StyledInput
            type="checkbox"
            aria-label="Download JSON instead of using the multisign service"
            checked={downloadJSONState}
            onChange={toggleDownloadJSON}
          />
          <Slider active={String(downloadJSONState)} />
        </RowSwitch>
      </Row>
      {downloadJSONState && (
        <Row>
          <RowLabel>
            <span>Sign the transaction now</span>
          </RowLabel>
          <RowSwitch>
            <StyledInput
              type="checkbox"
              aria-label="Sign the transaction now"
              checked={signTx}
              onChange={toggleSignTx}
            />
            <Slider active={String(signTx)} />
          </RowSwitch>
        </Row>
      )}
    </>
  );
};
