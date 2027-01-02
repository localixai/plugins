// What a page has drawn over itself, a menu or a dialog: no window of the system's, so the list of windows knows nothing of it.
// The one that has the focus is known by that, wherever in the page its elements stand.
import ApplicationServices

@available(macOS 13, *)
enum Drawn {
    /// What one element of the way from the focus to its page says.
    struct Step: Equatable {
        let role: String
        var isDialog = false
        /// One that is shut has no height.
        var height = CGFloat(100)

        var isOver: Bool { (isDialog || role == kAXMenuRole) && height > 1 }
    }

    /// Of a way outwards from the focus, the place of the outermost that lies over its page; none, where it is in no page or
    /// nothing does.
    static func outermost(of way: [Step]) -> Int? {
        guard let page = way.firstIndex(where: { $0.role == "AXWebArea" }) else { return nil }
        return way[..<page].lastIndex(where: \.isOver)
    }

    /// The one with the focus in it now.
    static func over(in app: pid_t) -> Node? {
        guard let focus = Node(app: app).focus().node else { return nil }
        let line = focus.upwards()
        let way = line.map { node in
            guard let facts = Facts(node) else { return Step(role: "") }
            return Step(role: facts.role, isDialog: facts.isDialog, height: facts.frame?.height ?? 0)
        }
        return outermost(of: way).map { line[$0] }
    }

    /// A menu is open in the app, the system's or one its page has drawn.
    static func hasMenu(of app: pid_t) -> Bool {
        Window.hasMenu(of: app) || over(in: app)?.string(kAXRoleAttribute) == kAXMenuRole
    }
}
