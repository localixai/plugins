// The helper as a whole: it listens as it starts, holds a `Client` for each server on the line, and ends a moment after the last has
// gone.
import AppKit

@MainActor
final class Helper: NSObject, NSApplicationDelegate {
    /// A client that is started anew finds it still there, and a helper nobody came to ends too.
    private static let lingers = Duration.seconds(5)
    private var clients: [ObjectIdentifier: Client] = [:]
    private var door: Door?
    private var ending: Task<Void, Never>?

    func applicationDidFinishLaunching(_: Notification) {
        do {
            door = try Door { line in Task { @MainActor [weak self] in self?.comes(line) } }
        } catch {
            // Another of this very build is there already, and serves whoever this one was started for.
            NSLog("the line could not be opened: %@", String(describing: error))
            exit(0)
        }
        lingers()
    }

    private func comes(_ line: Line) {
        guard let peer = Peer(of: line.socket) else { return line.close() }
        ending?.cancel()
        let client = Client(line: line, peer: peer)
        let id = ObjectIdentifier(line)
        clients[id] = client
        line.begins(heard: client.hears) { [weak self] in Task { @MainActor in self?.goes(id) } }
    }

    private func goes(_ id: ObjectIdentifier) {
        clients.removeValue(forKey: id)?.ends()
        if clients.isEmpty { lingers() }
    }

    private func lingers() {
        ending?.cancel()
        ending = Task { [weak self] in
            try? await Task.sleep(for: Self.lingers)
            guard !Task.isCancelled, let self, clients.isEmpty else { return }
            door?.shut()
            exit(0)
        }
    }
}
