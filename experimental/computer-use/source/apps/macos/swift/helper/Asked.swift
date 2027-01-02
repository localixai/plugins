// What stands before the person: a question of an agent's, or a call to do what is theirs alone. One at a time over every server; the
// next waits for the answer to the one before it. It is answered by the person in the helper's own window and by nothing else: no way
// of the tool's leads to this program's windows, and an event this program has made itself is none to it.
import AppKit

/// As the tool gives it (`apps/macos/src/served.ts`).
struct Ask: Decodable, Equatable {
    enum Kind: String, Decodable { case asks, calls }
    let id: Int
    let kind: Kind
    /// The agent's own words, their lines told apart by U+2028; after the first line break, what is really done.
    let words: String
    let yes: String
    let from: String

    private var parts: [Substring] { words.split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false) }
    var said: String { parts.first.map { $0.replacingOccurrences(of: "\u{2028}", with: "\n") } ?? "" }
    var fact: String? { parts.count > 1 ? Self.begun(String(parts[1])) : nil }
    var head: String { kind == .calls ? "Your turn" : "\(from) asks" }
    private static func begun(_ words: String) -> String { "\(words.prefix(1).uppercased())\(words.dropFirst())" }
    var no: String { kind == .calls ? "Skip" : yes == "Yes" ? "No" : "Don’t" }
}

/// Whose question it is: each has one at most.
final class Asker: Sendable {}

@MainActor
final class Asked {
    static let shared = Asked(window: AskWindow())
    /// A press that was on its way as the question came up was meant for what stood there.
    static let meant = Duration.milliseconds(450)

    private struct Standing {
        let ask: Ask
        let asker: Asker
        let answers: @MainActor (Bool) -> Void
    }

    private let window: any AskShown
    private var standing: [Standing] = []
    private var since = ContinuousClock.now
    private var shown: (asker: Asker, id: Int)?

    init(window: any AskShown) { self.window = window }

    func puts(_ ask: Ask, of asker: Asker, answers: @escaping @MainActor (Bool) -> Void) {
        let one = Standing(ask: ask, asker: asker, answers: answers)
        if let at = standing.firstIndex(where: { $0.asker === asker }) { standing[at] = one } else { standing.append(one) }
        shows()
    }

    func takesBack(_ asker: Asker) {
        standing.removeAll { $0.asker === asker }
        shows()
    }

    private func shows() {
        guard let first = standing.first else {
            shown = nil
            return window.hides()
        }
        if let shown, shown.asker === first.asker, shown.id == first.ask.id { return }
        shown = (first.asker, first.ask.id)
        since = .now
        window.shows(first.ask) { [weak self] isYes in self?.says(isYes, to: first) }
    }

    /// A no is heard at once, and a yes once the question has stood for a moment.
    private func says(_ isYes: Bool, to one: Standing) {
        guard let shown, shown.asker === one.asker, shown.id == one.ask.id else { return }
        if isYes, since.duration(to: .now) < Self.meant { return }
        standing.removeAll { $0.asker === one.asker }
        shows()
        one.answers(isYes)
    }
}

/// Where a question is shown; a test has its own.
@MainActor
protocol AskShown {
    func shows(_ ask: Ask, _ says: @escaping @MainActor (Bool) -> Void)
    func hides()
}
