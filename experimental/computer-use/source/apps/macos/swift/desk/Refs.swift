// The names an outline gives its controls, and the elements they are of. One keeps its name from one outline to the next, and
// has it again as it comes back into sight, so that what changed is seen; it is acted on by that name for as long as it lives.
import Foundation

@available(macOS 13, *)
struct Refs: Sendable {
    /// So many names are remembered, of whatever outline.
    private static let most = 20_000

    private var names: [Node: String] = [:]
    private var nodes: [String: Node] = [:]
    private var last = 0
    private let prefix: String

    /// `prefix`: of this window alone, so that a name of the one before it is nobody's here.
    init(_ prefix: String) { self.prefix = prefix }

    var epoch: String { last == 0 ? "" : "\(prefix).\(last)" }

    /// Another outline is begun.
    mutating func begin() { last += 1 }

    /// More names are given in the outline there is; the first one is begun.
    mutating func goOn() { if last == 0 { begin() } }

    private var count = 0

    mutating func ref(for node: Node) -> String {
        if last == 0 { return "" }
        if let ref = names[node] { return ref }
        count += 1
        if names.count >= Self.most { (names, nodes) = ([:], [:]) }
        let ref = "e\(count)"
        (names[node], nodes[ref]) = (ref, node)
        return ref
    }

    /// Whichever outline of this window told of it: no two controls ever have one name. Without an epoch it is one of these.
    func node(_ ref: String, _ epoch: String?) throws(Words) -> Node {
        if let epoch, !epoch.hasPrefix("\(prefix).") { throw Words("stale: the window was opened again since: read it") }
        guard let node = nodes[ref] else { throw Words("stale: no control has the ref \(ref.first(20))") }
        return node
    }
}
