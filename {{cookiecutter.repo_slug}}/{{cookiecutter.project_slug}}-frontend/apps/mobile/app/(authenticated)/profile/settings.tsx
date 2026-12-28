import { ErrorText, Heading, ListRow, Screen, Text, TextButton, TextField } from '@/components'

import { useTranslation } from '@/lib/i18n'
import { baseType, lastEnd, nullLabelOf, optionsOf, parsed, whyOf } from '@/lib/settings'
import { type Setting, useSettings } from '@/lib/useSettings'

import { StyleSheet, Switch, View } from 'react-native'

/** The person's settings - each says what it is and why it's that value - and the features they have. */
export default function Settings() {
  const { t } = useTranslation()
  const { day, forget, change, settings, features, drafts, setDrafts, pending, error } = useSettings()
  function control(setting: Setting) {
    const disabled = !setting.may_change || pending === setting.name
    const options = optionsOf(setting, t)
    const nullLabel = nullLabelOf(setting)
    const id = `setting-${setting.name}`
    if (options) {
      return (
        <View testID={`${id}-choices`} style={styles.choices}>
          {options.map((option) => (
            <TextButton
              key={option.label}
              testID={`${id}-${String(option.value)}`}
              label={option.label}
              selected={option.value === setting.value}
              disabled={disabled}
              onPress={() => change(setting, option.value)}
            />
          ))}
        </View>
      )
    }
    if (setting.type === 'bool') {
      return (
        <Switch
          testID={id}
          accessibilityLabel={setting.label ?? setting.name}
          value={setting.value === true}
          disabled={disabled}
          onValueChange={(on) => change(setting, on)}
        />
      )
    }
    // Only a setting with a null_label can be None.
    if (setting.value === null && drafts[setting.name] === undefined) {
      return (
        <View testID={`${id}-choices`} style={styles.choices}>
          <Text testID={`${id}-none`}>{nullLabel}</Text>
          {setting.may_change && (
            <TextButton
              testID={`${id}-set`}
              label={t('settingsSetValue')}
              onPress={() => setDrafts((current) => ({ ...current, [setting.name]: '' }))}
            />
          )}
        </View>
      )
    }
    const draft = drafts[setting.name] ?? String(setting.value)
    const numeric = baseType(setting) === 'int' || baseType(setting) === 'float'
    return (
      <View testID={`${id}-choices`} style={styles.choices}>
        <TextField
          testID={id}
          accessibilityLabel={setting.label ?? setting.name}
          keyboardType={numeric ? 'numeric' : 'default'}
          value={draft}
          editable={!disabled}
          onChangeText={(value) => setDrafts((current) => ({ ...current, [setting.name]: value }))}
        />
        {setting.may_change && drafts[setting.name] !== undefined && (
          <TextButton
            testID={`${id}-save`}
            label={t('settingsSave')}
            disabled={pending === setting.name}
            onPress={() => change(setting, parsed(setting, draft))}
          />
        )}
        {/* Back to no value at all: with none, only opening the editor got here. */}
        {setting.value === null && (
          <TextButton testID={`${id}-cancel`} label={t('settingsCancel')} onPress={() => forget(setting.name)} />
        )}
        {setting.may_change && nullLabel !== null && setting.value !== null && (
          <TextButton
            testID={`${id}-clear`}
            label={nullLabel}
            disabled={pending === setting.name}
            onPress={() => change(setting, null)}
          />
        )}
      </View>
    )
  }

  return (
    <Screen testID="settings" back>
      <Heading testID="settings-heading">{t('settingsHeading')}</Heading>
      {error && <ErrorText testID="settings-error">{error}</ErrorText>}
      {settings.map((setting) => {
        const why = whyOf(setting, t)
        return (
          <View key={setting.name} testID={`setting-${setting.name}-row`} style={styles.setting}>
            <Text testID={`setting-${setting.name}-label`}>{setting.label ?? setting.name}</Text>
            {setting.description ? <Text>{setting.description}</Text> : null}
            {why && <Text testID={`setting-${setting.name}-why`}>{why}</Text>}
            {control(setting)}
          </View>
        )
      })}
      <Heading testID="features-heading">{t('featuresHeading')}</Heading>
      {features.length === 0 && <Text testID="features-none">{t('featuresNone')}</Text>}
      {features.map((feature) => {
        const ends = lastEnd(feature)
        return (
          <ListRow key={feature.name} testID={`feature-${feature.name}`}>
            <Text>{feature.label ?? feature.name}</Text>
            {ends && (
              <Text testID={`feature-${feature.name}-until`}>
                {t('featuresUntil', { date: day.format(new Date(ends)) })}
              </Text>
            )}
          </ListRow>
        )
      })}
    </Screen>
  )
}

const styles = StyleSheet.create({
  setting: { gap: 4 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
})
