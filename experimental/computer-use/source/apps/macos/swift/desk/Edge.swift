// The pointer rested at an edge of the screen, as a person does it for what hides there: the Dock, and whatever else comes by that.
// The Dock is told of among what the system shows over every app (`Bar.swift`) while it is out, and the pointer stays for it, since
// it goes in again as the pointer leaves; it is given back with the next thing that is done, or once nothing more is.
import AppKit
import ApplicationServices

enum Edge: String, CaseIterable, Sendable {
    case top, bottom, left, right
    case topLeft = "top left", topRight = "top right", bottomLeft = "bottom left", bottomRight = "bottom right"

    /// Where on a screen it is, from the top left of the main one: the last point of it. And which way a hand goes on there.
    func place(on screen: CGRect) -> (point: CGPoint, way: CGVector) {
        let (x, y) = (across, down)
        let point = CGPoint(x: x < 0 ? screen.minX : x > 0 ? screen.maxX - 1 : screen.midX, y: y < 0 ? screen.minY : y > 0 ? screen.maxY - 1 : screen.midY)
        return (point, CGVector(dx: x * 4, dy: y * 4))
    }

    private var across: CGFloat { rawValue.hasSuffix("left") ? -1 : rawValue.hasSuffix("right") ? 1 : 0 }
    private var down: CGFloat { rawValue.hasPrefix("top") ? -1 : rawValue.hasPrefix("bottom") ? 1 : 0 }
}

/// The Dock as it says it stands.
@available(macOS 13, *)
struct Dock: Sendable {
    let app: pid_t
    let frame: CGRect
    private let list: Node

    init?() {
        guard let dock = NSRunningApplication.runningApplications(withBundleIdentifier: "com.apple.dock").first else { return nil }
        app = dock.processIdentifier
        let lists = Node(app: app).nodes(kAXChildrenAttribute, most: 5)
        guard let list = lists.first(where: { $0.string(kAXRoleAttribute) == kAXListRole }), let frame = list.frame, !frame.isEmpty else { return nil }
        (self.list, self.frame) = (list, frame)
    }

    /// Hidden, it says that it stands past the edge.
    func isOut(on screens: [CGRect]) -> Bool { Self.isOut(frame, on: screens) }

    static func isOut(_ frame: CGRect, on screens: [CGRect]) -> Bool {
        screens.contains { screen in
            let seen = screen.intersection(frame)
            return !seen.isNull && seen.width > frame.width / 2 && seen.height > frame.height / 2
        }
    }

    /// The edge it stands at, by its shape and by the screen it is nearest to.
    static func edge(of frame: CGRect, on screens: [CGRect]) -> Edge {
        if frame.width >= frame.height { return .bottom }
        let screen = screens.min { abs($0.midX - frame.midX) - $0.width / 2 < abs($1.midX - frame.midX) - $1.width / 2 }
        return frame.midX < screen?.midX ?? 0 ? .left : .right
    }

    /// The menu one of its items has open.
    var menu: Node? {
        list.nodes(kAXChildrenAttribute, most: 200).lazy.flatMap { $0.nodes(kAXChildrenAttribute, most: 3) }.first { ($0.frame?.height ?? 0) > 1 }
    }

    /// What is in it, from its beginning, and the menu that one of them has open.
    func item(_ refs: inout Refs) -> Item {
        var (kids, menus) = ([Item](), [Item]())
        for node in list.nodes(kAXChildrenAttribute, most: 200) {
            guard let facts = Facts(node), !facts.name.isEmpty, facts.subrole != "AXSeparatorDockItem" else { continue }
            let isRunning = node.flag(kAXIsApplicationRunningAttribute) == true
            kids.append(Item(role: Item.icon, name: facts.name, states: isRunning ? ["running"] : [], ref: refs.ref(for: node)))
            for menu in node.nodes(kAXChildrenAttribute, most: 3) where (menu.frame?.height ?? 0) > 1 {
                var walk = Walk(refs, all: true, mute: false)
                walk.window(menu, over: false)
                refs = walk.refs
                menus += walk.items
            }
        }
        return Item(role: "toolbar", name: "Dock", kids: menus + kids)
    }

    /// Whether that is one of its own, and which app it opens; a folder or the Trash opens none.
    static func holds(_ node: Node) -> Bool { node.string(kAXRoleAttribute) == kAXDockItemRole }

    static func app(of node: Node) -> Named? {
        guard node.string(kAXSubroleAttribute) == kAXApplicationDockItemSubrole, let place = node.value(kAXURLAttribute) as? URL else { return nil }
        return Named(id: Bundle(url: place)?.bundleIdentifier ?? "", names: [node.string(kAXTitleAttribute) ?? ""], place: place)
    }
}

/// The pointer as it rests at an edge for the Dock: one, whoever put it there.
@available(macOS 13, *)
@MainActor
enum Rest {
    private static var from: (before: CGPoint, at: CGPoint)?
    private static var ends: Task<Void, Never>?
    /// The agent thinks as long, and more would keep the person's pointer from them.
    private static let most = Duration.seconds(20)

    static func stays(at point: CGPoint, from before: CGPoint) {
        from = (from?.before ?? before, point)
        ends?.cancel()
        ends = Task {
            try? await Task.sleep(for: most)
            if !Task.isCancelled { isOver() }
        }
    }

    /// It goes back to where the person had it, if they have not taken it themselves.
    static func isOver() {
        guard let (before, at) = from else { return }
        (from, ends) = (nil, nil)
        Pointer.giveBack(before, from: at)
    }
}

@available(macOS 13, *)
extension Front {
    /// So long what hides at an edge may take to come.
    private static let comes = Duration.milliseconds(900)

    /// Rests the pointer at an edge of the screen that the window which is worked in stands on. What it says is what came of it.
    func rest(at edge: Edge, _ seen: Seen) async -> String? {
        let root = seen.root
        let (frame, screens, windows) = await off { (root.frame, Self.screens(), Set(Window.shown().map(\.id))) }
        let middle = frame.map { CGPoint(x: $0.midX, y: $0.midY) }
        let screen = screens.first { screen in middle.map(screen.contains) == true } ?? screens.first ?? .zero
        let isOut: @Sendable () -> Bool = { Dock()?.isOut(on: screens) == true }
        let (was, before, (point, way)) = (await off(isOut), Pointer.place, edge.place(on: screen))
        await Pointer.push(to: point, by: way)
        let came = await Paste.until(within: Self.comes) { await off { isOut() != was || Set(Window.shown().map(\.id)) != windows } }
        guard await off(isOut) else {
            Pointer.giveBack(before, from: point)
            if came { return nil }
            let stands = await off { Dock().map { Dock.edge(of: $0.frame, on: screens) } }
            let other = stands.flatMap { $0 == edge ? nil : " The Dock stands at the \($0.rawValue)." } ?? ""
            return "Nothing is seen to have come there.\(other)"
        }
        // One that is always out needs nobody at the edge.
        if was { Pointer.giveBack(before, from: point) } else { Rest.stays(at: point, from: before) }
        isDockTold = true
        return "The Dock is out: its items are in the tab `system`, by name."
    }

    nonisolated static func screens() -> [CGRect] {
        var (all, count) = ([CGDirectDisplayID](repeating: 0, count: 16), UInt32(0))
        CGGetActiveDisplayList(16, &all, &count)
        return all.prefix(Int(count)).map(CGDisplayBounds)
    }
}
