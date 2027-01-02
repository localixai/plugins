// The desks of one server, each a hold on an app's window by the number the tool gave it. Only what the tool asks is answered.
import AppKit

@MainActor
final class Desks {
    private var fronts: [Int: Front] = [:]
    /// What is asked of no window.
    private lazy var none = Front()
    private static let asked: Set = [
        "go", "where", "outline", "around", "act", "keys", "scroll", "seek", "chosen", "picture", "commands", "press-command", "shut", "terms", "tell", "runs",
    ]
    private static let ofNone: Set = ["terms", "tell", "runs"]

    func ask(_ desk: Int, _ what: String, _ args: Data, _ told: @escaping @MainActor (Result<Data, Words>) -> Void) {
        guard Self.asked.contains(what) else { return told(.failure(Words("there is no such question: \(what.first(40))"))) }
        if Self.ofNone.contains(what) { return none.ask(what, args, told) }
        let front = fronts[desk] ?? Front()
        fronts[desk] = front
        front.ask(what, args, told)
    }

    func release(_ desk: Int) { fronts.removeValue(forKey: desk)?.forget() }

    func releaseAll() { for desk in Array(fronts.keys) { release(desk) } }

    /// The apps that are worked in.
    var apps: Set<pid_t> { Set(fronts.values.compactMap { $0.seen?.id }) }
}
