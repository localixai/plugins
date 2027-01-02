// One server on the line: its engine, which has the tool, over desks of its own, and the person's word on who it is.
import AppKit

@MainActor
final class Client {
    private let peer: Peer
    private let desks = Desks()
    private let engine: Engine
    private let asker = Asker()

    init(line: Line, peer: Peer) {
        self.peer = peer
        engine = Engine(peer: peer) { line.says($0) }
        engine.begins(over: self)
    }

    nonisolated func hears(_ line: String) { engine.hears(line) }

    func ends() {
        engine.ends()
        Asked.shared.takesBack(asker)
        desks.releaseAll()
    }

    func ask(_ desk: Int, _ what: String, _ args: Data, _ told: @escaping @MainActor (Result<Data, Words>) -> Void) {
        desks.ask(desk, what, args, told)
    }

    func release(_ desk: Int) { desks.release(desk) }

    func allow(_ what: String) { if what == "sees" { Access.askToSee() } else { Access.askToRead() } }

    /// The person is in an app that is neither where their agent's talk is nor one it works in. Of an agent that was started by no app
    /// nobody knows where the talk is, and they are taken to be at it.
    var isAway: Bool {
        guard !peer.apps.isEmpty, let front = NSWorkspace.shared.frontmostApplication?.processIdentifier, front != getpid() else { return false }
        return !peer.apps.contains(front) && !desks.apps.contains(front)
    }

    func show(_ asked: String?) {
        guard let asked, let ask = try? JSONDecoder().decode(Ask.self, from: Data(asked.utf8)) else { return Asked.shared.takesBack(asker) }
        Asked.shared.puts(ask, of: asker) { [engine] isYes in engine.answers(ask.id, is: isYes) }
    }
}
