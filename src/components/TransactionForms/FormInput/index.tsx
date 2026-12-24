import ControlSkeleton, { controlLoading } from '../ControlSkeleton';
import { useMulticontract } from '@/contexts/contract/multicontract';
import { setQueryAndRouter } from '@/utils';
import { useDidUpdateEffect } from '@/utils/hooks';
import { NextParsedUrlQuery } from 'next/dist/server/request-meta';
import dynamic from 'next/dynamic';
import { NextRouter, useRouter } from 'next/router';
import {
  ChangeEventHandler,
  PropsWithChildren,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import {
  ChangeHandler,
  FieldValues,
  get,
  useFormContext,
  UseFormGetValues,
} from 'react-hook-form';
import { toast } from 'react-toastify';
import {
  Container,
  DropdownCustomLabel,
  DropdownCustomLabelSelectStyles,
  ErrorMessage,
  FileInput,
  HelperText,
  InfoIcon,
  InputLabel,
  RequiredSpan,
  Slider,
  StyledInput,
  StyledTextArea,
  Toggle,
  ToggleContainer,
  ToggleOption,
  TooltipContainer,
  TooltipContent,
  ValidateButton,
} from './styles';
import { InlineLoader } from '@/components/Loader';

// Matches DropdownCustomLabelSelectStyles: 22px high, 4rem minimum.
const customLabelLoading = () => <ControlSkeleton height={22} width="4rem" />;

const Select = dynamic(() => import('./Select'), {
  ssr: false,
  loading: controlLoading,
});

const DropdownCustomLabelSelect = dynamic(() => import('@/components/Select'), {
  ssr: false,
  loading: customLabelLoading,
}) as any;

export interface IBaseFormInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  title?: string;
  type?: string;
  toggleOptions?: [string, string];
  bool?: boolean;
  span?: number;
  paddingTop?: number;
  selectPlaceholder?: string;
  options?: {
    label: string;
    value: any;
  }[];
  tooltip?: string;
  defaultValue?: any;
  required?: boolean;
  zIndex?: number;
  precision?: number;
  customOnChange?: (e: any) => void;
  logoError?: string | null;
  handleScrollBottom?: () => void;
  onInputChange?: (e: any) => void;
  creatable?: boolean;
  dynamicInitialValue?: any;
  canBeNaN?: boolean;
  titleLess?: boolean;
  disableCustom?: boolean;
  selectFilter?: (e: any) => any;
  loading?: boolean;
  warning?: boolean;
  propsValidate?: () => any;
  helperText?: string | React.ReactNode;
}

export interface IFormInputProps extends IBaseFormInputProps {
  name: string;
  apiError?: string | null;
}

export interface ICustomFormInputProps extends IBaseFormInputProps {
  onChange: ChangeEventHandler<any>;
  apiError?: string | null;
}

export const customOptions = [
  { label: 'Text', value: 'text' },
  { label: 'Number', value: 'number' },
];

export const customDropdownOptions = [
  { label: 'No', value: 'no' },
  ...customOptions,
];

export const cleanEmptyValues = (
  obj: Record<string, any>,
): Record<string, any> => {
  return Object.entries(obj)
    .filter(
      ([_key, value]) =>
        value !== '' &&
        value !== null &&
        value !== undefined &&
        !Number.isNaN(value),
    )
    .reduce((acc, [currKey, currValue]) => {
      return {
        ...acc,
        [currKey]: currValue,
      };
    }, {});
};

export const onChangeWrapper = (
  isMultiContract: boolean,
  router: NextRouter,
  getValues: UseFormGetValues<FieldValues>,
  name: string,
  type?: string,
  customOnChange?: (e: any) => void,
) => {
  return (e: React.ChangeEvent<HTMLInputElement>): void => {
    if (isMultiContract || type === 'file') {
      customOnChange && customOnChange(e);
      return;
    }

    const nonEmptyValues = cleanEmptyValues(getValues());

    if (name) {
      nonEmptyValues[name] = e.target.value;
    }

    let newQuery: NextParsedUrlQuery = router.query?.contract
      ? { contract: router.query?.contract }
      : {};

    newQuery = {
      ...newQuery,
      ...router.query,
      contractDetails: JSON.stringify(nonEmptyValues),
    };

    setQueryAndRouter(newQuery, router);

    customOnChange && customOnChange(e);
  };
};

const FormInput: React.FC<
  PropsWithChildren<IFormInputProps | ICustomFormInputProps>
> = ({
  name,
  title,
  type,
  toggleOptions,
  span,
  paddingTop,
  bool,
  selectPlaceholder,
  defaultChecked = true,
  defaultValue,
  tooltip,
  required,
  zIndex,
  min,
  max,
  customOnChange,
  onChange,
  onInputChange,
  creatable,
  precision = 8,
  logoError = null,
  apiError = null,
  handleScrollBottom,
  dynamicInitialValue,
  canBeNaN = false,
  titleLess = false,
  disableCustom = false,
  selectFilter,
  loading = false,
  warning,
  propsValidate,
  helperText,
  ...rest
}) => {
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const [isCustom, setIsCustom] = useState(
    type === 'dropdown' ? customDropdownOptions[0] : customOptions[0],
  );
  const [dragging, setDragging] = useState(false);
  const router = useRouter();
  const { isMultiContract } = useMulticontract();
  const {
    register,
    formState: { errors: formErrors },
    watch,
    unregister,
    setValue,
    getValues,
  } = useFormContext<any>();

  const errors = formErrors as any;
  const generatedId = useId();
  const inputId = rest.id ?? generatedId;

  const error =
    name && (get(errors, name) || (apiError && { message: apiError }));

  useDidUpdateEffect(() => {
    if (type === 'dropdown') {
      setIsCustom(customDropdownOptions[0]);
    } else {
      setIsCustom(customOptions[0]);
    }
  }, [type]);

  useEffect(() => {
    name && dynamicInitialValue && setValue(name, dynamicInitialValue);
  }, [dynamicInitialValue]);

  const inputValue = name && watch(name);

  const registerProps =
    name &&
    (type !== 'number' && isCustom.value !== 'number'
      ? register(name, {
          required: {
            value: required || false,
            message: 'This field is required',
          },
          onChange: onChangeWrapper(
            isMultiContract,
            router,
            getValues,
            name,
            type,
            customOnChange,
          ),
          validate: (value: any) => {
            if (propsValidate) {
              return propsValidate?.();
            }
            return true;
          },
        })
      : register(name, {
          valueAsNumber: true,
          required: {
            value: required || false,
            message: 'This field is required',
          },
          onChange: onChangeWrapper(
            isMultiContract,
            router,
            getValues,
            name,
            type,
            customOnChange,
          ),
          validate: (value: any) => {
            if (!canBeNaN && required && Number.isNaN(value)) {
              return 'Only numbers allowed';
            }

            if (value < (min || 0)) {
              return `Minimum value is ${min || 0}`;
            }

            if (max && value > max) {
              return `Maximum value is ${max || 100}`;
            }
            if (precision !== undefined && value) {
              let parsedValue = value;

              // remove scientific notation
              if (String(value).includes('e')) {
                parsedValue = Number(value).toFixed(
                  Number(String(value).split('-')[1]),
                );
              }
              const regex = new RegExp(
                `^-?[0-9]\\d*(\\.\\d{0,${precision}})?$`,
              );

              if (!regex.test(parsedValue)) {
                return precision > 0
                  ? `Maximum ${precision} decimals allowed`
                  : 'Only integer numbers allowed';
              }
            }

            if (propsValidate) {
              return propsValidate?.();
            }
            return true;
          },
        }));

  useEffect(() => {
    return () => {
      name && unregister(name);
    };
  }, [name, unregister, isCustom]);

  const errorId = `${inputId}-error`;
  const logoErrorId = `${inputId}-logo-error`;
  const helperId = `${inputId}-helper`;
  const showError = Boolean(error || apiError);
  const showHelper = Boolean(helperText && !error && !apiError && !logoError);
  const describedBy =
    [showError && errorId, logoError && logoErrorId, showHelper && helperId]
      .filter(Boolean)
      .join(' ') || undefined;

  const a11yProps =
    type === 'hidden'
      ? {}
      : {
          id: inputId,
          'aria-describedby': describedBy,
          'aria-invalid': error ? true : undefined,
        };

  const areaProps: any = {
    ...a11yProps,
    error: Boolean(error),
    logoWarning: logoError !== null ? true : false,
    value: rest.value,
    placeholder:
      type === 'object' && !rest.placeholder
        ? `E.g. {
  "key1": "value1",
  "key2": "value2"
    }`
        : '',
  };

  let inputProps = {
    warning,
    type,
    defaultValue,
    ...areaProps,
    ...registerProps,
    ...rest,
  };

  if (onChange) {
    inputProps['onChange'] = onChange as ChangeHandler;
    areaProps['onChange'] = onChange as ChangeHandler;
  }

  const isYesNo = toggleOptions?.[0] === 'No' && toggleOptions?.[1] === 'Yes';

  const containerProps = {
    paddingTop,
    span,
    zIndex,
    $inline: type === 'checkbox' && isYesNo,
  };

  const selectProps = {
    ...a11yProps,
    title,
    selectPlaceholder,
    name: name || '',
    error: Boolean(error),
    value: inputValue,
    handleScrollBottom,
    onInputChange,
    creatable,
    selectFilter,
    customOnChange,
    loading,
    defaultValue,
    ...rest,
  };

  const { ref, ...registerRest } = registerProps || {};

  // A click on these sits inside the label and must not reach its input.
  const keepLabelStill = (e: React.MouseEvent) => e.preventDefault();

  const preventScroll = (e: any) => {
    e.target.blur();
  };

  (type === 'number' || isCustom.value === 'number') &&
    (inputProps = {
      ...inputProps,
      step: 1 / 10 ** (precision || 0),
      onWheel: preventScroll,
    });

  type === 'file' &&
    (inputProps = {
      ...inputProps,
      onDrop: (e: any) => {
        e.preventDefault();
        e.stopPropagation();

        e.target.files = e.dataTransfer.files;
        onChange && onChange(e);
      },
    });

  const handleKey = (e: any) => {
    if (e.key === 'Tab' && (type === 'textarea' || type === 'object')) {
      e.preventDefault();
      if (areaRef.current) {
        const start = e.target.selectionStart;
        const end = e.target.selectionEnd;

        areaRef.current.value =
          areaRef.current.value.substring(0, start) +
          '\t' +
          areaRef.current.value.substring(end);

        if (typeof areaRef.current.selectionStart === 'number') {
          areaRef.current.selectionStart = start + 1;
        }
        if (typeof areaRef.current.selectionEnd === 'number') {
          areaRef.current.selectionEnd = end + 1;
        }
      }
    }
  };

  const preventEvent = (event: any) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleDragEnter = (event: any) => {
    preventEvent(event);

    setDragging(true);
  };

  const handleDragLeave = (event: any) => {
    preventEvent(event);

    setDragging(false);
  };

  return (
    <Container {...containerProps}>
      {type !== 'hidden' && !titleLess && (
        <InputLabel
          disabled={inputProps.disabled}
          htmlFor={type === 'hidden' ? undefined : inputId}
        >
          <span>
            {title || name}
            {required && <RequiredSpan> (required)</RequiredSpan>}
          </span>
          {tooltip && (
            <TooltipContainer onClick={keepLabelStill}>
              <InfoIcon />
              {loading && <InlineLoader />}
              <TooltipContent>
                <span>{tooltip}</span>
              </TooltipContent>
            </TooltipContainer>
          )}

          {(type === 'dropdown' || type === 'custom') && !disableCustom && (
            <DropdownCustomLabel onClick={keepLabelStill}>
              <span>
                {type === 'dropdown' ? `Custom value?` : 'Input Type'}
              </span>
              <DropdownCustomLabelSelect
                options={
                  type === 'dropdown' ? customDropdownOptions : customOptions
                }
                value={isCustom}
                onChange={(e: any) => {
                  setIsCustom(e) as any;
                }}
                styles={DropdownCustomLabelSelectStyles}
                isSearchable={false}
              />
            </DropdownCustomLabel>
          )}
          {type === 'object' && (
            <ValidateButton
              type="button"
              onClick={() => {
                if (areaRef.current) {
                  try {
                    areaRef.current.value = JSON.stringify(
                      JSON.parse(areaRef.current.value),
                      null,
                      2,
                    );
                    toast.success('JSON validated successfully');
                  } catch (e) {
                    toast.error('Invalid JSON');
                    console.error(e);
                  }
                }
              }}
            >
              Validate JSON
            </ValidateButton>
          )}
        </InputLabel>
      )}
      {type === 'checkbox' && toggleOptions && (
        <>
          <ToggleContainer disabled={inputProps.disabled}>
            {toggleOptions.length > 1 && !isYesNo && (
              <ToggleOption>{toggleOptions[0]}</ToggleOption>
            )}
            <Toggle>
              <StyledInput
                {...inputProps}
                aria-label={title || name}
                required={false}
              />
              <Slider active={String(!!inputValue)} />
            </Toggle>
            {toggleOptions.length > 1 && !isYesNo && (
              <ToggleOption>{toggleOptions[1]}</ToggleOption>
            )}
          </ToggleContainer>
        </>
      )}
      {type === 'dropdown' && isCustom.value === 'no' && (
        <Select {...selectProps} />
      )}
      {(type === 'textarea' || type === 'object') && (
        <StyledTextArea
          onKeyDown={handleKey}
          {...areaProps}
          {...registerRest}
          ref={e => {
            ref && ref(e);
            areaRef.current = e;
          }}
        />
      )}
      {type === 'file' && (
        <FileInput
          {...inputProps}
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={preventEvent}
          onMouseLeave={() => setDragging(false)}
          Dragging={dragging}
        />
      )}
      {type === 'hidden' && <StyledInput {...inputProps} />}
      {type !== 'checkbox' &&
        (type !== 'dropdown' || isCustom.value !== 'no') &&
        type !== 'textarea' &&
        type !== 'object' &&
        type !== 'file' &&
        type !== 'hidden' && <StyledInput {...inputProps} />}

      {(error || apiError) && (
        <ErrorMessage id={errorId} warning={title === 'Logo'}>
          {error?.message || apiError}
        </ErrorMessage>
      )}
      {logoError && (
        <ErrorMessage id={logoErrorId} warning={!!logoError}>
          {logoError}
        </ErrorMessage>
      )}
      {showHelper && <HelperText id={helperId}>{helperText}</HelperText>}
    </Container>
  );
};

export default FormInput;
