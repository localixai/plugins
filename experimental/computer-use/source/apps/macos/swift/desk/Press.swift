// A control pressed: by the app itself where it lets that be done, else with the pointer, as a person would. Either way only where
// a person could press it, and only what stands there as the pointer has come.
import ApplicationServices

@available(macOS 13, *)
extension Hand {
    /// A press of these opens a menu.
    private static let menus: Set = [kAXPopUpButtonRole, kAXMenuButtonRole]
    /// How often what goes from under the pointer is gone after.
    private static let tries = 3

    /// What it says is what the agent is to know beside that it was pressed.
    func click(_ facts: Facts) async throws(Words) -> String? {
        let (node, app) = (facts.node, app)
        // A command of a menu that has shut says that it was pressed, and does nothing.
        if facts.role == kAXMenuItemRole {
            if await off({ Self.isShut(node) }) { throw Words("stale: the menu it stood in is shut") }
        } else if let cover = await off({ Self.cover(of: facts, in: app) }) {
            throw cover
        }
        // A field is not pressed: the caret comes to it.
        if facts.isText {
            if await !focus(node) { try await press(node) }
            return nil
        }
        if Self.menus.contains(facts.role) { return try await opensMenu(node) }
        if await does(kAXPressAction, node) { return nil }
        if await does(kAXPickAction, node) { return nil }
        return try await row(facts)
    }

    /// Told to press a button with a menu, an app that is not in front opens it and shuts it again as it comes there.
    private func opensMenu(_ node: Node) async throws(Words) -> String? {
        try await front()
        let app = app
        guard await does(kAXPressAction, node) else {
            try await press(node)
            return nil
        }
        // What a page's own button opens is drawn by the page, and is no menu of the system's.
        if await off({ node.upwards().contains { $0.string(kAXRoleAttribute) == "AXWebArea" } }) { return nil }
        let isOpen: @MainActor () async -> Bool = {
            await off { Drawn.hasMenu(of: app) || node.nodes(kAXChildrenAttribute, most: 5).contains { $0.string(kAXRoleAttribute) == kAXMenuRole } }
        }
        // Pressed once more while it is only slow to open, it would shut.
        if await Paste.until(within: Self.soon * 2, isOpen) { return nil }
        try await press(node)
        return await Paste.until(within: Self.soon * 2, isOpen) ? nil : "No menu is seen to have opened by it."
    }

    /// A row that is told to be chosen is chosen and no more: a sidebar goes nowhere by that. So it is pressed, where it can be.
    private func row(_ facts: Facts) async throws(Words) -> String? {
        let node = facts.node
        guard await off({ node.settable(kAXSelectedAttribute) }) else {
            try await press(node)
            return nil
        }
        // The name of a file that is chosen already would be opened to be written anew.
        if facts.selected, await off({ Self.holdsField(node) }) { return nil }
        if await behind() {
            if await chosen(node) { return "It is chosen, with no press, since the person is in another window: look whether that is enough." }
            try await front()
        }
        do throws(Words) { try await press(node) } catch {
            guard error.said.hasPrefix("covered:"), await chosen(node) else { throw error }
            return "It is chosen, with no press, since another window lies over it: look whether that is enough."
        }
        return nil
    }

    private static func holdsField(_ row: Node) -> Bool {
        let cells = row.nodes(kAXChildrenAttribute, most: 5)
        return (cells + cells.flatMap { $0.nodes(kAXChildrenAttribute, most: 5) }).contains { $0.string(kAXRoleAttribute) == kAXTextFieldRole }
    }

    /// A row that is chosen by being told to.
    func chosen(_ node: Node) async -> Bool {
        await off {
            node.settable(kAXSelectedAttribute) && node.set(kAXSelectedAttribute, kCFBooleanTrue)
                && node.flag(kAXSelectedAttribute) == true
        }
    }

    /// Presses it with the pointer where it stands once that is there: what shows or goes under a pointer, or slides as a menu
    /// shuts behind it, has done so by then.
    func press(_ node: Node, _ button: CGMouseButton = .left, times: Int = 1) async throws(Words) {
        let (app, before) = (app, Pointer.place)
        var last = before
        for _ in 0 ..< Self.tries {
            let point = try await point(of: node)
            last = point
            await Pointer.move(to: point)
            if await off({ Self.stands(node, at: point, of: app) }) { return await Pointer.press(at: point, button, times: times, back: before) }
        }
        Pointer.giveBack(before, from: last)
        throw Words("moved: it goes from under the pointer, and nothing was pressed: read the window again")
    }

    /// The Finder opens a file as it is told to, and says that it has no such attribute: pressed twice after that, it would
    /// open once more.
    func opens(_ node: Node) async -> Bool {
        await off {
            // A row is opened by the name in it.
            let isRow = node.string(kAXRoleAttribute) == kAXRowRole
            let cells = isRow ? node.nodes(kAXChildrenAttribute, most: 3).flatMap { [$0] + $0.nodes(kAXChildrenAttribute, most: 5) } : []
            guard let node = ([node] + cells).first(where: { $0.actions.contains("AXOpen") }) else { return false }
            let said = node.there { AXUIElementPerformAction(node.raw, "AXOpen" as CFString) }
            return [.success, .cannotComplete, .attributeUnsupported].contains(said)
        }
    }

    private static func isShut(_ command: Node) -> Bool {
        if Window.hasMenu(of: command.owner) { return false }
        return isShut(in: command.upwards().compactMap { $0.string(kAXRoleAttribute) }, height: command.frame?.height ?? 0)
    }

    /// With no menu of the system's open: `round`, the roles it stands in, outwards.
    static func isShut(in round: [String], height: CGFloat) -> Bool {
        // A page draws its menus itself, and one that it has shut takes no place.
        if round.contains("AXWebArea") { return height <= 1 }
        // So may a window, with no menu round the command.
        return round.contains(kAXMenuRole) || !round.contains(kAXWindowRole)
    }
}
