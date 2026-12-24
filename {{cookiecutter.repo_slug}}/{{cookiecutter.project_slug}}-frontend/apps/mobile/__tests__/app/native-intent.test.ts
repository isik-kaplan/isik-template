import { redirectSystemPath } from '@/app/+native-intent'

const HOME = '{{ cookiecutter.project_slug }}://apple?state=s&code=c'

describe('the links the phone hands the app', () => {
  it.each([
    ["leaves Apple's answer to the sign-in waiting for it", HOME, false, null],
    ["starts afresh when Apple's answer is what opened the app", HOME, true, '/'],
    ['leaves any other link alone', '{{ cookiecutter.project_slug }}://apples?state=s', false, '{{ cookiecutter.project_slug }}://apples?state=s'],
    [
      'leaves any other link that opened the app alone',
      'https://example.test/auth/verify-email',
      true,
      'https://example.test/auth/verify-email',
    ],
  ])('%s', (_, path, initial, expected) => {
    expect(redirectSystemPath({ path, initial })).toBe(expected)
  })
})
