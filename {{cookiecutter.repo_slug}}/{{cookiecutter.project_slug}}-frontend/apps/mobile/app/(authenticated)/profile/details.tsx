import { useCallback, useEffect, useState } from 'react'

{% if cookiecutter.offline != "excluded" and cookiecutter.profile_photo != "excluded" -%}
import {
  Button,
  ErrorText,
  Heading,
  ListRow,
  NameFields,
  ProfilePhoto,
  Screen,
  Text,
  TextButton,
  WaitingNote,
} from '@/components'

{% else -%}
import { Button, ErrorText, Heading, ListRow, NameFields, {% if cookiecutter.profile_photo != "excluded" %}ProfilePhoto, {% endif %}Screen, Text, TextButton{% if cookiecutter.offline != "excluded" %}, WaitingNote{% endif %} } from '@/components'

{% endif -%}
import { getApi } from '@/lib/api'
import { SUPPORTED_LANGUAGES, offeredLanguages, setLanguage, useTranslation } from '@/lib/i18n'
import { type NameField, editableNames, offeredNames } from '@/lib/names'
{%- if cookiecutter.offline != "excluded" %}
import { hadNoAnswer, keepCopy } from '@/lib/offline'
import { useOnDevice } from '@/lib/useOnDevice'
{%- endif %}

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { anyVersion, etagOf, freshIdempotencyKey, ifMatch, isPreconditionFailed } from '@isikk/core'
import { useIsMounted } from '@isikk/core/hooks'
import { Link } from 'expo-router'
import { StyleSheet, View } from 'react-native'

type Me = ApiType<'User'>
{%- if cookiecutter.offline != "excluded" %}
type Person = Pick<Me, 'id' | 'email' | NameField>
{%- endif %}
type Names = Record<NameField, string>
type Language = (typeof SUPPORTED_LANGUAGES)[number]

const namesOf = (me: {% if cookiecutter.offline != "excluded" %}Person{% else %}Me{% endif %}): Names => ({
  first_name: me.first_name ?? '',
  last_name: me.last_name ?? '',
  username: me.username ?? '',
})

/** The account's details: the names, and a handle not yet chosen, are changed here, and the language it speaks. */
export default function ProfileDetails() {
  const { t } = useTranslation()
  const [me, setMe] = useState<Me | undefined>()
  // The read's version: a save made from an older copy is refused, so another device's change isn't overwritten.
  const [etag, setEtag] = useState<string | null>(null)
  const [names, setNames] = useState<Names | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const isMounted = useIsMounted()
{%- if cookiecutter.offline != "excluded" %}
  const { leads, lead, data: profiles, waiting, change } = useOnDevice('profile', (copy) => copy.query('profile'))
  const person: Person | undefined = leads ? profiles?.[0] : me
{%- else %}
  const person = me
{%- endif %}

  const read = useCallback(async () => {
    const { data, response } = await getApi().me()
{%- if cookiecutter.offline != "excluded" %}
    if (!isMounted()) return
    if (hadNoAnswer(response)) lead(true)
    if (!data) return
{%- else %}
    if (!isMounted() || !data) return
{%- endif %}
    setMe(data)
    setEtag(etagOf(response))
  }, [isMounted{% if cookiecutter.offline != "excluded" %}, lead{% endif %}])

  useEffect(() => {
    void read()
  }, [read])

  async function save({% if cookiecutter.offline != "excluded" %}
    asked: Partial<Names> & { language?: Language },
    version: string | null,
    keep?: () => Promise<boolean>
  {% else %}change: Partial<Names> & { language?: Language }, version: string | null{% endif %}): Promise<boolean> {
    setError(undefined)
    setSaving(true)
    const { data, response } = await getApi().updateMe({% if cookiecutter.offline != "excluded" %}asked{% else %}change{% endif %}, {
      ...(version ? ifMatch(version) : anyVersion()),
      ...freshIdempotencyKey(),
    })
    if (!isMounted()) return false
    setSaving(false)
    if (data) {
      setMe(data)
      setEtag(etagOf(response))
      return true
    }
{%- if cookiecutter.offline != "excluded" %}
    if (hadNoAnswer(response) && (await keep?.())) return true
{%- endif %}
    // Changed elsewhere since it was read: shown afresh, to change again from there.
    if (isPreconditionFailed(response)) {
      setError(t('profileDetailsChangedElsewhere'))
      await read()
      return false
    }
    setError(t('profileDetailsSaveError'))
    return false
  }
{% if cookiecutter.offline != "excluded" %}
  /** Only the names that differ: one changed elsewhere meanwhile is then not asked about for nothing. */
  async function keepNames(of: Person, asked: Partial<Names>): Promise<boolean> {
    const before = namesOf(of)
    const changed = Object.fromEntries(
      Object.entries(asked).filter(([name, value]) => value !== before[name as NameField])
    )
    return Object.keys(changed).length === 0 || change(of.id, changed)
  }

  async function saveNames(of: Person, values: Names) {
    const asked = Object.fromEntries(editableNames(of).map((name) => [name, values[name]]))
    const keep = () => keepNames(of, asked)
    if (await (leads ? keep() : save(asked, etag, keep))) setNames(undefined)
    else if (leads) setError(t('profileDetailsSaveError'))
  }
{%- else %}
  async function saveNames(of: Me, values: Names) {
    const shown = editableNames(of)
    if (await save(Object.fromEntries(shown.map((name) => [name, values[name]])), etag)) setNames(undefined)
  }
{%- endif %}

  // Any version: this writes the language alone, so there is nothing of anybody else's to overwrite.
  async function chooseLanguage(language: Language) {
{%- if cookiecutter.offline != "excluded" %}
    if (!(await save({ language }, null))) return
    setLanguage(language)
    // The copy holds the inbox in the former language.
    void keepCopy().catch(() => undefined)
{%- else %}
    if (await save({ language }, null)) setLanguage(language)
{%- endif %}
  }

  const unset = t('profileDetailsUnset')
  const asksFullName = offeredNames().includes('first_name')
  const editable = person ? editableNames(person) : []

  return (
    <Screen testID="profile-details" back>
      <Heading testID="profile-details-heading">{t('profileDetailsHeading')}</Heading>
      {person && names ? (
        <>
          <NameFields
            shown={editable}
            values={names}
            onChange={(name, value) => setNames({ ...names, [name]: value })}
          />
          {error && <ErrorText testID="profile-details-error">{error}</ErrorText>}
          <Button
            testID="profile-details-save"
            labelTestID="profile-details-save-label"
            disabled={saving}
            onPress={() => saveNames(person, names)}
            label={saving ? t('profileDetailsSaving') : t('profileDetailsSave')}
          />
          <TextButton
            testID="profile-details-cancel"
            label={t('profileDetailsCancel')}
            onPress={() => setNames(undefined)}
          />
        </>
      ) : (
        <>
{%- if cookiecutter.profile_photo != "excluded" %}
{%- if cookiecutter.offline != "excluded" %}
          {!leads && me?.photos_on && etag ? (
{%- else %}
          {me?.photos_on && etag ? (
{%- endif %}
            <ProfilePhoto
              me={me}
              etag={etag}
              onSaved={(saved, version) => {
                setMe(saved)
                setEtag(version)
              }}
            />
          ) : null}
{%- endif %}
          {person?.username ? (
            <ListRow testID="profile-details-username-row">
              <Text>{t('profileDetailsUsernameLabel')}</Text>
              <Text testID="profile-details-username">{person.username}</Text>
            </ListRow>
          ) : null}
          <ListRow testID="profile-details-email-row">
            <Text>{t('profileDetailsEmailLabel')}</Text>
            <Text testID="profile-details-email">{person?.email}</Text>
          </ListRow>
          {person && asksFullName && (
            <>
              <ListRow testID="profile-details-first-name-row">
                <Text>{t('profileDetailsFirstNameLabel')}</Text>
                <Text testID="profile-details-first-name">{person.first_name || unset}</Text>
              </ListRow>
              <ListRow testID="profile-details-last-name-row">
                <Text>{t('profileDetailsLastNameLabel')}</Text>
                <Text testID="profile-details-last-name">{person.last_name || unset}</Text>
              </ListRow>
            </>
          )}
{%- if cookiecutter.offline != "excluded" %}
          <WaitingNote testID="profile-details-waiting" entries={waiting} />
          {person && (leads || etag) && editable.length > 0 && (
{%- else %}
          {person && etag && editable.length > 0 && (
{%- endif %}
            <TextButton
              testID="profile-details-edit"
              label={t('profileDetailsEdit')}
              onPress={() => setNames(namesOf(person))}
            />
          )}
          {/* Nothing to choose between with one language. */}
{%- if cookiecutter.offline != "excluded" %}
          {!leads && me && offeredLanguages().length > 1 && (
{%- else %}
          {me && offeredLanguages().length > 1 && (
{%- endif %}
            <ListRow testID="profile-details-language-row">
              <Text>{t('profileDetailsLanguageLabel')}</Text>
              <View testID="profile-details-languages" style={styles.choices}>
                {offeredLanguages().map((language) => (
                  <TextButton
                    key={language}
                    testID={`language-${language}`}
                    label={language.toUpperCase()}
                    selected={(me.language || SUPPORTED_LANGUAGES[0]) === language}
                    disabled={saving}
                    onPress={() => chooseLanguage(language)}
                  />
                ))}
              </View>
            </ListRow>
          )}
          {error && <ErrorText testID="profile-details-error">{error}</ErrorText>}
          <Link href="/profile/history" testID="profile-history-link">
            <Text>{t('profileHistoryLinkLabel')}</Text>
          </Link>
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})
