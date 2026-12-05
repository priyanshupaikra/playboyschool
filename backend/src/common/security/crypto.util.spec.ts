import {
  createSignedMediaUrl,
  hashSecret,
  signJwt,
  verifyHmacSignature,
  verifyJwt,
  verifySecret,
} from './crypto.util';
import { createHmac } from 'node:crypto';

describe('crypto.util', () => {
  it('signs and verifies a valid JWT', () => {
    const token = signJwt(
      {
        sub: 'user-1',
        org_id: 'org-1',
        branch_id: 'branch-1',
        role: 'TEACHER',
        branch_ids: ['branch-1'],
      },
      900,
      'test-secret',
    );
    const claims = verifyJwt(token, 'test-secret');
    expect(claims).not.toBeNull();
    expect(claims?.sub).toBe('user-1');
    expect(claims?.role).toBe('TEACHER');
  });

  it('rejects expired or tampered JWTs', () => {
    const expired = signJwt(
      {
        sub: 'user-1',
        org_id: 'org-1',
        branch_id: 'branch-1',
        role: 'TEACHER',
        branch_ids: ['branch-1'],
      },
      -10,
      'test-secret',
    );
    expect(verifyJwt(expired, 'test-secret')).toBeNull();
    expect(verifyJwt(expired + 'tamper', 'test-secret')).toBeNull();
  });

  it('hashes and verifies secrets with scrypt', () => {
    const hash = hashSecret('1234');
    expect(verifySecret('1234', hash)).toBe(true);
    expect(verifySecret('9999', hash)).toBe(false);
  });

  it('verifies HMAC webhook signatures and generates signed CDN URLs', () => {
    const payload = JSON.stringify({ id: 'evt_1', event: 'payment.captured' });
    const sig = createHmac('sha256', 'whsec_test').update(payload).digest('hex');
    expect(verifyHmacSignature(payload, sig, 'whsec_test')).toBe(true);
    expect(verifyHmacSignature(payload, sig, 'wrong')).toBe(false);

    const url = createSignedMediaUrl('orgs/1/photo.jpg', 900);
    expect(url).toContain('orgs/1/photo.jpg?expires=');
    expect(url).toContain('&sig=');
  });
});
