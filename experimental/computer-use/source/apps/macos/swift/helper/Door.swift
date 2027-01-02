// The socket servers come by: in a folder that is this user's alone, and answered only where whoever connects is this user too. Its name
// is what this very helper is built from, so that the helpers of two versions of the plugin do not take each other's servers.
import Foundation

struct DoorError: Error { let said: String }

final class Door: @unchecked Sendable {
    private let socket: Int32
    private let path: String
    private let source: DispatchSourceRead

    static func place(build: String) throws -> URL {
        let support = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        return support.appendingPathComponent("Localix Computer Use", isDirectory: true).appendingPathComponent("\(build).sock")
    }

    init(at place: URL, _ comes: @escaping @Sendable (Line) -> Void) throws {
        let folder = place.deletingLastPathComponent()
        path = place.path
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        // It may be there from before with other permissions.
        guard chmod(folder.path, 0o700) == 0 else { throw DoorError(said: "its folder cannot be shut") }
        var address = try Self.address(path)
        let size = socklen_t(MemoryLayout<sockaddr_un>.size)
        if Self.answers(&address, size) { throw DoorError(said: "another one answers there") }
        // Those that were ended without a word have left theirs.
        for left in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] where left.pathExtension == "sock" {
            if var other = try? Self.address(left.path), !Self.answers(&other, size) { unlink(left.path) }
        }
        let door = Darwin.socket(AF_UNIX, SOCK_STREAM, 0)
        guard door >= 0 else { throw DoorError(said: "no socket") }
        let bound = withUnsafePointer(to: &address) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(door, $0, size) } }
        guard bound == 0, chmod(path, 0o600) == 0, listen(door, 16) == 0 else {
            Darwin.close(door)
            throw DoorError(said: "errno \(errno)")
        }
        socket = door
        source = DispatchSource.makeReadSource(fileDescriptor: socket, queue: .global(qos: .userInitiated))
        source.setEventHandler { [socket] in
            let came = accept(socket, nil, nil)
            guard came >= 0 else { return }
            comes(Line(came))
        }
        source.resume()
    }

    convenience init(_ comes: @escaping @Sendable (Line) -> Void) throws {
        let build = Bundle.main.object(forInfoDictionaryKey: "LocalixBuild") as? String ?? "0"
        try self.init(at: Self.place(build: build), comes)
    }

    func shut() {
        source.cancel()
        unlink(path)
        Darwin.close(socket)
    }

    private static func address(_ path: String) throws -> sockaddr_un {
        var address = sockaddr_un()
        address.sun_family = sa_family_t(AF_UNIX)
        let bytes = Array(path.utf8CString)
        guard bytes.count <= MemoryLayout.size(ofValue: address.sun_path) else { throw DoorError(said: "the home folder's path is too long for a socket") }
        withUnsafeMutableBytes(of: &address.sun_path) { to in bytes.withUnsafeBytes { to.copyMemory(from: $0) } }
        return address
    }

    /// Whether somebody listens there: a file alone is what one that crashed has left.
    private static func answers(_ address: inout sockaddr_un, _ size: socklen_t) -> Bool {
        let probe = Darwin.socket(AF_UNIX, SOCK_STREAM, 0)
        defer { Darwin.close(probe) }
        return withUnsafePointer(to: &address) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(probe, $0, size) } } == 0
    }
}
