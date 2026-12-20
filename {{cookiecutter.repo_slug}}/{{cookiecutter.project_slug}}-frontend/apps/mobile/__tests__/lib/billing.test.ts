import { billingIsOn } from '@/lib/billing'

describe('billingIsOn', () => {
  const before = process.env.EXPO_PUBLIC_BILLING_ENABLED
  afterEach(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_BILLING_ENABLED
    else process.env.EXPO_PUBLIC_BILLING_ENABLED = before
  })

  it.each([
    [undefined, {{ "true" if cookiecutter.billing == "on" else "false" }}],
    ['true', true],
    ['false', false],
    ['', false],
  ])('reads %p as %p', (value, on) => {
    if (value === undefined) delete process.env.EXPO_PUBLIC_BILLING_ENABLED
    else process.env.EXPO_PUBLIC_BILLING_ENABLED = value

    expect(billingIsOn()).toBe(on)
  })
})
