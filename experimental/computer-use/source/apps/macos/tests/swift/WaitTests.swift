// Every wait has an end.
import Testing
@testable import ComputerUse

private struct Broken: Error {}

struct WaitTests {
    @Test func workThatNeverEndsIsLate() async {
        await #expect(throws: Late.self) {
            // It does not listen to anybody: the system's own work may not either.
            try await within(.milliseconds(50)) { await withUnsafeContinuation { (_: UnsafeContinuation<Void, Never>) in } }
        }
    }

    @Test func workThatEndsIsWhatItComesTo() async throws {
        #expect(try await within(.seconds(5)) { 7 } == 7)
        await #expect(throws: Broken.self) { try await within(.seconds(5)) { throw Broken() } }
    }
}
