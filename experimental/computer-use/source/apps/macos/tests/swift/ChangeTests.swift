// The least of a text that is replaced, and where.
import Foundation
import Testing
@testable import ComputerUse

struct ChangeTests {
    /// The changes put into the text, from the last to the first, as they are into a field.
    private func put(_ changes: [Change], into text: String) -> String {
        let all = NSMutableString(string: text)
        for change in changes.reversed() {
            #expect(all.substring(with: change.range) == change.old)
            all.replaceCharacters(in: change.range, with: change.new)
        }
        return all as String
    }

    @Test func aTextThatIsTheSameIsNoChange() {
        #expect(Change(from: "helo you", to: "helo you") == nil)
        #expect(Change.each(from: "helo you", to: "helo you").isEmpty)
    }

    @Test func aWordThatIsPutRightIsAChangeOfItsOwn() {
        let (old, new) = ("i know teh way to 👍 the statoin", "I know the way to 👍 the station")
        let changes = Change.each(from: old, to: new)
        #expect(changes.map(\.new) == ["I", "the", "station"])
        #expect(put(changes, into: old) == new)
    }

    @Test func wordsThatComeAndGoTakeANeighbourOrNone() {
        for (old, new) in [
            ("see you at at home", "see you at home"), ("see you home", "see you at home soon"),
            (" helo\nyou  there \n", " Hello\nyou there \n"), ("a b", "a b c d e"), ("one two", "two one"),
        ] {
            #expect(put(Change.each(from: old, to: new), into: old) == new)
            #expect(put(Change(from: old, to: new).map { [$0] } ?? [], into: old) == new)
        }
    }

    /// A translation has a name and a number alike with the text, which is no reason to put it in by pieces.
    @Test func anotherTextAltogetherIsOneChange() {
        let changes = Change.each(from: "Ana kommt um 5 Uhr nach Hause", to: "Ana comes home at 5 today I think")
        #expect(changes.count == 1)
    }

    @Test func aCaretKeepsItsPlace() throws {
        let change = try #require(Change(from: "helo you", to: "hello you"))
        let old = change.range
        #expect(change.moved(8, in: old) == 9)
        #expect(change.moved(0, in: old) == 0)
        #expect(change.moved(2, in: old) == 5, "inside of it, behind")
    }
}
