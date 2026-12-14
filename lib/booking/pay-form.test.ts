import { describe, expect, it } from 'vitest';
import { followPaymentResult, type PaymentDocument } from './pay-form';

function page() {
  const fields: Array<{ type: string; name: string; value: string }> = [];
  let submitted = false;
  let assigned = '';
  let method = '';
  let action = '';
  const documentRef: PaymentDocument = {
    createElement(tag: string) {
      if (tag === 'input') return { type: '', name: '', value: '', method: '', action: '', acceptCharset: '', append() {}, submit() {} };
      return {
        type: '',
        name: '',
        value: '',
        method: '',
        action: '',
        acceptCharset: '',
        append(node) {
          fields.push({ type: node.type, name: node.name, value: node.value });
        },
        submit() {
          submitted = true;
          method = this.method;
          action = this.action;
        },
      };
    },
    body: { append() {} },
  };
  return {
    documentRef,
    fields,
    assigned: (url: string) => {
      assigned = url;
    },
    read: () => ({ submitted, assigned, method, action }),
  };
}

const signature = 'a'.repeat(64);

describe('payment follow', () => {
  it('posts the Sadad form, including the signature, and does not redirect', () => {
    const browser = page();
    const followed = followPaymentResult({
      payForm: {
        action: 'https://sadadqa.com/webpurchase',
        method: 'POST',
        fields: { ORDER_ID: 'MS-AAA1110001', signature },
      },
    }, browser.documentRef, browser.assigned);
    expect(followed).toBe('form');
    expect(browser.read()).toMatchObject({
      submitted: true,
      assigned: '',
      method: 'POST',
      action: 'https://sadadqa.com/webpurchase',
    });
    expect(browser.fields).toContainEqual({ type: 'hidden', name: 'signature', value: signature });
    expect(browser.fields).toContainEqual({ type: 'hidden', name: 'ORDER_ID', value: 'MS-AAA1110001' });
  });

  it('follows a hosted url when the session has one', () => {
    const browser = page();
    const followed = followPaymentResult({ payUrl: 'https://pay.example.test/session' }, browser.documentRef, browser.assigned);
    expect(followed).toBe('url');
    expect(browser.read()).toMatchObject({ submitted: false, assigned: 'https://pay.example.test/session' });
    expect(browser.fields).toEqual([]);
  });

  it('leaves a dev checkout on the done page', () => {
    const browser = page();
    expect(followPaymentResult({}, browser.documentRef, browser.assigned)).toBe('done');
    expect(browser.read()).toMatchObject({ submitted: false, assigned: '' });
  });

  it('does not post a form that has no signature', () => {
    const browser = page();
    const followed = followPaymentResult({
      payForm: { action: 'https://sadadqa.com/webpurchase', method: 'POST', fields: { ORDER_ID: 'MS-AAA1110001' } },
    }, browser.documentRef, browser.assigned);
    expect(followed).toBe('stay');
    expect(browser.read().submitted).toBe(false);
  });
});
