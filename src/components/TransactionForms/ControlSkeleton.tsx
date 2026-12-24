import Skeleton from '@/components/Skeleton';
import React from 'react';

interface IControlSkeleton {
  height?: number;
  width?: number | string;
}

/** Holds a select's final box while its code-split chunk loads; 48px is the control height. */
const ControlSkeleton: React.FC<IControlSkeleton> = ({
  height = 48,
  width = '100%',
}) => (
  <Skeleton
    width={width}
    height={height}
    customStyles={{ borderRadius: 8 }}
    containerCustomStyles={{ flexShrink: 0 }}
  />
);

export const controlLoading = () => <ControlSkeleton />;

export default ControlSkeleton;
