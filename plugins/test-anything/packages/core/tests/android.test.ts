/**
 * Reading uiautomator's XML: roles from classes, the name TalkBack says, values, checked state,
 * bounds as handles, and layout wrappers left out.
 */
import { describe, expect, test } from 'bun:test'

import { androidTree } from '../src/android.ts'

const XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node index="0" text="" class="android.widget.FrameLayout" package="com.x" content-desc="" checkable="false" checked="false" clickable="false" enabled="true" focusable="false" scrollable="false" bounds="[0,0][1080,2400]">
<node index="0" text="Cart &amp; checkout" class="android.widget.TextView" package="com.x" content-desc="" checkable="false" checked="false" clickable="false" enabled="true" focusable="false" bounds="[0,100][1080,200]" />
<node index="1" text="2" hint="Quantity" class="android.widget.EditText" package="com.x" content-desc="" checkable="false" checked="false" clickable="true" enabled="true" focusable="true" bounds="[0,200][540,300]" />
<node index="2" text="" class="android.widget.ImageButton" package="com.x" content-desc="" checkable="false" checked="false" clickable="true" enabled="true" focusable="true" bounds="[900,200][1080,300]" />
<node index="3" text="Gift wrap" class="android.widget.Switch" package="com.x" content-desc="" checkable="true" checked="true" clickable="true" enabled="false" focusable="true" bounds="[0,300][1080,400]" />
</node></hierarchy>`

describe('androidTree', () => {
  test('writes roles, names, values and states; wrappers are left out', () => {
    const { tree } = androidTree(XML)
    expect(tree).toBe(
      [
        '- text "Cart & checkout" [ref=e1]',
        '- textbox "Quantity" [ref=e2]: 2',
        '- button [ref=e3]',
        '- switch "Gift wrap" [checked] [disabled] [ref=e4]',
      ].join('\n'),
    )
  })
  test('keeps bounds and checked state for each ref', () => {
    const { handles } = androidTree(XML)
    expect(handles.get('e2')).toEqual({ bounds: [0, 200, 540, 300] })
    expect(handles.get('e4')).toEqual({ bounds: [0, 300, 1080, 400], checked: true })
  })
})

test('a clickable row with no name of its own is named by what it holds, as TalkBack reads it', () => {
  const xml = `<hierarchy><node class="android.widget.LinearLayout" text="" content-desc="" clickable="true" enabled="true" bounds="[0,0][100,100]"><node class="android.widget.ImageView" text="" content-desc="" clickable="false" enabled="true" bounds="[0,0][10,10]" /><node class="android.widget.TextView" text="Apps" content-desc="" clickable="false" enabled="true" bounds="[10,0][100,50]" /><node class="android.widget.TextView" text="Default apps" content-desc="" clickable="false" enabled="true" bounds="[10,50][100,100]" /></node></hierarchy>`
  expect(androidTree(xml).tree).toBe(
    [
      '- button "Apps, Default apps" [ref=e1]',
      '  - text "Apps" [ref=e2]',
      '  - text "Default apps" [ref=e3]',
    ].join('\n'),
  )
})

const node = (pkg: string, text: string): string =>
  `<node index="0" text="${text}" class="android.widget.Button" package="${pkg}" content-desc="" checkable="false" checked="false" clickable="true" enabled="true" bounds="[0,0][10,10]" />`
const xml = (...nodes: string[]): string =>
  `<?xml version='1.0' ?><hierarchy rotation="0">${nodes.join('')}</hierarchy>`

test('with the app named, only its windows and the system dialogs are read', () => {
  const both = xml(node('com.x', 'Buy'), node('android', 'Close app'))
  expect(androidTree(both, 'com.x').tree).toBe(
    '- button "Buy" [ref=e1]\n- button "Close app" [ref=e2]',
  )
  expect(androidTree(xml(node('com.launcher', 'Search')), 'com.x').tree).toBe(
    '- text "com.x is not on screen; in front: com.launcher"',
  )
})
