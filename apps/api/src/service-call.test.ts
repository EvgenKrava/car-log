import { describe, expect, it } from 'vitest';
import { serviceApiEvent, isServiceCall, type ServiceCall } from './service-call';

const CAR = '11111111-2222-3333-4444-555555555555';
const EV = '66666666-7777-8888-9999-000000000000';
const call = (method: string, path: string, extra: Partial<ServiceCall> = {}): ServiceCall => ({
  kind: 'onlytools.service-call', v: 1, caller: 'assistant', sub: 'u1',
  groups: ['carlog-user', 'carlog-admin'], method, path, ...extra,
});

describe('service calls', () => {
  it('recognises the payload', () => {
    expect(isServiceCall(call('GET', '/cars'))).toBe(true);
    expect(isServiceCall({ jobType: 'notify' })).toBe(false);
  });
  it('maps allowed routes with path params and drops admin rights', () => {
    const e = serviceApiEvent(call('delete', `/cars/${CAR}/events/${EV}`));
    expect(e).toMatchObject({ method: 'DELETE', ownerId: 'u1', pathParams: { id: CAR, eventId: EV }, groups: ['carlog-user'] });
  });
  it('refuses routes outside the list', () => {
    for (const [m, p] of [['GET', '/admin/users'], ['DELETE', '/me'], ['DELETE', `/cars/${CAR}`], ['PUT', `/cars/${CAR}/sharing`], ['POST', '/import/scan'], ['GET', `/cars/${CAR}/../admin`]])
      expect(serviceApiEvent(call(m as string, p as string))).toBeNull();
  });
  it('needs a sub', () => {
    expect(serviceApiEvent(call('GET', '/cars', { sub: '' }))).toBeNull();
  });
});
