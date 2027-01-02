// An end to a wait whose own end nobody promises.
import Foundation

/// It took longer than anybody waits.
struct Late: Error {}

/// What `work` comes to, or `Late` after `time`. Work that does not stop as it is told to is left behind, and what it
/// comes to in the end is nobody's.
@available(macOS 13, *)
func within<T: Sendable>(_ time: Duration, _ work: @escaping @Sendable () async throws -> T) async throws -> T {
    try await withCheckedThrowingContinuation { done in
        let first = First(done)
        let working = Task.detached {
            do { first.comes(.success(try await work())) } catch { first.comes(.failure(error)) }
        }
        Task.detached {
            try? await Task.sleep(for: time)
            first.comes(.failure(Late()))
            working.cancel()
        }
    }
}

/// Goes on with the first that comes, and with that alone.
@available(macOS 13, *)
private final class First<T: Sendable>: @unchecked Sendable {
    private let lock = NSLock()
    private var done: CheckedContinuation<T, Error>?

    init(_ done: CheckedContinuation<T, Error>) { self.done = done }

    func comes(_ what: Result<T, Error>) {
        lock.withLock {
            done?.resume(with: what)
            done = nil
        }
    }
}
