import type { PaymentForm } from '../payments/gateway';

type PaymentField = { type: string; name: string; value: string };
type PaymentFormElement = PaymentField & {
  method: string;
  action: string;
  acceptCharset: string;
  append(node: PaymentField): void;
  submit(): void;
};

export type PaymentDocument = {
  createElement(tag: string): PaymentFormElement;
  body: { append(node: PaymentFormElement): void };
};

export type PaymentFollow = 'form' | 'url' | 'stay' | 'done';

export function followPaymentResult(
  result: { payForm?: PaymentForm; payUrl?: string },
  documentRef: PaymentDocument,
  assign: (url: string) => void,
): PaymentFollow {
  const posted = result.payForm;
  if (posted) {
    if (!posted.fields.signature) return 'stay';
    const form = documentRef.createElement('form');
    form.method = posted.method;
    form.action = posted.action;
    form.acceptCharset = 'UTF-8';
    for (const [name, value] of Object.entries(posted.fields)) {
      const input = documentRef.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.append(input);
    }
    documentRef.body.append(form);
    form.submit();
    return 'form';
  }
  if (result.payUrl) {
    assign(result.payUrl);
    return 'url';
  }
  return 'done';
}
