// A control within reach of the pointer: in sight, standing still, and with nothing over it.
import ApplicationServices

@available(macOS 13, *)
extension Hand {
    /// A point of the control that a press there reaches. `shown`: it is in sight already, and is left where it is.
    func point(of node: Node, shown: Bool = false) async throws(Words) -> CGPoint {
        try await front()
        if !shown, await !does("AXScrollToVisible", node), let pane = await off({ Pane(hiding: node) }) {
            _ = try await pane.show(node, by: self)
        }
        guard let frame = await still(node), frame.width > 0, frame.height > 0 else {
            throw Words("it is nowhere on the screen: scroll to it first")
        }
        let app = app
        let found = await off { Self.reached(node, frame, of: app) }
        switch found {
        case let .success(point): return point
        case let .failure(why): throw why
        }
    }

    /// Its frame, once two looks at it are alike: what slides in is pressed where it comes to rest.
    private func still(_ node: Node) async -> CGRect? {
        var last: CGRect?
        _ = await Paste.until(within: .milliseconds(500)) {
            let now = await off { node.frame }
            defer { last = now }
            return now != nil && now == last
        }
        return last
    }

    /// Its middle, else nearer to either end.
    private static func points(of frame: CGRect) -> [CGPoint] {
        [(0.5, 0.5), (0.2, 0.5), (0.8, 0.5), (0.5, 0.2), (0.5, 0.8)].map { CGPoint(x: frame.minX + frame.width * $0.0, y: frame.minY + frame.height * $0.1) }
    }

    private static func reached(_ node: Node, _ frame: CGRect, of app: pid_t) -> Result<CGPoint, Words> {
        var first: Words?
        for point in points(of: frame) {
            guard let over = over(node, at: point, of: app) else { return .success(point) }
            first = first ?? over
        }
        return .failure(first ?? Words("it is nowhere on the screen: scroll to it first"))
    }

    /// It is there still, and a press at that point is one on it.
    static func stands(_ node: Node, at point: CGPoint, of app: pid_t) -> Bool {
        node.frame?.contains(point) == true && over(node, at: point, of: app) == nil
    }

    /// What a person sees in the place of a control that its app would still press for us; none, they can press it. Told only of what
    /// surely takes a press: a page says what stands on top where one would land, and lets through what a press goes through; of
    /// any other window that is known of a question or a panel over it alone. One that is scrolled away is covered by nobody.
    static func cover(of facts: Facts, in app: pid_t) -> Words? {
        // One that is drawn by something else beside it has no size to speak of.
        guard var frame = facts.frame, frame.width > 3, frame.height > 3, let window = facts.node.node(kAXWindowAttribute)?.frame else { return nil }
        if !window.contains(CGPoint(x: frame.midX, y: frame.midY)) {
            guard facts.node.perform("AXScrollToVisible"), let now = facts.node.frame, window.contains(CGPoint(x: now.midX, y: now.midY)) else { return nil }
            frame = now
        }
        var first: Node?
        for point in points(of: frame) {
            guard let top = hit(point, in: Node(app: app)), !top.holds(facts.node), !facts.node.holds(top) else { return nil }
            first = first ?? top
        }
        // One in another window of the app is only behind that.
        guard let first, first.node(kAXWindowAttribute) == facts.node.node(kAXWindowAttribute),
              isCover(first.upwards().map(Step.init), of: facts.node.upwards().map(Step.init), isDressed: facts.isToggle || facts.isText) else { return nil }
        return Self.covered(facts.node, by: first)
    }

    /// One element of a way outwards.
    struct Step: Equatable {
        let role: String
        let isDialog: Bool

        init(role: String, isDialog: Bool = false) { (self.role, self.isDialog) = (role, isDialog) }

        init(_ node: Node) {
            let facts = Facts(node)
            self.init(role: facts?.role ?? "", isDialog: facts?.isDialog == true)
        }
    }

    /// By the ways out from what is on `top` and from the control. A box or a field may be `isDressed`: its page has put a picture of it
    /// or its hint over it, which takes the press for it.
    static func isCover(_ top: [Step], of control: [Step], isDressed: Bool) -> Bool {
        let over = top.contains(where: \.isDialog) && !control.contains(where: \.isDialog)
        let inPage = [top, control].allSatisfy { way in way.contains { $0.role == "AXWebArea" } }
        return over || (inPage && !isDressed)
    }

    private static func hit(_ point: CGPoint, in root: Node) -> Node? {
        var found: AXUIElement?
        let error = root.there { AXUIElementCopyElementAtPosition(root.raw, Float(point.x), Float(point.y), &found) }
        return error == .success ? found.map { Node($0) } : nil
    }

    /// By its own name, else by what it says, else by what it stands in that is none of the control's.
    private static func covered(_ node: Node, by top: Node) -> Words {
        let ways = [top, top.node(kAXParentAttribute)].compactMap { $0 }.filter { !$0.holds(node) }
        let name = ways.lazy.compactMap { Facts($0) }.map { $0.name.isEmpty ? Gather.all(of: $0.node, most: 60, time: .milliseconds(50)).tidy : $0.name }.first(where: \.says)
        return Words("covered: \(name.map { "\"\($0.first(60))\"" } ?? "something with no name") lies over it, and takes the press")
    }

    /// What lies over the control there; none, where a press reaches it.
    private static func over(_ node: Node, at point: CGPoint, of app: pid_t) -> Words? {
        let top: Node?
        do throws(Words) { top = try self.top(at: point, of: app) } catch { return error }
        // An app may tell of a part of the control, or of no more than what holds it.
        guard let top, !node.holds(top), !top.holds(node) else { return nil }
        return covered(node, by: top)
    }

    /// What of the app a press there reaches, whatever it is; none, where the system does not say. It throws where that is
    /// another app's.
    private static func top(at point: CGPoint, of app: pid_t) throws(Words) -> Node? {
        let covered = Words("covered: a window of another app lies over it")
        // A window of ours, the card before all, is known by the list of windows: it is not asked here (`Node.there`).
        if app != getpid(), owner(at: point, among: Window.shown()) == getpid() { throw covered }
        var found: AXUIElement?
        let error = Node(app: app).there {
            AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(), Float(point.x), Float(point.y), &found)
        }
        guard error == .success, let found else {
            if error == .noValue { throw Words("it is nowhere on the screen: scroll to it first") }
            return nil
        }
        var owner: pid_t = 0
        guard AXUIElementGetPid(found, &owner) == .success, owner == app || owner == Window.teller(of: app, at: point) else { throw covered }
        return Node(found)
    }

    /// The pointer goes to a place where no control stands. The app is in front by now.
    func press(_ op: String, at point: CGPoint) async throws(Words) {
        let app = app
        try await off { () -> Result<Void, Words> in
            do throws(Words) { return .success(_ = try Self.top(at: point, of: app)) } catch { return .failure(error) }
        }.get()
        guard ["click", "double", "context"].contains(op) else { throw Words("no control stands there to \(op.first(20))") }
        let before = Pointer.place
        await Pointer.move(to: point)
        await Pointer.press(at: point, op == "context" ? .right : .left, times: op == "double" ? 2 : 1, back: before)
    }

    /// Whose the window in front there is.
    static func owner(at point: CGPoint, among windows: [Window]) -> pid_t? {
        windows.first { $0.frame.contains(point) && !$0.isClear }?.owner
    }
}
