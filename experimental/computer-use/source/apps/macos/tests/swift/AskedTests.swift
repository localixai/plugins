// Who answers a question, and which: one at a time over every server, a yes only once it has stood for a moment, and the words of the
// agent told apart from what is really done.
import Foundation
import Testing
@testable import ComputerUse

@MainActor private final class Board: AskShown {
    var ask: Ask?
    var says: (@MainActor (Bool) -> Void)?
    func shows(_ ask: Ask, _ says: @escaping @MainActor (Bool) -> Void) { (self.ask, self.says) = (ask, says) }
    func hides() { (ask, says) = (nil, nil) }
}

private func ask(_ id: Int, _ words: String = "Send it?", kind: Ask.Kind = .asks) -> Ask {
    Ask(id: id, kind: kind, words: words, yes: "Press", from: "Some Agent")
}

@Suite @MainActor struct AskedTests {
    private let board = Board()

    @Test func aYesIsHeardOnlyOnceTheQuestionHasStoodAndANoAtOnce() async throws {
        let (asked, one) = (Asked(window: board), Asker())
        var said: [Bool] = []
        asked.puts(ask(1), of: one) { said.append($0) }
        board.says?(true)
        #expect(said.isEmpty && board.ask?.id == 1)
        try await Task.sleep(for: Asked.meant + .milliseconds(50))
        board.says?(true)
        #expect(said == [true] && board.ask == nil)
        asked.puts(ask(2), of: one) { said.append($0) }
        board.says?(false)
        #expect(said == [true, false])
    }

    @Test func theNextWaitsAndStandsForItsOwnMoment() async throws {
        let (asked, one, other) = (Asked(window: board), Asker(), Asker())
        var said: [String] = []
        asked.puts(ask(1), of: one) { said.append("one \($0)") }
        asked.puts(ask(1), of: other) { said.append("other \($0)") }
        try await Task.sleep(for: Asked.meant + .milliseconds(50))
        let late = board.says
        board.says?(true)
        // A second press was meant for the one that is gone.
        late?(true)
        board.says?(true)
        #expect(said == ["one true"] && board.ask?.id == 1)
        board.says?(false)
        #expect(said == ["one true", "other false"])
    }

    @Test func oneThatIsTakenBackIsAnsweredByNobody() {
        let (asked, one) = (Asked(window: board), Asker())
        var said: [Bool] = []
        asked.puts(ask(1), of: one) { said.append($0) }
        let late = board.says
        asked.takesBack(one)
        late?(false)
        #expect(said.isEmpty && board.ask == nil)
    }

    @Test func theAgentsWordsAreToldApartFromWhatIsDone() {
        let one = ask(1, "Send\u{2028}it?\nPress “Send” in Mail\nwith lines")
        #expect(one.said == "Send\nit?" && one.fact == "Press “Send” in Mail\nwith lines" && one.head == "Some Agent asks" && one.no == "Don’t")
        let call = ask(2, "Sign in", kind: .calls)
        #expect(call.said == "Sign in" && call.fact == nil && call.head == "Your turn" && call.no == "Skip")
    }
}
