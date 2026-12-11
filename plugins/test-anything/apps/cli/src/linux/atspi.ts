/**
 * The program the Linux desk runs in the guest with Python 3 and AT-SPI (`gir1.2-atspi-2.0`):
 * `dump APP` prints the app's tree as snapshot text, then a last line `REFS {json}` with each ref's
 * path of child indexes from the app; `act APP PATH ACTION [VALUE]` does an action on that
 * element and prints `TAP x y` when the element has no action of its own and must be pressed on
 * the screen, at its centre in screen pixels.
 */
export const ATSPI_PROGRAM = String.raw`
import json, sys
import gi
gi.require_version("Atspi", "2.0")
from gi.repository import Atspi

ROLES = {"push button": "button", "toggle button": "switch", "check box": "checkbox",
  "radio button": "radio", "text": "textbox", "entry": "textbox", "password text": "textbox",
  "combo box": "combobox", "menu item": "menuitem", "check menu item": "menuitemcheckbox",
  "radio menu item": "menuitemradio", "page tab": "tab", "page tab list": "tablist",
  "label": "text", "static": "text", "frame": "window", "dialog": "dialog", "alert": "alert",
  "list item": "listitem", "table cell": "cell", "tree item": "treeitem", "spin button": "spinbutton",
  "slider": "slider", "link": "link", "heading": "heading", "image": "image", "icon": "image",
  "tool bar": "toolbar", "menu bar": "menubar", "menu": "menu", "list": "list", "table": "table",
  "tree table": "treegrid", "tree": "tree", "progress bar": "progressbar", "scroll bar": "scrollbar",
  "status bar": "status", "document web": "document", "document text": "document"}
FLAT = {"panel", "filler", "scroll pane", "viewport", "unknown", "section", "layered pane",
  "split pane", "internal frame", "redundant object", "invalid"}
LIMIT = 2000

def app_of(name):
  desktop = Atspi.get_desktop(0)
  apps = [desktop.get_child_at_index(i) for i in range(desktop.get_child_count())]
  apps = [a for a in apps if a is not None]
  key = name.lower()
  for a in apps:
    if (a.get_name() or "").lower() == key: return a
  for a in apps:
    if key in (a.get_name() or "").lower(): return a
  sys.exit("no app named %s on the desktop: %s" % (name, ", ".join(a.get_name() or "?" for a in apps)))

def states(node):
  s = node.get_state_set()
  return s

def text_of(node):
  try:
    t = node.get_text_iface()
    if t is not None: return t.get_text(0, t.get_character_count())
  except Exception: pass
  return ""

def placeholder(node):
  # A field with no label is named by its placeholder, as browsers name one.
  try: return (node.get_attributes() or {}).get("placeholder-text", "").strip()
  except Exception: return ""

def dump(app):
  lines, refs = [], {}
  def walk(node, depth, path):
    if len(lines) >= LIMIT: return
    s = states(node)
    if not s.contains(Atspi.StateType.SHOWING) and node.get_role_name() != "application": return
    role_name = node.get_role_name()
    name = (node.get_name() or "").strip() or placeholder(node)
    flat = (role_name in FLAT or role_name == "label") and name == "" or role_name == "application"
    if not flat:
      role = ROLES.get(role_name, role_name.replace(" ", "-"))
      ref = "e%d" % (len(refs) + 1)
      refs[ref] = path
      marks = ""
      if s.contains(Atspi.StateType.CHECKED): marks += " [checked]"
      if not s.contains(Atspi.StateType.ENABLED): marks += " [disabled]"
      value = text_of(node) if role in ("textbox", "combobox", "spinbutton") else ""
      label = " " + json.dumps(name, ensure_ascii=False) if name else ""
      shown = ": " + value.replace("\n", " ")[:200] if value and value != name else ""
      lines.append("%s- %s%s%s [ref=%s]%s" % ("  " * depth, role, label, marks, ref, shown))
    for i in range(node.get_child_count()):
      child = node.get_child_at_index(i)
      if child is not None: walk(child, depth if flat else depth + 1, path + [i])
  walk(app, 0, [])
  print("\n".join(lines))
  print("REFS " + json.dumps(refs))

def find(app, path):
  node = app
  for i in path:
    node = node.get_child_at_index(i)
    if node is None: sys.exit("the element is gone; take a new snapshot")
  return node

def do_action(node, wanted):
  act = node.get_action_iface()
  if act is None: return False
  names = [act.get_action_name(i) for i in range(act.get_n_actions())]
  for want in wanted:
    if want in names:
      act.do_action(names.index(want)); return True
  return False

def tap(node):
  box = node.get_extents(Atspi.CoordType.SCREEN)
  print("TAP %d %d" % (box.x + box.width // 2, box.y + box.height // 2))

def act(app, path, action, value):
  node = find(app, path)
  if action == "click":
    if not do_action(node, ["click", "press", "activate", "toggle", "jump"]): tap(node)
  elif action == "fill":
    e = node.get_editable_text_iface()
    if e is None: sys.exit("fill: the element takes no text")
    e.set_text_contents(value)
  elif action == "check":
    on = states(node).contains(Atspi.StateType.CHECKED)
    if on != (value != "false"):
      if not do_action(node, ["toggle", "click", "press", "activate"]): tap(node)
  elif action == "select":
    for i in range(node.get_child_count()):
      child = node.get_child_at_index(i)
      if child is not None and (child.get_name() or "") == value:
        if not do_action(child, ["click", "press", "activate"]): tap(child)
        return
    sel = node.get_selection_iface()
    sys.exit("select: no option named %s" % value)
  elif action == "press":
    comp = node.get_component_iface()
    if comp is not None: comp.grab_focus()
  else:
    sys.exit("%s is not something a Linux desktop app does" % action)

command, name = sys.argv[1], sys.argv[2]
app = app_of(name)
if command == "dump": dump(app)
else: act(app, json.loads(sys.argv[3]), sys.argv[4], sys.argv[5] if len(sys.argv) > 5 else "")
`
