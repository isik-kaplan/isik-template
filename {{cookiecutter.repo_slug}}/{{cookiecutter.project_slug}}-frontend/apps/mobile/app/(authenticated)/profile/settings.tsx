import { useCallback, useEffect, useState } from 'react'

import { ErrorText, Heading, ListRow, Screen, Text, TextButton, TextField } from '@/components'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'
import { baseType, lastEnd, nullLabelOf, optionsOf, parsed, whyOf } from '@/lib/settings'

import { type ApiType, detailOf, messagesOf, toFormErrors } from '@{{ cookiecutter.repo_slug }}/api'

import { etagOf, ifMatch } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'
import { StyleSheet, Switch, View } from 'react-native'

type Setting = ApiType<'Setting'>
type Feature = ApiType<'Feature'>

/** The person's settings - each says what it is and why it's that value - and the features they have. */
export default function Settings() {
  const { t, i18n } = useTranslation()
  const [settings, setSettings] = useState<Setting[]>([])
  const [features, setFeatures] = useState<Feature[]>([])
  // The read's version, null when it carried none: a save is then refused rather than sent unversioned.
  const [etag, setEtag] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | undefined>()
  const isMounted = useIsMounted()

  const read = useCallback(async () => {
    const [{ data, response }, held] = await Promise.all([getApi().settings(), getApi().features()])
    if (!isMounted()) return
    setSettings(data ?? [])
    setEtag(data ? etagOf(response) : null)
    setFeatures((held.data ?? []).filter((feature) => feature.held))
  }, [isMounted])

  useEffect(() => {
    void read()
  }, [read])

  function forget(name: string) {
    setDrafts(({ [name]: _dropped, ...rest }) => rest)
  }

  async function change(setting: Setting, value: unknown) {
    if (etag === null) return
    setError(undefined)
    setPending(setting.name)
    const body = { type: setting.type, value } as ApiType<'PatchedSettingValueRequest'>
    const { data, error: refusal, response } = await getApi().changeSetting(setting.name, body, ifMatch(etag))
    if (!isMounted()) return
    setPending(null)
    if (data) {
      setSettings((current) => current.map((each) => (each.name === data.name ? data : each)))
      setEtag(etagOf(response))
      forget(setting.name)
      return
    }
    if (response.status === 412) {
      setError(t('settingsChangedElsewhere'))
      await read()
      return
    }
    // A refused value names it on `value`; any other refusal says why in `detail`.
    setError(messagesOf(toFormErrors(refusal)) ?? detailOf(refusal) ?? t('settingsSaveError'))
  }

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

  const day = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })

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
