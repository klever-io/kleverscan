export const getProposalStatusColorAndText = (
  status: string,
): {
  color: string;
  text: string;
} => {
  switch (status) {
    case 'ApprovedProposal':
      return {
        color: 'success',
        text: 'Approved',
      };
    case 'DeniedProposal':
      return {
        color: 'fail',
        text: 'Denied',
      };
    case 'ActiveProposal':
      return {
        color: 'pending',
        text: 'Active',
      };
    default:
      return {
        color: 'text',
        text: 'Unknown',
      };
  }
};
