import { PropsWithChildren, useState } from 'react';
import { IMultisignData, IMultisignRawData } from '..';
import { Transaction } from '@klever/connect';
import api from '@/services/api';
import { useContract } from '@/contexts/contract';
import { useExtension } from '@/contexts/extension';
import { Service } from '@/types';
import { toast } from 'react-toastify';
import {
  canBroadcastMultisign,
  hasSignatures,
  isAlreadySignedError,
  isMultisigPendingError,
  mergeCosignature,
  MULTISIGN_ALREADY_SIGNED_ERROR,
  MULTISIGN_PENDING_JSON_MESSAGE,
  MULTISIGN_PENDING_MESSAGE,
  MULTISIGN_UNSIGNED_ERROR,
  multisignPostErrorMessage,
} from '@/utils/multisign';
import { toMultisignExport } from '@/utils/multisign/export';
import {
  ButtonContainer,
  ButtonsContainerApi,
  DragContainer,
  ImportJsonButton,
  MultisignButton,
  PasteJsonArea,
  PasteJsonForm,
} from '../../styles';
import DropFileCard from '@/components/DropFileCard';
const DECODE_ERROR = 'Error while decoding, please try again.';
const DECODE_ERROR_ID = 'forbid duplicating';

interface ITransaction {
  RawData: Record<string, unknown>;
  Signature?: string[];
  [key: string]: unknown;
}

interface IMultisignButtons {
  setSignBcastTransaction: React.Dispatch<React.SetStateAction<boolean>>;
  multiSignData: IMultisignData;
  multiSignDataRef: IMultisignData[];
  setTxHash: React.Dispatch<React.SetStateAction<string | null>>;
  draggingOverlayCount: number;
  setDragginOverlayCount: React.Dispatch<React.SetStateAction<number>>;
  setSelectedHash: React.Dispatch<React.SetStateAction<string>>;
  refetchMultisignData: () => void;
}

export const ButtonsComponent: React.FC<
  PropsWithChildren<IMultisignButtons>
> = ({
  setSignBcastTransaction,
  multiSignData,
  setTxHash,
  draggingOverlayCount,
  setDragginOverlayCount,
  setSelectedHash,
  multiSignDataRef,
  refetchMultisignData,
}) => {
  const { wallet, walletAddress } = useExtension();
  const { setMultisignExport } = useContract();
  const [pastedJSON, setPastedJSON] = useState('');

  // The list is the react-query cache array, which this component mutates in
  // place (see handleDecodeRequest), so the entry is spliced out rather than
  // filtered into a new array.
  const removeImportedTx = (list: IMultisignData[], hash: string) => {
    const index = list.findIndex(tx => tx.fromJSON && tx.hash === hash);
    if (index !== -1) list.splice(index, 1);
  };

  const handleDragEnter = (
    event: React.DragEvent<HTMLDivElement>,
    draggingOverlayCount: number,
    setDragginOverlayCount: React.Dispatch<React.SetStateAction<number>>,
  ) => {
    preventEvent(event);

    let count = draggingOverlayCount;
    count++;

    setDragginOverlayCount(count);
  };

  const handleDragLeave = (
    event: React.DragEvent<HTMLDivElement>,
    draggingOverlayCount: number,
    setDragginOverlayCount: React.Dispatch<React.SetStateAction<number>>,
  ) => {
    preventEvent(event);

    let count = draggingOverlayCount;
    count--;

    setDragginOverlayCount(count);
  };

  const handleDecodeRequest = async (
    value: string,
    setSelectedHash: React.Dispatch<React.SetStateAction<string>>,
    multiSignDataRef?: IMultisignData[],
  ): Promise<boolean> => {
    const parsedValue = JSON.parse(value);
    try {
      const res = await api.post({
        route: 'transaction/decode',
        body: parsedValue,
        service: Service.NODE,
      });
      if (res.error) {
        toast.error(DECODE_ERROR, { toastId: DECODE_ERROR_ID });
        return false;
      }
      const tx = res.data.tx;
      setSelectedHash(tx.hash);
      multiSignDataRef &&
        multiSignDataRef.push({
          decodedTx: tx,
          raw: parsedValue as unknown as IMultisignRawData,
          hash: tx.hash,
          address: tx.sender,
          signers: [],
          Threshold: 0,
          error: null,
          fromJSON: true,
        });

      toast.success('Decode successful!');
      return true;
    } catch (e) {
      toast.error(DECODE_ERROR, { toastId: DECODE_ERROR_ID });
    }
    return false;
  };

  const validateJson = (jsonFile: string) => {
    if (typeof jsonFile !== 'string') {
      return false;
    }
    let parsedJson;
    try {
      parsedJson = JSON.parse(jsonFile);
    } catch {
      return false;
    }
    const sender = parsedJson?.RawData?.Sender;
    const contract = parsedJson?.RawData?.Contract;
    if (!sender || !contract || contract.length === 0 || contract[0] === null) {
      return false;
    }
    return true;
  };

  const readFile = (
    files: FileList,
    setSelectedHash: React.Dispatch<React.SetStateAction<string>>,
    multiSignDataRef?: IMultisignData[],
  ) => {
    if (files && files.length > 0) {
      const file = files[0];
      const extensionMatch = /[^.]+$/.exec(file.name);
      if (!extensionMatch) {
        toast.error('Invalid file format.');
        return;
      }
      const fileExtension = extensionMatch[0];

      if (fileExtension !== 'json') {
        toast.error('Invalid file format.');
        return;
      }

      const reader = new FileReader();
      reader.onload = (e: ProgressEvent<FileReader>) => {
        let result = e.target?.result;
        if (typeof result !== 'string') {
          result = '';
        }
        const validation = validateJson(result);
        if (!validation) {
          toast.error('The JSON data is malformed or incorrect');
        } else {
          handleDecodeRequest(result, setSelectedHash, multiSignDataRef);
        }
      };
      reader.readAsText(file);
    }
  };

  const importPastedJSON = async () => {
    if (!validateJson(pastedJSON)) {
      toast.error('The JSON data is malformed or incorrect');
      return;
    }
    if (
      await handleDecodeRequest(pastedJSON, setSelectedHash, multiSignDataRef)
    )
      setPastedJSON('');
  };

  const preventEvent = (event: any) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const processFile = (
    event: any,
    isDrop: boolean,
    setSelectedHash: React.Dispatch<React.SetStateAction<string>>,
    multiSignDataRef?: IMultisignData[],
  ) => {
    preventEvent(event);

    const files = isDrop ? event.dataTransfer.files : event.target.files;

    readFile(files, setSelectedHash, multiSignDataRef);
  };

  const handleSign = async () => {
    setSignBcastTransaction(true);
    try {
      if (multiSignData?.raw) {
        const buildedTx = { ...multiSignData?.raw };
        const signedTx = await wallet!.signTransaction(
          Transaction.fromTransaction(buildedTx as any),
        );
        const signedJSON = signedTx.toJSON() as ITransaction;

        if (!hasSignatures(signedJSON?.Signature)) {
          toast.error(MULTISIGN_UNSIGNED_ERROR);
          return;
        }

        const storedTx = multiSignData.raw as unknown as ITransaction;
        const merged = mergeCosignature(storedTx, signedJSON);

        if (!merged && multiSignData?.fromJSON) {
          toast.error(MULTISIGN_ALREADY_SIGNED_ERROR);
          return;
        }

        const parsedWithSignatures = merged ?? storedTx;

        const parseMultisignTransaction = {
          hash: multiSignData?.hash,
          address: walletAddress,
          raw: parsedWithSignatures,
        };

        if (multiSignData?.fromJSON) {
          const decodedTxRes = await api.post({
            route: 'transaction/decode',
            body: parsedWithSignatures,
            service: Service.NODE,
          });

          multiSignDataRef.map((data: IMultisignData) => {
            if (data.hash === multiSignData?.hash) {
              data.raw = parsedWithSignatures as unknown as IMultisignRawData;
              data.decodedTx = decodedTxRes.data.tx;
            }
            return data;
          });
        } else {
          const multiSignRes: any = await api.post({
            route: 'transaction',
            service: Service.MULTISIGN,
            body: parseMultisignTransaction,
            tries: 1,
          });

          const alreadyHeld =
            merged !== null && isAlreadySignedError(multiSignRes?.error);

          if (multiSignRes?.error && !alreadyHeld) {
            toast.error(multisignPostErrorMessage(multiSignRes.error, true));
            return;
          }

          refetchMultisignData();
        }

        toast.success('Transaction signed successfully');
      }
    } catch (error) {
      if (isMultisigPendingError(error)) {
        if (multiSignData?.fromJSON) {
          toast.success(MULTISIGN_PENDING_JSON_MESSAGE);
        } else {
          toast.success(MULTISIGN_PENDING_MESSAGE);
          refetchMultisignData();
        }
        return;
      }
      toast.error('Something went wrong, please try again');
    } finally {
      setSignBcastTransaction(false);
    }
  };

  const handleBroadcast = async () => {
    setSignBcastTransaction(true);
    try {
      if (multiSignData?.raw) {
        if (multiSignData?.fromJSON) {
          const broadcastRes = await wallet!.broadcastTransactions([
            Transaction.fromTransaction(multiSignData?.raw as any),
          ]);
          toast.success('Transaction broadcast successfully');
          setTxHash(multiSignData.hash);
          window.scrollTo(0, 0);
          refetchMultisignData();
        } else {
          const broadcastRes = await api.post({
            route: `broadcast/${multiSignData.hash}`,
            service: Service.MULTISIGN,
          });

          if (broadcastRes?.error) {
            toast.error(multisignPostErrorMessage(broadcastRes.error, true));
            return;
          }
          toast.success('Transaction broadcast successfully');
          setTxHash(multiSignData.hash);
          window.scrollTo(0, 0);
          refetchMultisignData();
        }
      }
    } catch (error) {
      toast.error('Something went wrong, please try again');
    } finally {
      setSignBcastTransaction(false);
    }
  };

  const handleDownload = () => {
    const raw = multiSignData?.raw;
    const nonce =
      (raw?.RawData as Record<string, unknown> | undefined)?.Nonce ?? 'unknown';
    setMultisignExport(
      toMultisignExport(
        `${multiSignData?.address} - Nonce: ${nonce}.json`,
        raw,
        Array.isArray(raw?.Signature) ? raw.Signature.length : 0,
      ),
    );
  };

  return (
    <>
      <ButtonsContainerApi>
        {multiSignData.hash && (
          <ButtonContainer>
            <MultisignButton onClick={handleSign} type="button">
              Sign Transaction
            </MultisignButton>
            <MultisignButton
              onClick={handleBroadcast}
              disabled={!canBroadcastMultisign(multiSignData)}
              type="button"
            >
              Broadcast Transaction
            </MultisignButton>
          </ButtonContainer>
        )}
        <ButtonContainer>
          {multiSignData.hash && (
            <>
              <MultisignButton
                isJsonButton
                type="button"
                onClick={handleDownload}
              >
                Download JSON file
              </MultisignButton>
              {multiSignData.fromJSON && (
                <MultisignButton
                  isJsonButton
                  type="button"
                  onClick={() => {
                    setSignBcastTransaction(false);
                    setTxHash(null);
                    setSelectedHash('');
                    setDragginOverlayCount(0);
                    removeImportedTx(multiSignDataRef, multiSignData.hash);
                  }}
                >
                  Remove JSON file
                </MultisignButton>
              )}
            </>
          )}

          {multiSignDataRef.length === 0 && (
            <DropFileCard
              title="Import Signed JSON file"
              message="Drag and drop a file here, or click to browse"
              accept=".json"
              onDragOver={preventEvent}
              onDrop={(event: any) => processFile(event, true, setSelectedHash)}
              onDragEnter={event => {
                handleDragEnter(
                  event,
                  draggingOverlayCount,
                  setDragginOverlayCount,
                );
              }}
              onDragLeave={event => {
                handleDragLeave(
                  event,
                  draggingOverlayCount,
                  setDragginOverlayCount,
                );
              }}
              onChange={(event: any) =>
                processFile(event, false, setSelectedHash, multiSignDataRef)
              }
            />
          )}
          <DragContainer
            onDragOver={preventEvent}
            onDrop={(event: any) => processFile(event, true, setSelectedHash)}
            onChange={(event: any) =>
              processFile(event, false, setSelectedHash, multiSignDataRef)
            }
            onDragEnter={event => {
              handleDragEnter(
                event,
                draggingOverlayCount,
                setDragginOverlayCount,
              );
            }}
            onDragLeave={event => {
              handleDragLeave(
                event,
                draggingOverlayCount,
                setDragginOverlayCount,
              );
            }}
            isHidden
          >
            <input type="file" accept=".json" id="import-json" />
          </DragContainer>
          <ImportJsonButton htmlFor="import-json">
            Import Signed JSON file
          </ImportJsonButton>
        </ButtonContainer>
      </ButtonsContainerApi>
      <PasteJsonForm
        onSubmit={event => {
          event.preventDefault();
          importPastedJSON();
        }}
      >
        <PasteJsonArea
          aria-label="Paste signed JSON"
          placeholder="Or paste the JSON you received here"
          value={pastedJSON}
          onChange={event => setPastedJSON(event.target.value)}
        />
        <MultisignButton
          isJsonButton
          type="submit"
          disabled={!pastedJSON.trim()}
        >
          Import pasted JSON
        </MultisignButton>
      </PasteJsonForm>
    </>
  );
};
