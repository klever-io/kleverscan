import { toast } from 'react-toastify';
import {
  isMultisigPendingError,
  MULTISIGN_PENDING_MESSAGE,
  MULTISIGN_PENDING_PAYMENT_MESSAGE,
} from '.';

export const toastIfMultisigPending = (error: unknown): boolean => {
  if (!isMultisigPendingError(error)) return false;
  toast.success(MULTISIGN_PENDING_MESSAGE);
  return true;
};

export const toastIfMultisigPaymentPending = (error: unknown): boolean => {
  if (!isMultisigPendingError(error)) return false;
  toast.warning(MULTISIGN_PENDING_PAYMENT_MESSAGE, { autoClose: false });
  return true;
};
