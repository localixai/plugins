// A place of the last picture, as a place of the screen, and the control that stands there now: what a person points at has a
// name mostly, and by that it is pressed and asked about. A place of a window that has moved since is nobody's.
import ApplicationServices
import Foundation

/// A place in a picture, by the pixels of it, and how large that picture was: so it is known which one is meant.
struct At: Decodable, Equatable, Sendable {
    let x, y: Double
    let width, height: Int
}

/// Where the window stood as its picture was taken, and the picture's size.
struct Shown: Equatable, Sendable {
    let window: CGWindowID
    let frame: CGRect
    let width, height: Int
    /// What of the screen the picture shows, where a menu that hangs out of the window is in it too.
    var area: CGRect?
}

/// A picture of a window, a JPEG, and what of the screen it shows.
struct Picture: Sendable {
    let data: Data
    let shown: Shown
}

@available(macOS 13, *)
extension Shown {
    static let none = Words("there is no picture of this window yet: take a `shot()` first")

    /// The place on the screen, in points from the top left of the main one. `now`: where the window stands; none, nowhere.
    func point(_ at: At, now: CGRect?) throws(Words) -> CGPoint {
        guard (at.width, at.height) == (width, height) else { throw Words("stale: that is a place of an older picture: take a `shot()` again") }
        guard at.x >= 0, at.y >= 0, at.x < Double(width), at.y < Double(height) else { throw Words("the picture is \(width)x\(height), and that place is outside of it") }
        guard now == frame else { throw Words("stale: the window has moved or changed its size since the picture: take a `shot()` again") }
        let all = area ?? frame
        return CGPoint(x: all.minX + at.x * all.width / Double(width), y: all.minY + at.y * all.height / Double(height))
    }
}

@available(macOS 13, *)
extension Outline {
    /// The one control that stands at a point of the window, whatever other window lies over it; none, where there is none.
    init(at point: CGPoint, in root: Node, _ app: (node: Node, id: String), mute: Bool, _ refs: inout Refs) throws(Words) {
        refs.goOn()
        let found = try Self.control(at: point, in: root, app.node, mute: mute, &refs)
        self.init(epoch: refs.epoch, title: "", url: "app://\(app.id)", outline: "", elements: found.map { [$0] } ?? [])
    }

    /// The innermost one that can be pressed or set, from what stands on top there outwards.
    static func control(at point: CGPoint, in root: Node, _ app: Node, mute: Bool, _ refs: inout Refs) throws(Words) -> Element? {
        var found: AXUIElement?
        let whose = Window.teller(of: app.owner, at: point)
        let (isMenu, app) = (whose != app.owner, whose == app.owner ? app : Node(app: whose))
        let error = app.there { AXUIElementCopyElementAtPosition(app.raw, Float(point.x), Float(point.y), &found) }
        guard error == .success, let found else {
            guard error == .noValue else { throw Words("the app does not say what stands there: name a control") }
            return nil
        }
        let line = Node(found).upwards()
        // The picture was of this window: what another shows there was not in it.
        guard isMenu || root == app || line.contains(root) || line[0].node(kAXWindowAttribute) == root else { throw Words("covered: another window of the app lies over it") }
        var element: Element?
        for node in line {
            guard let facts = Facts(node), ![kAXWindowRole, kAXSheetRole, "AXWebArea"].contains(facts.role) else { break }
            if element != nil, let words = [facts.name].first(where: \.says) {
                element?.of = words.first(80)
                break
            }
            guard element == nil, Walk.role(of: facts).map(Item.controls.contains) == true else { continue }
            var walk = Walk(refs, all: true, mute: mute)
            let one = walk.one(node).flatMap { $0.told() }.flatMap(Element.init)
            refs = walk.refs
            guard let one, Item.controls.contains(one.role) else { continue }
            if !one.name.isEmpty { return one }
            // The person is asked about it by what it stands in.
            element = one
        }
        return element
    }
}
