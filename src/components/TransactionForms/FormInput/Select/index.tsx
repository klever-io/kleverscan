import { useMulticontract } from '@/contexts/contract/multicontract';
import { controlLoading } from '@/components/TransactionForms/ControlSkeleton';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import React, { PropsWithChildren, useEffect, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { onChangeWrapper } from '..';
import { Container, HiddenInput } from './styles';

const BaseSelect = dynamic(() => import('@/components/Select'), {
  ssr: false,
  loading: controlLoading,
}) as any;

export interface IDropdownItem {
  label: string;
  value: any;
}

export interface IFilter extends React.InputHTMLAttributes<HTMLInputElement> {
  options?: IDropdownItem[];
  selectPlaceholder?: string;
  title?: string;
  name?: string;
  error?: boolean;
  onInputChange?: (e: any) => void;
  handleScrollBottom?: () => void;
  creatable?: boolean;
  selectFilter?: (e: any) => any;
  loading?: boolean;
  customOnChange?: (e: any) => void;
  defaultValue?: string;
}

const Filter: React.FC<PropsWithChildren<IFilter>> = ({
  options,
  name,
  selectPlaceholder,
  title,
  error,
  value,
  handleScrollBottom,
  onInputChange,
  creatable,
  selectFilter,
  customOnChange,
  loading,
  defaultValue,
  ...rest
}) => {
  const { register, setValue, getValues } = useFormContext<any>();

  const { isMultiContract } = useMulticontract();

  const router = useRouter();
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [selected, setSelected] = useState<IDropdownItem | undefined>(
    undefined,
  );

  const handleSelect = (selected: any) => {
    if (name === undefined) return;

    customOnChange && customOnChange(selected);
    setSelected(selected);
    setValue(name, selected.value, { shouldValidate: true });

    const e = {
      target: {
        name,
        value: selected.value,
      },
    } as React.ChangeEvent<HTMLInputElement>;
    // The form holds the pick by now. Given a nested name as well, the link
    // would repeat it as a flat key, which no form has a field for.
    const flatName = /[.[]/.test(name) ? '' : name;
    onChangeWrapper(isMultiContract, router, getValues, flatName)(e);
  };

  useEffect(() => {
    if (value !== undefined && options !== undefined && options.length > 0) {
      let newSelected = options?.find(item => item.value === value);
      if (selectFilter && newSelected) {
        newSelected = selectFilter(newSelected);
      }
      if (newSelected) {
        setSelected(prev =>
          prev?.value === newSelected.value && prev?.label === newSelected.label
            ? prev
            : newSelected,
        );
      }
    }
  }, [value, options]);

  useEffect(() => {
    if (defaultValue && parseInt(defaultValue)) {
      setSelected({
        value: parseInt(defaultValue),
        label: defaultValue,
      });
    }
  }, [defaultValue]);

  return (
    <Container $error={error} isOpenMenu={isSelectOpen}>
      <BaseSelect
        placeholder={
          selectPlaceholder ? selectPlaceholder : `Choose ${title ? title : ''}`
        }
        onMenuOpen={() => setIsSelectOpen(true)}
        onMenuClose={() => setIsSelectOpen(false)}
        options={options}
        onChange={(e: any) => handleSelect(e)}
        onInputChange={onInputChange}
        value={selected?.value !== undefined ? selected : undefined}
        onMenuScrollToBottom={handleScrollBottom}
        creatable={creatable}
        isLoading={loading}
        loadingMessage={() => 'Loading...'}
      />

      {name && (
        <HiddenInput
          {...rest}
          type="text"
          value={selected?.value !== undefined ? selected.value : ''}
          {...register(name)}
        />
      )}
    </Container>
  );
};

export default Filter;
