// The programs the person has let use the apps of this Mac: kept by who made each and what it is called, here alone. A no is kept
// nowhere. It is a file in the container of this program's own group, which macOS 15 and later let no other program write to without
// asking the person: in a place of everybody's any program could write its own name among them.
import Foundation

enum Leaves {
    /// As `entitlements.plist` has it.
    private static let group = "64V3JT9A64.ai.localix.computer-use"

    private static var place: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("programs.json")
    }

    static func isLet(_ peer: Peer, in place: URL? = place) -> Bool { peer.key.map { all(in: place)[$0] != nil } ?? false }

    static func lets(_ peer: Peer, in place: URL? = place) {
        guard let key = peer.key, let place else { return }
        var all = all(in: place)
        all[key] = peer.name
        do { try JSONEncoder().encode(all).write(to: place, options: .atomic) } catch { NSLog("who was let could not be kept: %@", String(describing: error)) }
    }

    /// Each by its key, with the name it was told to the person by.
    private static func all(in place: URL?) -> [String: String] {
        guard let place, let data = try? Data(contentsOf: place) else { return [:] }
        return (try? JSONDecoder().decode([String: String].self, from: data)) ?? [:]
    }
}
