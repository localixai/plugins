// A thing dragged onto another. Whether what it was let go over took it nobody tells, and one that does not lets it slide back:
// so what stands in the window is looked at before and after, and where nothing of it has changed that is said, and no more.
import AppKit
import ApplicationServices
import CoreGraphics
import Foundation

@available(macOS 13, *)
extension Hand {
    /// So long an app may take to show what a drop came to.
    private static let lands = Duration.milliseconds(1500)

    /// A row is taken by its picture or its name, and takes another there: between its cells a drag only chooses.
    private static func grip(of node: Node, for held: Set<String> = [kAXImageRole, kAXTextFieldRole, kAXStaticTextRole]) -> Node {
        guard let role = node.string(kAXRoleAttribute), role == kAXRowRole || role == kAXCellRole else { return node }
        var line = [node]
        for _ in 0 ..< 4 {
            line = line.flatMap { $0.nodes(kAXChildrenAttribute, most: 10) }
            if let found = line.first(where: { $0.string(kAXRoleAttribute).map(held.contains) == true && ($0.frame?.width ?? 0) > 0 }) { return found }
        }
        return node
    }

    /// The Finder's own Trash, in whatever language: the Dock tells what it is called. The one in a window's sidebar takes nothing
    /// that is dragged there.
    private func isTrash(_ node: Node) -> Bool {
        guard NSRunningApplication(processIdentifier: app)?.bundleIdentifier == "com.apple.finder",
              let dock = NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.dock").first else { return false }
        let round = node.upwards(most: 5).compactMap { $0.string(kAXRoleAttribute) }
        guard round.contains(kAXOutlineRole) else { return false }
        let items = Node(app: dock.processIdentifier).nodes(kAXChildrenAttribute, most: 5).flatMap { $0.nodes(kAXChildrenAttribute, most: 200) }
        let name = items.last { $0.string(kAXSubroleAttribute) == "AXTrashDockItem" }?.string(kAXTitleAttribute)
        guard let name, !name.isEmpty else { return false }
        // A file may be called so too, and it stands at its own address.
        return Looking.file(of: node) == nil && Self.grip(of: node, for: [kAXTextFieldRole, kAXStaticTextRole]).string(kAXValueAttribute) == name
    }

    /// What was to be dragged to the Trash is put there by the key for it.
    private func trash(_ node: Node, _ to: Node, asked: Bool) async throws(Words) {
        guard asked else { throw Words("ask: it goes to the Trash") }
        guard await off({ Looking.file(of: node) != nil }) else { throw Words("only a file goes to the Trash") }
        try await front()
        let app = app
        let was = await off { Lay(of: node, to, in: app) }
        try await chooseAlone(node)
        Chord("Meta+Backspace")?.press(in: app)
        guard await Paste.until(within: Self.lands, { await off { node.gone || Lay(of: node, to, in: app) != was } }) else {
            throw Words("the Finder did not take it to the Trash")
        }
    }

    /// What it says is what the agent is to know beside that it was let go there.
    func drag(_ node: Node, to: Node, asked: Bool) async throws(Words) -> String? {
        if await off({ isTrash(to) }) {
            try await trash(node, to, asked: asked)
            return nil
        }
        let (held, under) = await off { (Self.grip(of: node), Self.grip(of: to)) }
        _ = try await point(of: held)
        let end = try await point(of: under)
        // To bring the one into sight may have moved the other out of it.
        let start = try await point(of: held, shown: true)
        let app = app
        let was = await off { Lay(of: node, to, in: app) }
        await Pointer.drag(from: start, to: end)
        if await Paste.until(within: Self.lands, { await off { Lay(of: node, to, in: app) } != was }) { return nil }
        return "It was let go there, and nothing in the window is seen to have changed by it: look whether it was taken."
    }
}

/// How two things and what they stand in lie: a drop that is taken changes some of it. What is chosen is none of it, since the
/// drag alone chooses.
@available(macOS 13, *)
struct Lay: Equatable, Sendable {
    /// One that is gone has none.
    private struct Thing: Equatable, Sendable {
        let frame: CGRect?
        let name, value: String?
        let kids: Int
        let expanded: Bool?

        init(_ node: Node?) {
            frame = node?.frame
            name = node.flatMap { Facts($0)?.name }
            value = node.flatMap { Facts.words($0.value(kAXValueAttribute)) }
            kids = node.map { $0.nodes(kAXChildrenAttribute, most: 2000).count } ?? 0
            expanded = node?.flag(kAXExpandedAttribute)
        }
    }

    private let things: [Thing]
    private let windows: Set<CGWindowID>
    private let front: Node?

    init(of node: Node, _ to: Node, in app: pid_t) {
        things = [node, node.node(kAXParentAttribute), to, to.node(kAXParentAttribute)].map(Thing.init)
        windows = Set(Window.shown().filter { $0.owner == app && $0.layer < Int(CGWindowLevelForKey(.popUpMenuWindow)) }.map(\.id))
        front = Node(app: app).node(kAXFocusedWindowAttribute)
    }
}
