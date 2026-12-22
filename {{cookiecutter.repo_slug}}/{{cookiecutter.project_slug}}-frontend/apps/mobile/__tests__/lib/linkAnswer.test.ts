import { afterLink, linkTaken } from '@/lib/linkAnswer'

const response = (status: number) => new Response(null, { status })
const pending = (id: string) => ({ status: 401, data: { flows: [{ id, is_pending: true }] } })

describe('linkTaken', () => {
  it.each([
    ['signed in', 200, undefined, true],
    ['done, signed out', 401, { status: 401, meta: { is_authenticated: false } }, true],
    ['done, a step pending', 401, pending('mfa_authenticate'), true],
    ['a bad key', 400, { errors: [{ message: 'Bad key.' }] }, false],
    ['a bad key, said in a 401', 401, { errors: [{ message: 'Bad key.' }] }, false],
    ['refused with nothing said', 400, { errors: [] }, false],
    ['throttled', 429, undefined, false],
    ['never reached the server', 503, { unreachable: true }, false],
  ])('%s', (_, status, error, taken) => {
    expect(linkTaken(response(status), error)).toBe(taken)
  })
})

describe('afterLink', () => {
  it.each([
    ['in, when it signed somebody in', 200, undefined, '/(authenticated)/home'],
    ['to the phone step it left pending', 401, pending('verify_phone'), '/verify-phone'],
    ['to the second factor it left pending', 401, pending('mfa_authenticate'), '/two-factor'],
    ['to log in otherwise', 401, { status: 401, meta: { is_authenticated: false } }, '/login'],
  ])('leads %s', (_, status, error, where) => {
    expect(afterLink(response(status), error)).toBe(where)
  })
})
