import {
  ActionButton,
  Container,
  FormActions,
  SelectContainer,
  SelectContent,
  FieldLabel,
  TypeCard,
  TypeInfo,
  TypeLabel,
} from '@/components/Contract/styles';
import {
  Chevron,
  DisclosureCard,
  DisclosureHeader,
} from '@/components/Form/AdvancedOptions/styles';
import { HiddenText } from '@/components/Form/Metadata/styles';
import Skeleton from '@/components/Skeleton';
import ControlSkeleton from '@/components/TransactionForms/ControlSkeleton';
import { Container as FieldContainer } from '@/components/TransactionForms/FormInput/styles';
import { InputLabel } from '@/components/TransactionForms/FormInput/styles';
import { FormBody, FormSection } from '@/components/TransactionForms/styles';
import React from 'react';
import { LabelLine } from './styles';

const Line: React.FC<{ width?: string; mobileWidth?: string }> = ({
  width,
  mobileWidth,
}) => (
  <LabelLine $width={width} $mobileWidth={mobileWidth}>
    {'\u00A0'}
    <span>
      <Skeleton width="100%" height="100%" />
    </span>
  </LabelLine>
);

const Field: React.FC = () => (
  <FieldContainer>
    <InputLabel>
      <Line />
    </InputLabel>
    <ControlSkeleton />
  </FieldContainer>
);

export const FormSkeleton: React.FC = () => (
  <>
    <HiddenText role="status">Loading form</HiddenText>
    <Container aria-hidden="true">
      <TypeCard>
        <TypeLabel>Transaction type</TypeLabel>
        <ControlSkeleton />
        <TypeInfo>
          <Line width="13.7rem" mobileWidth="11rem" />
          <Line width="9.5rem" mobileWidth="6rem" />
        </TypeInfo>
      </TypeCard>

      <FormBody as="div">
        <SelectContainer>
          <SelectContent>
            <FieldLabel>
              <Line width="12rem" />
            </FieldLabel>
            <ControlSkeleton />
          </SelectContent>
        </SelectContainer>
        <FormSection>
          <Field />
          <Field />
        </FormSection>
      </FormBody>

      <FormActions>
        {[134, 129].map(width => (
          <ActionButton as="div" key={width} style={{ border: 0, padding: 0 }}>
            <Skeleton width={width} height={44} />
          </ActionButton>
        ))}
      </FormActions>

      <DisclosureCard>
        <DisclosureHeader as="div">
          <span>Metadata</span>
          <Chevron $open={false} />
        </DisclosureHeader>
      </DisclosureCard>
    </Container>
  </>
);

interface IFormSkeletonGate {
  queueLength: number;
}

export const FormSkeletonGate: React.FC<IFormSkeletonGate> = ({
  queueLength,
}) => (queueLength === 0 ? <FormSkeleton /> : null);

export default FormSkeletonGate;
