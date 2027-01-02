// What stood where as a picture of a window was taken: a place of it is pressed only while what the person or the agent saw there
// is there still. A page lays itself out anew with the window in its place.
import ApplicationServices
import Foundation

@available(macOS 13, *)
struct Stood: Sendable {
    struct Thing: Equatable, Sendable {
        let node: Node
        let role, name: String
        let frame: CGRect
    }

    private let things: [Thing]

    static let moved = Words("stale: what stood there in the picture has moved or gone since: take a `shot()` again")

    /// All that is in sight, in the time a picture takes.
    init(in root: Node) {
        var (line, things, limit) = ([root], [Thing](), Limit(.milliseconds(400), 2500))
        let window = root.frame
        while !line.isEmpty, !limit.over {
            var next: [Node] = []
            for node in line where limit.spend() {
                guard let facts = Facts(node), !Kids.frame.contains(facts.role) else { continue }
                if let frame = facts.frame, frame.width > 0, frame.height > 0 {
                    // A menu may hang out of it, and is in the picture whole.
                    if let window, !frame.intersects(window), ![kAXMenuRole, kAXMenuItemRole].contains(facts.role) { continue }
                    things.append(Thing(node: node, role: facts.role, name: facts.name, frame: frame))
                }
                if !Kids.leaves.contains(facts.role) { next += Kids.of(facts, all: false) }
            }
            line = next
        }
        self.things = things
    }

    init(_ things: [Thing]) { self.things = things }

    /// The place is another by now. `now`: where a thing stands; `top`: what is there, outwards, itself first.
    func isMoved(at point: CGPoint, now: (Node) -> CGRect?, top: () -> [Thing]) -> Bool {
        let there = things.filter { $0.frame.contains(point) }.sorted { $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height }
        guard let thing = there.first else { return false }
        if let frame = now(thing.node) {
            if !Self.near(frame, thing.frame) { return true }
            // Something may have come over it, which was in no picture.
            guard let first = top().first else { return false }
            return !things.contains { $0.node == first.node || Self.isSame($0, first) } && !Self.near(first.frame, thing.frame)
        }
        // An app may draw its controls anew where they were.
        return !top().contains { Self.isSame($0, thing) }
    }

    func check(_ point: CGPoint, in app: pid_t) throws(Words) {
        let isMoved = isMoved(at: point, now: \.frame) {
            var found: AXUIElement?
            let whole = Node(app: Window.teller(of: app, at: point))
            let error = whole.there { AXUIElementCopyElementAtPosition(whole.raw, Float(point.x), Float(point.y), &found) }
            guard error == .success, let found else { return [] }
            return Node(found).upwards(most: 8).compactMap { node in
                Facts(node).flatMap { facts in facts.frame.map { Thing(node: node, role: facts.role, name: facts.name, frame: $0) } }
            }
        }
        if isMoved { throw Self.moved }
    }

    private static func isSame(_ one: Thing, _ other: Thing) -> Bool {
        one.role == other.role && one.name == other.name && near(one.frame, other.frame)
    }

    private static func near(_ one: CGRect, _ other: CGRect) -> Bool {
        abs(one.minX - other.minX) < 3 && abs(one.minY - other.minY) < 3 && abs(one.width - other.width) < 12 && abs(one.height - other.height) < 12
    }
}
