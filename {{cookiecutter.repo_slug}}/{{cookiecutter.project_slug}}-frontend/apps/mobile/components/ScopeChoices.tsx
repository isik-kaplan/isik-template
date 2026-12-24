import type { Scope } from '@/lib/applications'
import { useTranslation } from '@/lib/i18n'

import { Text } from './Text'
import { TextButton } from './TextButton'
import { View } from 'react-native'

type ScopeChoicesProps = { scopes: Scope[]; value: string[]; onChange: (value: string[]) => void }

/** What an application asks to do for people, each worded and named: the name is what its code asks for. */
export function ScopeChoices({ scopes, value, onChange }: ScopeChoicesProps) {
  const { t } = useTranslation()
  if (scopes.length === 0) return null
  return (
    <>
      <Text>{t('applicationScopesLabel')}</Text>
      {scopes.map(({ name, label }) => (
        <View key={name}>
          <TextButton
            testID={`application-scope-${name}`}
            label={label}
            selected={value.includes(name)}
            onPress={() =>
              onChange(value.includes(name) ? value.filter((each) => each !== name) : [...value, name].sort())
            }
          />
          <Text testID={`application-scope-${name}-name`} muted>
            {name}
          </Text>
        </View>
      ))}
    </>
  )
}
