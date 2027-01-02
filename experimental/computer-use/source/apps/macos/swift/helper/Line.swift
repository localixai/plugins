// One server's end of the line: whole lines out of what comes in parts, and lines back. What is read is on a queue of its own.
import Foundation

final class Line: @unchecked Sendable {
    let socket: Int32
    private let queue = DispatchQueue(label: "line")
    private let writing = DispatchQueue(label: "line.writes")
    private let handle: FileHandle
    /// A line longer than this is none an agent writes.
    private static let most = 4 << 20
    private var rest = Data()
    private var isOver = false

    init(_ socket: Int32) {
        self.socket = socket
        handle = FileHandle(fileDescriptor: socket, closeOnDealloc: true)
        var on: Int32 = 1
        // Whoever has gone is no reason to end.
        setsockopt(socket, SOL_SOCKET, SO_NOSIGPIPE, &on, socklen_t(MemoryLayout<Int32>.size))
    }

    /// `heard` is told each line, one after another; `over`, once, that the other end has gone.
    func begins(heard: @escaping @Sendable (String) -> Void, over: @escaping @Sendable () -> Void) {
        handle.readabilityHandler = { [weak self, queue] handle in
            let part = handle.availableData
            queue.async { [weak self] in self?.takes(part, heard, over) }
        }
    }

    private func takes(_ part: Data, _ heard: (String) -> Void, _ over: () -> Void) {
        guard !isOver else { return }
        guard !part.isEmpty, rest.count + part.count <= Self.most else {
            isOver = true
            handle.readabilityHandler = nil
            return over()
        }
        rest += part
        while let end = rest.firstIndex(of: 10) {
            heard(String(decoding: rest[rest.startIndex ..< end], as: UTF8.self))
            rest = Data(rest[rest.index(after: end)...])
        }
    }

    func says(_ line: String) {
        writing.async { [handle] in try? handle.write(contentsOf: Data("\(line)\n".utf8)) }
    }

    func close() {
        handle.readabilityHandler = nil
        shutdown(socket, SHUT_RDWR)
    }
}
