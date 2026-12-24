import { getType } from '@/components/Contract/utils';
import Skeleton from '@/components/Skeleton';
import { useExtension } from '@/contexts/extension';
import getAccount from '@/services/requests/searchBar/account';
import { ButtonVote } from '@/styles/common';
import { toLocaleFixed } from '@/utils/formatFunctions';
import { KLV_PRECISION } from '@/utils/globalVariables';
import { toastIfMultisigPending } from '@/utils/multisign/toast';
import { mapTransactionError } from '@/utils/transactionError';
import { Transaction } from '@klever/connect';
import { useTranslation } from 'next-i18next';
import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { detailStatus } from './figures';
import {
  FactLabel,
  FactRow,
  FactValueRow,
  TextButton,
  VoteButtons,
} from './styles';

interface IVotePanelProps {
  proposalId: number;
  status: unknown;
  onBroadcast: (proposalId: number, hash: string) => void;
}

type StakeAnswer =
  | { status: 'loading' | 'failed' }
  | { status: 'ok'; value: number };
type Stake = StakeAnswer & { owner: string; request: number };
type StakeStatus = Stake['status'] | 'no-wallet';

const NO_VALUE = '--';

const VotePanel: React.FC<IVotePanelProps> = ({
  proposalId,
  status,
  onBroadcast,
}) => {
  const { t } = useTranslation(['proposals']);
  const { walletAddress, wallet } = useExtension();
  const [stake, setStake] = useState<Stake>({
    owner: walletAddress,
    request: 0,
    status: 'loading',
  });
  const [voting, setVoting] = useState(false);
  // A ref: two clicks in one tick both still read the state as it was. One
  // vote at a time, whatever the proposal: two could carry the same nonce.
  const inFlight = useRef(false);
  const connectHint = t('proposals:Detail.ConnectWalletToVote');
  const stakeLoadError = t('proposals:Detail.StakeLoadError');
  const needMoreKfi = t('proposals:Detail.NeedMoreKfi');

  // The balance is sent as the amount, so it only counts for the wallet it
  // was fetched for: another wallet starts over, in loading, as a new request.
  if (stake.owner !== walletAddress) {
    setStake({
      owner: walletAddress,
      request: stake.request + 1,
      status: 'loading',
    });
  }
  const { request } = stake;
  const stakeStatus: StakeStatus = walletAddress ? stake.status : 'no-wallet';
  const totalFrozenBalance = stake.status === 'ok' ? stake.value : 0;
  const canVote =
    Number.isSafeInteger(totalFrozenBalance) && totalFrozenBalance >= 1;
  const voteBlockedReason = {
    'no-wallet': connectHint,
    loading: undefined,
    failed: stakeLoadError,
    ok: canVote ? undefined : needMoreKfi,
  }[stakeStatus];

  useEffect(() => {
    if (!walletAddress) return;
    // Only the answer to the request on record is kept: a late one, for the
    // previous wallet or from before a retry, changes nothing.
    const keep = (answer: StakeAnswer) =>
      setStake(current =>
        current.request === request
          ? { ...answer, owner: walletAddress, request }
          : current,
      );
    const fetchAccountAddress = async () => {
      try {
        const account = await getAccount(walletAddress);

        const res = JSON.parse(JSON.stringify(account));

        // A failed request resolves to `data: null`. An address unknown to the
        // chain comes back as an empty account with an error text: that is 0.
        if (!res?.data?.account) {
          throw new Error('The account request failed.');
        }

        const kfiStaked = res?.data?.account?.assets['KFI'];

        keep({ status: 'ok', value: kfiStaked ? kfiStaked.frozenBalance : 0 });
      } catch (error) {
        console.error('Error fetching account address:', error);
        keep({ status: 'failed' });
      }
    };
    fetchAccountAddress();
  }, [walletAddress, request]);

  const retryStake = () =>
    setStake(current => ({
      owner: current.owner,
      request: current.request + 1,
      status: 'loading',
    }));

  const handleVoteProposal = async (type: number) => {
    if (inFlight.current) return;

    if (!wallet) {
      toast.error('Wallet not connected. Please connect your wallet.');
      return;
    }

    if (!Number.isSafeInteger(proposalId) || proposalId < 0) {
      toast.error('Invalid proposal number.');
      return;
    }

    if (!canVote) {
      if (voteBlockedReason) toast.error(voteBlockedReason);
      return;
    }

    const payload = {
      amount: totalFrozenBalance,
      proposalId,
      type: type,
    };

    const parsedPayload = JSON.parse(JSON.stringify(payload));

    inFlight.current = true;
    setVoting(true);
    try {
      const voteTransaction = await wallet.buildTransaction([
        {
          contractType: getType('VoteContract'),
          ...parsedPayload,
        },
      ]);

      const signedTx = await wallet.signTransaction(
        Transaction.fromTransaction(voteTransaction),
      );
      const txHashes = await wallet.broadcastTransactions([signedTx]);

      onBroadcast(proposalId, txHashes[0]);

      toast.success('Transaction broadcast successfully');
    } catch (e) {
      if (toastIfMultisigPending(e)) return;
      console.warn('%c %s', 'color: red', String(e));

      toast.error(mapTransactionError(e));
    } finally {
      inFlight.current = false;
      setVoting(false);
    }
  };

  return (
    <>
      <FactRow>
        <FactLabel>{t('proposals:Detail.YourTotalStaked')}</FactLabel>
        <FactValueRow aria-busy={stakeStatus === 'loading' || undefined}>
          {stakeStatus === 'no-wallet' && <span>{connectHint}</span>}
          {stakeStatus === 'loading' && (
            <Skeleton width="6rem" height="1.4rem" />
          )}
          {stakeStatus === 'failed' && (
            <>
              <span>{NO_VALUE}</span>
              <span>{stakeLoadError}</span>
              <TextButton type="button" onClick={retryStake}>
                {t('proposals:Detail.Retry')}
              </TextButton>
            </>
          )}
          {stakeStatus === 'ok' && (
            <span>
              {toLocaleFixed(
                totalFrozenBalance / 10 ** KLV_PRECISION,
                KLV_PRECISION,
              )}{' '}
              KFI
            </span>
          )}
        </FactValueRow>
      </FactRow>
      {detailStatus(status).key === 'active' && (
        <FactRow style={{ gap: 8 }}>
          <FactLabel>{t('proposals:Detail.VoteNow')}</FactLabel>
          <VoteButtons>
            <ButtonVote
              title={voteBlockedReason}
              buttonStyle={'primary'}
              onClick={() => {
                handleVoteProposal(0);
              }}
              disabled={!canVote || voting}
            >
              <span>{t('proposals:Detail.VoteFor')}</span>
            </ButtonVote>

            <ButtonVote
              title={voteBlockedReason}
              buttonStyle={'secondary'}
              onClick={() => {
                handleVoteProposal(1);
              }}
              disabled={!canVote || voting}
            >
              <span>{t('proposals:Detail.VoteAgainst')}</span>
            </ButtonVote>
          </VoteButtons>
        </FactRow>
      )}
    </>
  );
};

export default VotePanel;
