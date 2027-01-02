// A file's name in the Finder, changed as a person changes it. Told to its field, a name is shown there and the file keeps the
// one it had; what the file is called is said by its address alone, and by that it is known to be done.
import AppKit
import ApplicationServices

@available(macOS 13, *)
extension Hand {
    private static let opens = Duration.milliseconds(1500)
    private static let takes = Duration.seconds(2)

    /// The file whose name this field shows; none, it is another field, or that name is being typed in already.
    func file(namedIn facts: Facts) async -> URL? {
        guard facts.isText, NSRunningApplication(processIdentifier: app)?.bundleIdentifier == "com.apple.finder" else { return nil }
        let node = facts.node
        return await off { node.settable(kAXFocusedAttribute) ? nil : Self.file(node) }
    }

    private static func file(_ node: Node) -> URL? { (node.value(kAXURLAttribute) as? URL).flatMap { $0.isFileURL ? $0 : nil } }

    func rename(_ file: URL, in node: Node, to name: String) async throws(Words) -> String? {
        guard !name.tidy.isEmpty, !name.contains(where: \.isNewline) else { throw Words("a file's name is one line, and not empty") }
        let (app, shown) = (app, await off { node.string(kAXValueAttribute) ?? "" })
        if Self.isCalled(file, name, shown: shown) { return nil }
        try await front()
        try await chooseAlone(node)
        let window = await off { Node(app: app).node(kAXFocusedWindowAttribute) }
        Chord("Return")?.press(in: app)
        var field: Node?
        _ = await Paste.until(within: Self.opens) {
            field = await off { Self.typing(in: app, shown) }
            return field != nil
        }
        guard let field else { throw Words("the app does not let that name be changed") }
        do throws(Words) { try await paste(name, over: field) } catch {
            Chord("Escape")?.press(in: app)
            throw error
        }
        Chord("Return")?.press(in: app)
        var asks = false
        let took = await Paste.until(within: Self.takes) {
            let now = await off { (Self.isNamed(node, name, in: app), Self.asks(window, in: app)) }
            asks = now.1
            return now.0 || asks
        }
        if asks { throw Words("the name is not changed yet: the app asks something about it first, read it") }
        guard took else {
            Chord("Escape")?.press(in: app)
            throw Words("the app kept the name \"\(shown.first(80))\"")
        }
        // The Finder keeps an ending that was left out, and hides it.
        let now = await off { Self.file(node)?.lastPathComponent }
        return now.flatMap { $0 != name && $0.hasPrefix(name + ".") ? "The file itself is called \"\($0)\": its ending was kept, and is not shown." : nil }
    }

    /// That file is chosen and no other, with the keys its list's own: Return is then of its name.
    func chooseAlone(_ node: Node) async throws(Words) {
        let app = app
        let isAlone: @Sendable () async -> Bool = {
            await off {
                let all = Chosen.nodes(in: app)
                return all.count == 1 && (all[0].holds(node) || node.holds(all[0]))
            }
        }
        // A press on the name of one that is chosen would begin to change it by itself.
        if await isAlone() { return }
        try await press(node)
        guard await Paste.until(within: .seconds(1), isAlone) else { throw Words("the file cannot be chosen by itself") }
    }

    /// The field that a name is typed in now, with the name it had.
    private static func typing(in app: pid_t, _ shown: String) -> Node? {
        guard let focus = try? Field.focus(in: app), let facts = Facts(focus), facts.isText,
              same(focus.string(kAXValueAttribute) ?? "", shown) else { return nil }
        return focus
    }

    /// The list may draw its rows anew, and the one that is chosen has the name then: all of it, since what it shows is not
    /// known.
    private static func isNamed(_ node: Node, _ name: String, in app: pid_t) -> Bool {
        ([node] + Chosen.nodes(in: app)).contains { one in
            Looking.file(of: one).map { isCalled(URL(fileURLWithPath: $0), name, shown: one.string(kAXValueAttribute) ?? "") } == true
        }
    }

    /// The end of a name may be kept from sight: a file shown as `one` is called `one.txt` then.
    static func isCalled(_ file: URL, _ name: String, shown: String) -> Bool {
        // What a person reads as a stroke the system keeps as a colon.
        let own = { (file: URL) in file.lastPathComponent.replacingOccurrences(of: ":", with: "/").precomposedStringWithCanonicalMapping }
        let name = name.precomposedStringWithCanonicalMapping
        return own(file) == name || (shown.precomposedStringWithCanonicalMapping == name && own(file.deletingPathExtension()) == name)
    }

    /// The app has put a question over the window.
    private static func asks(_ window: Node?, in app: pid_t) -> Bool {
        let now = Node(app: app).node(kAXFocusedWindowAttribute)
        if let now, now != window { return true }
        return window?.nodes(kAXChildrenAttribute, most: 50).contains { $0.string(kAXRoleAttribute) == kAXSheetRole } == true
    }
}
