import { look, themeOf } from '@/theme'

const LIGHT = themeOf('light')
const DARK = themeOf('dark')

describe('look', () => {
  it('lays out a screen and its back bar the same in either scheme', () => {
    expect([look.screen(), look.backBar(){% if cookiecutter.legal_documents != "excluded" %}, look.link(){% endif %}]).toEqual([
      { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12 },
      { flexDirection: 'row' },
{%- if cookiecutter.legal_documents != "excluded" %}
      { textDecorationLine: 'underline' },
{%- endif %}
    ])
  })

  it('draws text from the light palette', () => {
    expect({
      text: look.text(LIGHT),
      muted: look.muted(LIGHT),
      heading: look.heading(LIGHT),
      buttonLabel: look.buttonLabel(LIGHT),
      textButton: look.textButton(LIGHT),
      chosen: look.chosen(LIGHT),
      error: look.error(LIGHT),
{%- if cookiecutter.legal_documents != "excluded" %}
      notice: look.notice(LIGHT),
{%- endif %}
    }).toEqual({
      text: { fontSize: 16, color: '#111111' },
      muted: { fontSize: 16, color: '#666666' },
      heading: { fontSize: 24, fontWeight: 'bold', color: '#111111' },
      buttonLabel: { fontSize: 16, color: '#ffffff' },
      textButton: { fontSize: 16, color: '#111111', fontWeight: '600' },
      chosen: { fontSize: 16, color: '#111111', fontWeight: '600', textDecorationLine: 'underline' },
      error: { fontSize: 16, color: '#c62828' },
{%- if cookiecutter.legal_documents != "excluded" %}
      notice: { fontSize: 12, color: '#666666', textAlign: 'center' },
{%- endif %}
    })
  })

  it('draws boxes from the light palette', () => {
    expect(look.buttonOff(LIGHT)).toEqual({ ...look.button(LIGHT), opacity: 0.5 })
    expect({ button: look.button(LIGHT), field: look.field(LIGHT), row: look.row(LIGHT) }).toEqual({
      button: { backgroundColor: '#111111', borderRadius: 0, padding: 12, alignItems: 'center' },
      field: { fontSize: 16, color: '#111111', borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 0, padding: 12 },
      row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#e0e0e0',
      },
    })
  })

  it('takes every colour from the dark palette in the dark', () => {
    const { colors } = DARK
    expect([
      look.text(DARK).color,
      look.muted(DARK).color,
      look.heading(DARK).color,
      look.button(DARK).backgroundColor,
      look.buttonLabel(DARK).color,
      look.textButton(DARK).color,
      look.chosen(DARK).color,
      look.field(DARK).color,
      look.field(DARK).borderColor,
      look.error(DARK).color,
      look.row(DARK).borderBottomColor,
{%- if cookiecutter.legal_documents != "excluded" %}
      look.notice(DARK).color,
{%- endif %}
    ]).toEqual([
      colors.text,
      colors.muted,
      colors.text,
      colors.primary,
      colors.onPrimary,
      colors.primary,
      colors.primary,
      colors.text,
      colors.border,
      colors.error,
      colors.border,
{%- if cookiecutter.legal_documents != "excluded" %}
      colors.muted,
{%- endif %}
    ])
  })

  it('draws the lists, filters and calendar from the colours of the theme', () => {
    const colors = {
      background: 'background',
      text: 'text',
      muted: 'muted',
      primary: 'primary',
      onPrimary: 'onPrimary',
      error: 'error',
      border: 'border',
    }
    const theme = { ...LIGHT, colors }
    const row = { flexDirection: 'row' }
    const center = { alignItems: 'center' }
    const seventh = `${100 / 7}%`
    const PLAIN = { edge: false, inside: false, today: false, off: false }
    const day = { borderWidth: 1, borderColor: 'transparent', opacity: 1 }
    const drawn: [object, object][] = [
{%- if cookiecutter.oauth_provider != "excluded" or cookiecutter.personal_access_tokens != "excluded" %}
      [look.framed(theme), { borderWidth: 1, borderStyle: 'dashed', borderColor: 'muted', padding: 12 }],
{%- endif %}
      [look.release(), { ...row, gap: 12 }],
      [look.releaseLine(), { ...center, gap: 6, paddingTop: 8 }],
      [look.releaseRail(theme), { flex: 1, width: 1, backgroundColor: 'border' }],
      [look.releaseBody(), { flex: 1, gap: 8, paddingBottom: 24 }],
      [look.releaseHead(), { ...row, ...center, flexWrap: 'wrap', columnGap: 10 }],
      [look.version(theme), { fontSize: 20, fontWeight: 'bold', color: 'text' }],
      [
        look.tag(theme),
        {
          fontSize: 12,
          color: 'text',
          borderWidth: 1,
          borderColor: 'border',
          paddingHorizontal: 7,
          paddingVertical: 2,
        },
      ],
      [look.panel(theme), { ...row, ...center, gap: 12, borderWidth: 1, borderColor: 'text', padding: 12 }],
      [look.feed(), { gap: 24 }],
      [look.feedSection(), { gap: 8 }],
      [look.feedDay(), { ...row, ...center, gap: 12 }],
      [look.feedLine(theme), { flex: 1, height: 1, backgroundColor: 'border' }],
      [look.feedRow(true), { gap: 2, paddingVertical: 8 }],
      [look.feedRow(false), { gap: 2, paddingVertical: 0 }],
      [look.feedHead(), { ...row, ...center, justifyContent: 'space-between', gap: 12, minHeight: 32 }],
      [look.feedTitle(theme, true, false), { fontSize: 18, color: 'text' }],
      [look.feedTitle(theme, false, false), { fontSize: 16, color: 'muted' }],
      [look.feedTitle(theme, false, true), { fontSize: 16, color: 'text', fontWeight: '600' }],
      [look.feedStep(theme), { fontSize: 16, color: 'text', textDecorationLine: 'underline', paddingVertical: 8 }],
      [look.filters(), { gap: 8 }],
      [look.filterBoxes(), { ...row, gap: 8 }],
      [look.filterBox(theme, true), { ...row, ...center, minHeight: 44, borderWidth: 1, borderColor: 'text' }],
      [look.filterBox(theme, false), { ...row, ...center, minHeight: 44, borderWidth: 1, borderColor: 'border' }],
      ...[true, false].map((open): [object, object] => [
        look.filterPart(theme, open),
        {
          ...row,
          ...center,
          alignSelf: 'stretch',
          gap: 8,
          paddingHorizontal: 10,
          borderBottomWidth: 2,
          borderBottomColor: open ? 'text' : 'transparent',
        },
      ]),
      [
        look.filterEnd(theme),
        {
          alignSelf: 'stretch',
          justifyContent: 'center',
          paddingHorizontal: 12,
          borderLeftWidth: 1,
          borderLeftColor: 'border',
        },
      ],
      [look.filterTypes(), { flex: 1, justifyContent: 'space-between', gap: 8, paddingHorizontal: 10 }],
      [look.filterPanel(theme), { borderWidth: 1, borderColor: 'border', padding: 12 }],
      [look.filterFoot(), { ...row, justifyContent: 'space-between', paddingTop: 8 }],
      [look.filterOption(), { ...row, ...center, gap: 12, minHeight: 44 }],
      [look.filterLabel(), { flex: 1 }],
      [look.tickBox(theme, true), { width: 18, height: 18, padding: 3, borderWidth: 1.5, borderColor: 'text' }],
      [look.tickBox(theme, false), { width: 18, height: 18, padding: 3, borderWidth: 1.5, borderColor: 'muted' }],
      [look.tick(theme), { flex: 1, backgroundColor: 'text' }],
      [look.calendarIcon(theme), { width: 14, height: 14, borderWidth: 1.5, borderColor: 'muted' }],
      [look.calendarIconTop(theme), { height: 3, backgroundColor: 'muted' }],
      [look.calendarHead(), { ...row, ...center, justifyContent: 'space-between' }],
      [look.calendarTurn(true), { width: 44, height: 44, ...center, justifyContent: 'center', opacity: 0.3 }],
      [look.calendarTurn(false), { width: 44, height: 44, ...center, justifyContent: 'center', opacity: 1 }],
      [look.calendarDays(), { ...row, flexWrap: 'wrap' }],
      [look.calendarWeekday(theme), { fontSize: 12, width: seventh, color: 'muted', textAlign: 'center' }],
      [look.calendarDay(), { width: seventh, height: 40, ...center, justifyContent: 'center', gap: 2 }],
      [look.calendarDayIn(theme, PLAIN), day],
      [look.calendarDayIn(theme, { ...PLAIN, today: true }), { ...day, borderColor: 'muted' }],
      [look.calendarDayIn(theme, { ...PLAIN, off: true }), { ...day, opacity: 0.3 }],
      [look.calendarDayIn(theme, { ...PLAIN, inside: true }), { ...day, backgroundColor: 'border' }],
      [look.calendarDayIn(theme, { ...PLAIN, edge: true }), { ...day, backgroundColor: 'primary' }],
      [look.calendarNumber(theme, true), { fontSize: 16, color: 'onPrimary' }],
      [look.calendarNumber(theme, false), { fontSize: 16, color: 'text' }],
      [look.calendarDot(theme, true, true), { width: 4, height: 4, opacity: 1, backgroundColor: 'onPrimary' }],
      [look.calendarDot(theme, false, false), { width: 4, height: 4, opacity: 0, backgroundColor: 'primary' }],
    ]
    for (const [style, expected] of drawn) expect(style).toStrictEqual(expected)
  })
})
