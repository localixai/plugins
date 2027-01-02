// A row looked for in a list that draws no more than what is near: it is there only once the list has been scrolled to it. A list
// in order, by letters or by numbers, is opened where the row would stand, as a telephone book is; any other is gone through.
import ApplicationServices
import Foundation

/// The question `seek`: a text, in the list round a control, or in those of the window.
struct SeekAsk: Decodable, Sendable {
    let text: String
    var ref, epoch: String?
}

/// Its answer, as the hands read one of a page (`packages/hands/src/probe-replies.ts`).
struct Sought: Encodable, Equatable, Sendable {
    enum Found: String, Encodable { case here, none, late }
    let found: Found
    let screens: Int
}

/// Where in an ordered list a row stands, by those that are drawn.
@available(macOS 13, *)
struct Order: Equatable, Sendable {
    enum Way: Equatable { case here(Int), before, after, missing }

    private let rises: Bool

    /// None, the rows are in no order that can be told; a few may be by chance.
    init?(_ rows: [String]) {
        guard rows.count > 4 else { return nil }
        let steps = Set(zip(rows, rows.dropFirst()).map { $0.localizedStandardCompare($1) }.filter { $0 != .orderedSame })
        guard steps.count == 1, let one = steps.first else { return nil }
        rises = one == .orderedAscending
    }

    func way(to wanted: String, among rows: [String]) -> Way {
        if let at = Self.place(of: wanted, in: rows) { return .here(at) }
        guard let first = rows.first, let last = rows.last else { return .missing }
        let wanted = Self.whole(wanted, like: rows)
        if wanted.localizedStandardCompare(first) == (rises ? .orderedAscending : .orderedDescending) { return .before }
        return wanted.localizedStandardCompare(last) == (rises ? .orderedDescending : .orderedAscending) ? .after : .missing
    }

    /// The row that says it, alone or among other whole words: "Item 84" is no part of "Item 8432".
    static func place(of wanted: String, in rows: [String]) -> Int? {
        let (wanted, rows) = (wanted.tidy.lowercased(), rows.map { $0.tidy.lowercased() })
        if let at = rows.firstIndex(of: wanted) { return at }
        let isLetter = { (letter: Character?) in letter.map { $0.isLetter || $0.isNumber } == true }
        return rows.firstIndex { row in
            row.ranges(of: wanted).contains { !isLetter(row[..<$0.lowerBound].last) && !isLetter(row[$0.upperBound...].first) }
        }
    }

    /// How many rows after the first of these it stands, by the numbers in them.
    static func count(to wanted: String, among rows: [String]) -> Double? {
        let number = { (words: String) in Double(words.drop { !$0.isNumber }.prefix { $0.isNumber }) }
        let all = rows.compactMap(number)
        guard all.count == rows.count, let first = all.first, all.count > 1, all[1] != first, let want = number(wanted),
              zip(all, all.dropFirst()).allSatisfy({ $1 - $0 == all[1] - first }) else { return nil }
        return (want - first) / (all[1] - first)
    }

    /// A number alone is meant with the words that all the rows have before theirs.
    private static func whole(_ wanted: String, like rows: [String]) -> String {
        guard wanted.tidy.first?.isNumber == true else { return wanted.tidy }
        let heads = Set(rows.map { $0.prefix { !$0.isNumber } })
        return heads.count == 1 ? "\(heads.first ?? "")\(wanted.tidy)" : wanted.tidy
    }
}

@available(macOS 13, *)
extension Pane {
    private struct Row: Equatable, Sendable {
        let node: Node
        let words: String
    }

    /// The lists of a window that scroll by themselves, the largest first; and those of a page so far out of sight that nobody can
    /// tell whether they do.
    static func inner(of root: Node) -> (panes: [Pane], away: [Node]) {
        var (line, all, away, limit) = ([root], [Pane](), [Node](), Limit(.milliseconds(700), 3000))
        guard let window = root.frame else { return ([], []) }
        while !line.isEmpty, !limit.over {
            var next: [Node] = []
            for node in line where limit.spend() {
                let role = node.string(kAXRoleAttribute) ?? ""
                if Kids.leaves.contains(role) || Kids.frame.contains(role) { continue }
                let isTable = [kAXTableRole, kAXOutlineRole].contains(role)
                let seen = node.frame.map { window.intersection($0) }.flatMap { $0.isNull ? nil : $0 } ?? .zero
                if isTable || (role != "AXWebArea" && isScroller(node)), seen.width > 0 {
                    if let pane = Pane(node, isInner: true, in: root) { all.append(pane) }
                } else if role == kAXListRole, seen.height < 40 {
                    away.append(node)
                } else {
                    next += node.nodes(kAXChildrenAttribute, most: 100)
                }
            }
            line = next
        }
        return (Array(all.sorted { $0.frame.width * $0.frame.height > $1.frame.width * $1.frame.height }.prefix(4)), Array(away.prefix(8)))
    }

    /// One that is out of sight, brought there; none, it is a list like any and holds no more than it tells.
    static func shown(_ away: Node, in root: Node) -> Pane? {
        // A list with a line in sight counts as seen, and stays where it is: its last row brings the rest of it.
        guard (things(in: away, most: 60).last ?? away).perform("AXScrollToVisible") else { return nil }
        let end = ContinuousClock.now + .milliseconds(400)
        while !isScroller(away) {
            if .now > end { return nil }
            usleep(40000)
        }
        return Pane(away, isInner: true, in: root)
    }

    /// What is drawn of it now, in its order.
    private func rows() -> [Row] {
        var all = Self.things(in: node)
        if let facts = Facts(node), [kAXTableRole, kAXOutlineRole].contains(facts.role) {
            all = Kids.of(facts, all: false).filter { $0.string(kAXRoleAttribute) == kAXRowRole }
        }
        return all.prefix(80).compactMap { row in
            let name = Facts(row)?.name ?? ""
            let words = name.isEmpty ? Gather.all(of: row, most: 200, time: .milliseconds(60)).tidy : name
            // What only holds the list open to its full height says nothing.
            return words.isEmpty ? nil : Row(node: row, words: words)
        }
    }

    /// How far down a row would stand, where rows are numbered and as high as each other.
    private func away(_ text: String, among rows: [Row]) -> Double? {
        // One past the edge may tell of no height, and stands on the edge.
        let seen = rows.compactMap(\.node.frame).filter { $0.height > 1 }
        guard let count = Order.count(to: text, among: rows.map(\.words)), seen.count > 1 else { return nil }
        let high = (seen[seen.count - 1].minY - seen[0].minY) / Double(seen.count - 1)
        return high > 0 && count > 0 ? max(0, count * high - frame.height / 2) : nil
    }

    /// Scrolls it until a row says the text.
    func seek(_ text: String, until end: ContinuousClock.Instant, by hand: Hand) async throws(Words) -> Sought {
        let (step, now) = (max(20, frame.height * 0.85), { @Sendable in rows() })
        return try await over(hand) { point in
            var (screens, last) = (0, await off(now))
            /// Turned by so much, and drawn anew; false, nothing more is there.
            func turns(_ far: Double) async -> Bool {
                let was = last
                Pointer.wheel(at: point, by: far)
                screens += 1
                _ = await Paste.until(within: .milliseconds(350)) {
                    let next = await off(now)
                    defer { last = next }
                    return next == last && next != was
                }
                return last != was
            }
            func found(_ at: Int) async -> Sought {
                let node = last[at].node
                _ = await off { node.perform("AXScrollToVisible") }
                return Sought(found: .here, screens: 0)
            }
            let words = { last.map(\.words) }
            _ = await turns(-1_000_000)
            var seen = words()
            if let at = Order.place(of: text, in: seen) { return await found(at) }
            let head = seen
            let first = last.first?.node
            let stood = await off { first?.frame }
            guard await turns(step), words() != head else {
                // All of it is drawn already, and none of it says so; or it heeds no wheel, and what more it holds is not known.
                let moved = await off { first?.frame } != stood
                return Sought(found: moved ? .none : .late, screens: 0)
            }
            seen += words().filter { !head.contains($0) }
            guard let order = Order(seen) else {
                repeat {
                    if let at = Order.place(of: text, in: words()) { return await found(at) }
                    if .now > end { return Sought(found: .late, screens: screens) }
                } while await turns(step)
                return Sought(found: .none, screens: screens)
            }
            // Always from its top, since nobody tells where it stands: past the end it is at the end.
            var (above, below, at) = (0.0, Double?.none, step)
            let drawn = last
            var (lowest, guess) = ([String](), await off { away(text, among: drawn) }.map { step + $0 })
            while .now < end {
                switch order.way(to: text, among: words()) {
                case let .here(row): return await found(row)
                case .missing: return Sought(found: .none, screens: screens)
                case .before: below = at
                case .after:
                    // Further down, and the same is drawn: it has ended.
                    if words() == lowest { return Sought(found: .none, screens: screens) }
                    (above, lowest) = (at, words())
                }
                let next = guess ?? below.map { (above + $0) / 2 } ?? at * 4
                guess = nil
                if abs(next - at) < step / 4 || next > 1_000_000_000 { return Sought(found: .none, screens: screens) }
                at = next
                _ = await turns(-1_000_000)
                for part in stride(from: at, to: 0, by: -900_000) { _ = await turns(min(part, 900_000)) }
            }
            return Sought(found: .late, screens: screens)
        }
    }
}

@available(macOS 13, *)
extension Front {
    /// So long a person waits for it.
    private static let looks = Duration.seconds(8)

    func seek(_ ask: SeekAsk, in seen: Seen, by hand: Hand) async throws(Words) -> Sought {
        let (root, end) = (seen.root, ContinuousClock.now + Self.looks)
        let node = try ask.ref.map { ref throws(Words) in try refs.node(ref, ask.epoch) }
        let (panes, away) = await off { node.map { (Pane(round: $0, in: root).map { [$0] } ?? [], []) } ?? Pane.inner(of: root) }
        var screens = 0
        for pane in panes {
            let came = try await pane.seek(ask.text, until: end, by: hand)
            if came.found != .none { return came }
            screens += came.screens
        }
        for list in away where .now < end {
            guard let pane = await off({ Pane.shown(list, in: root) }) else { continue }
            let came = try await pane.seek(ask.text, until: end, by: hand)
            if came.found != .none { return came }
            screens += came.screens
        }
        return Sought(found: .none, screens: screens)
    }
}
