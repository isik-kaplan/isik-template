import { InvitedAsNotice } from '@/components/InvitedAsNotice'

import { render, screen } from '@testing-library/react-native'

it.each([
  ['Ada', "You're accepting Ada's invitation, sent to new@example.test."],
  [null, "You're accepting the invitation sent to new@example.test."],
])('says whose invitation it is and which address it needs, sent by %s', async (invited_by, opening) => {
  await render(<InvitedAsNotice invited={% raw %}{{ email: 'new@example.test', invited_by }}{% endraw %} />)

  expect(screen.getByTestId('invited-as-notice').props.children).toBe(
    `${opening} Whichever way you sign up, it has to be with that address.`
  )
})
