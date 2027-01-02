// The way servers come by: a socket in a folder of the user's alone, whole lines however they were cut, and who it is that came.
import Foundation
import Testing
@testable import ComputerUse

private final class Heard: @unchecked Sendable {
    private let lock = NSLock()
    private var (all, ended, line) = ([String](), false, Line?.none)
    func hears(_ one: String) { lock.withLock { all.append(one) } }
    func ends() { lock.withLock { ended = true } }
    func holds(_ one: Line) { lock.withLock { line = one } }
    var now: (all: [String], ended: Bool, line: Line?) { lock.withLock { (all, ended, line) } }
}

private func joined(_ path: String) -> Int32 {
    var address = sockaddr_un()
    address.sun_family = sa_family_t(AF_UNIX)
    _ = withUnsafeMutableBytes(of: &address.sun_path) { to in path.utf8CString.withUnsafeBytes { to.copyBytes(from: $0) } }
    let one = socket(AF_UNIX, SOCK_STREAM, 0)
    let size = socklen_t(MemoryLayout<sockaddr_un>.size)
    return withUnsafePointer(to: &address) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(one, $0, size) } } == 0 ? one : -1
}

private func mode(_ path: String) -> Int? { try? FileManager.default.attributesOfItem(atPath: path)[.posixPermissions] as? Int }

@Suite struct LineTests {
    @Test @MainActor func aLineIsWholeHoweverItWasCutAndItsEndIsHeardOnce() async throws {
        let place = FileManager.default.temporaryDirectory.appendingPathComponent("cu-\(getpid())/1.sock")
        let heard = Heard()
        let door = try Door(at: place) { line in
            heard.holds(line)
            line.begins(heard: heard.hears, over: heard.ends)
        }
        defer { door.shut() }
        #expect(mode(place.path) == 0o600 && mode(place.deletingLastPathComponent().path) == 0o700)
        #expect(throws: DoorError.self) { try Door(at: place) { _ in } }
        let end = joined(place.path)
        #expect(end >= 0)
        for part in ["при", "вет\nse", "cond\n"] {
            _ = part.withCString { write(end, $0, strlen($0)) }
            try await Task.sleep(for: .milliseconds(20))
        }
        #expect(await Paste.until { heard.now.all == ["привет", "second"] })
        heard.now.line?.says("back")
        var room = [UInt8](repeating: 0, count: 16)
        #expect(read(end, &room, 16) == 5 && String(decoding: room.prefix(5), as: UTF8.self) == "back\n")
        close(end)
        #expect(await Paste.until { heard.now.ended })
    }

    @Test func aProgramIsKnownByWhoMadeItAndNeverByWhatRunsIt() {
        #expect(Program(path: "/opt/bin/node", id: "node", team: "HX7739G8FX").isRunner && Program(path: "/usr/bin/python3.12", id: nil, team: nil).isRunner)
        let agent = Program(path: "/Users/a/.local/share/agent/versions/2.1.358", id: "com.example.some-agent", team: "TEAM")
        #expect(!agent.isRunner && agent.name == "some-agent" && agent.key == "TEAM.com.example.some-agent")
        let app = Program(path: "/Applications/Nobody.app/Contents/Frameworks/Helper.app/Contents/MacOS/Helper", id: "com.example.helper", team: "TEAM")
        #expect(app.name == "Nobody")
        let own = Program(path: "/Users/a/bin/mine", id: "mine", team: nil, hash: "ab12")
        #expect(own.name == "mine" && own.key == "/Users/a/bin/mine#ab12")
        // Whoever is run in a terminal is not the terminal.
        #expect(Program(path: "/System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal", id: "com.apple.Terminal", team: nil, isApple: true).key == nil)
    }

    @Test func thisVeryProgramIsFoundWithWhoStartedIt() {
        let peer = Peer(startedAs: getpid())
        #expect(!peer.name.isEmpty)
    }

    @Test func aYesIsKeptByTheProgramAndOneNobodyCanTellIsNot() throws {
        let store = FileManager.default.temporaryDirectory.appendingPathComponent("cu-programs-\(getpid()).json")
        defer { try? FileManager.default.removeItem(at: store) }
        let (one, other, nobody) = (Peer(name: "a", key: "T.a", apps: []), Peer(name: "b", key: "T.b", apps: []), Peer(name: "c", key: nil, apps: []))
        for peer in [one, nobody] { Leaves.lets(peer, in: store) }
        #expect(Leaves.isLet(one, in: store) && !Leaves.isLet(other, in: store) && !Leaves.isLet(nobody, in: store))
    }
}
